import { keepPreviousData, mutationOptions, queryOptions } from "@tanstack/react-query";

import { api } from "@/data-access-layer/api";
import { paymentSearchColumns } from "@/data-access-layer/payments/payments-query-options";
import { queryKeys } from "@/data-access-layer/query-keys";
import { clampPage, pageRange, type Page } from "@/lib/pagination";
import { paymentViewStatuses } from "@/modules/payments/payment-views";
import { ilikeAny } from "@/lib/supabase/search-filter";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/elysia/eden";
import { toast } from "@/components/ui/toast";
import type {
  InboundMessage,
  Payment,
  PaymentReview,
  PaymentStatus,
  Tenant,
} from "@/types/database";

export type ReviewItem = Payment & {
  inbound_message: Pick<
    InboundMessage,
    | "id"
    | "body"
    | "from_phone"
    | "from_name"
    | "received_at"
    | "message_type"
    | "is_forwarded"
    | "channel"
  > | null;
  tenant: Pick<
    Tenant,
    "id" | "full_name" | "phone_e164" | "whatsapp_name" | "property_name" | "unit"
  > | null;
};

export type AmendableField = "amount" | "transaction_reference" | "payment_date" | "rent_period";
export type ReviewChanges = Partial<Record<AmendableField, string | number | null>>;

export type ReviewDecisionInput = {
  paymentId: string;
  decision: "accept" | "reject" | "dispute";
  expectedStatus: string;
  changes?: ReviewChanges;
  note?: string;
};

export const reviewFilterValues = ["all", "needs_review", "received", "unknown"] as const;
export type ReviewFilter = (typeof reviewFilterValues)[number];

const reviewItemColumns = `*,
  inbound_message:inbound_messages!payments_inbound_message_id_fkey(id, body, from_phone, from_name, received_at, message_type, is_forwarded, channel),
  tenant:tenants(id, full_name, phone_e164, whatsapp_name, property_name, unit)`;

// "Unknown senders" needs an inner join so the tenant's missing name can filter payments.
const unknownSenderColumns = reviewItemColumns.replace("tenant:tenants(", "tenant:tenants!inner(");

type ReviewFilterable = {
  in(column: "status", values: readonly PaymentStatus[]): ReviewFilterable;
  eq(column: "status", value: PaymentStatus): ReviewFilterable;
  is(column: "tenant.full_name", value: null): ReviewFilterable;
  or(filters: string): ReviewFilterable;
};

function filterQueue<Q extends ReviewFilterable>(query: Q, show: ReviewFilter, search: string): Q {
  let next: ReviewFilterable = query.in("status", paymentViewStatuses.unverified);
  if (show === "needs_review" || show === "received") next = next.eq("status", show);
  if (show === "unknown") next = next.is("tenant.full_name", null);
  const searchFilter = ilikeAny(paymentSearchColumns, search);
  if (searchFilter) next = next.or(searchFilter);
  // Each method returns the same builder, so the original type still holds.
  return next as Q;
}

/** One page of unverified payments, oldest first: the order they arrived in. */
export function reviewQueueQueryOptions(show: ReviewFilter, search: string, page: number) {
  return queryOptions({
    queryKey: [...queryKeys.payments, "review-queue", show, search, page],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Page<ReviewItem>> => {
      const supabase = getSupabaseBrowserClient();
      const columns = show === "unknown" ? unknownSenderColumns : reviewItemColumns;
      const fetchPage = (target: number) => {
        const { from, to } = pageRange(target);
        const query = supabase
          .from("payments")
          .select(columns, { count: "exact" })
          .order("created_at", { ascending: true })
          .order("id", { ascending: true });
        return filterQueue(query, show, search)
          .range(from, to)
          .overrideTypes<ReviewItem[], { merge: false }>();
      };

      let current = Math.max(1, page);
      let { data, count, error } = await fetchPage(current);
      // Past the last page (the queue shrank as payments were reviewed): show the last page.
      if (error?.code === "PGRST103") {
        const head = await filterQueue(
          supabase.from("payments").select(columns, { count: "exact", head: true }),
          show,
          search,
        );
        current = clampPage(current, head.count ?? 0);
        ({ data, count, error } = await fetchPage(current));
      }
      if (error) throw new Error(error.message);
      return { rows: data ?? [], total: count ?? 0, page: current };
    },
  });
}

/** How many waiting payments each filter would show, under the current search. */
export function reviewQueueCountsQueryOptions(search: string) {
  return queryOptions({
    queryKey: [...queryKeys.payments, "review-queue-counts", search],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Record<ReviewFilter, number>> => {
      const supabase = getSupabaseBrowserClient();
      const entries = await Promise.all(
        reviewFilterValues.map(async (show) => {
          const columns = show === "unknown" ? "id, tenant:tenants!inner(id, full_name)" : "id";
          const { count, error } = await filterQueue(
            supabase.from("payments").select(columns, { count: "exact", head: true }),
            show,
            search,
          );
          if (error) throw new Error(error.message);
          return [show, count ?? 0] as const;
        }),
      );
      return Object.fromEntries(entries) as Record<ReviewFilter, number>;
    },
  });
}

export const reviewPaymentMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.payments, "review"],
  mutationFn: async (input: ReviewDecisionInput): Promise<Payment> => {
    const supabase = getSupabaseBrowserClient();
    const { data, error } = await supabase.rpc("review_payment", {
      p_payment_id: input.paymentId,
      p_decision: input.decision,
      p_expected_status: input.expectedStatus,
      p_changes: input.changes ?? {},
      p_note: input.note,
    });
    if (error) throw new Error(error.message);
    if (data.status === "approved") await sendReceiptNotice(data.id);
    return data;
  },
});

/**
 * The optional "payment received" message to the tenant. The review already succeeded,
 * so a failed send is reported and the review stands; the server sends at most one
 * message per payment and logs every attempt.
 */
async function sendReceiptNotice(paymentId: string) {
  try {
    const result = await unwrap(api().messages.receipt.post({ paymentId }));
    if (result.status === "failed") throw new Error(result.error ?? "WhatsApp refused it.");
  } catch (error) {
    toast.add({
      title: "Payment message not sent",
      description: error instanceof Error ? error.message : String(error),
      type: "error",
    });
  }
}

export const attachTenantMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.payments, "attach-tenant"],
  mutationFn: async (input: {
    paymentId: string;
    tenantId: string;
    rememberPhone: boolean;
  }): Promise<Payment> => {
    const supabase = getSupabaseBrowserClient();
    const { data, error } = await supabase.rpc("attach_payment_tenant", {
      p_payment_id: input.paymentId,
      p_tenant_id: input.tenantId,
      p_remember_phone: input.rememberPhone,
    });
    if (error) throw new Error(error.message);
    return data;
  },
});

export function paymentReviewsQueryOptions(paymentId: string | null) {
  return queryOptions({
    queryKey: [...queryKeys.payments, "reviews", paymentId],
    queryFn: async (): Promise<PaymentReview[]> => {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from("payment_reviews")
        .select("*")
        .eq("payment_id", paymentId ?? "")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    enabled: !!paymentId,
  });
}
