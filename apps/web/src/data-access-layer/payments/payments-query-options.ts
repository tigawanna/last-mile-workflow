import { keepPreviousData, mutationOptions, queryOptions } from "@tanstack/react-query";

import type { PaymentFormValues } from "@/lib/payment-form";
import { clampPage, pageRange, type Page } from "@/lib/pagination";
import {
  paymentViewStatuses,
  paymentViewValues,
  periodStart,
  type PaymentView,
  type Period,
} from "@/lib/payment-views";
import { queryKeys } from "@/src/data-access-layer/query-keys";
import {
  getSupabaseBrowserClient,
  type InboundMessage,
  type Payment,
  type PaymentInsert,
  type PaymentStatus,
  type PaymentUpdate,
  type Tenant,
} from "@/lib/supabase";

export type SavePaymentInput = {
  id: string | null;
  values: PaymentFormValues;
};

export type PaymentFilters = {
  period: Period;
  method: string;
  tenantPhone: string | null;
  search: string;
};

export type PaymentListFilters = PaymentFilters & { view: PaymentView; page: number };

export type PaymentSummary = {
  captured: number;
  verified: number;
  unverified: number;
  disputed: number;
  rejected: number;
};

export const PAYMENT_PROOF_BUCKET = "payment-proof";

/** Turns search box text into an ilike pattern, dropping characters that are syntax in PostgREST's `or=(...)` filter. */
function searchPattern(search: string): string | null {
  const term = search.replace(/[^\p{L}\p{N}\s+.@-]/gu, " ").trim();
  return term ? `%${term}%` : null;
}

const searchColumns = [
  "tenant_name",
  "tenant_phone",
  "property_name",
  "unit",
  "transaction_reference",
  "notes",
] as const;

/** The filter methods used below; Supabase's query builder has all of them. */
type PaymentFilterable = {
  gte(column: "created_at", value: string): PaymentFilterable;
  eq(column: "payment_method" | "tenant_phone", value: string): PaymentFilterable;
  or(filters: string): PaymentFilterable;
  in(column: "status", values: readonly PaymentStatus[]): PaymentFilterable;
};

/** Applies the filters shared by the payments list and its tab counts. */
function filterPayments<Q extends PaymentFilterable>(
  query: Q,
  filters: PaymentFilters,
  view: PaymentView,
): Q {
  let next: PaymentFilterable = query;
  const since = periodStart(filters.period);
  if (since) next = next.gte("created_at", since.toISOString());
  if (filters.method !== "all") next = next.eq("payment_method", filters.method);
  if (filters.tenantPhone) next = next.eq("tenant_phone", filters.tenantPhone);
  const pattern = searchPattern(filters.search);
  if (pattern)
    next = next.or(searchColumns.map((column) => `${column}.ilike.${pattern}`).join(","));
  if (view !== "all") next = next.in("status", paymentViewStatuses[view]);
  // Each method returns the same builder, so the original type still holds.
  return next as Q;
}

/** One page of payments, newest first, filtered on the server. */
export function paymentsQueryOptions(filters: PaymentListFilters) {
  return queryOptions({
    queryKey: [...queryKeys.payments, "list", filters],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Page<Payment>> => {
      const supabase = getSupabaseBrowserClient();
      const fetchPage = (page: number) => {
        const { from, to } = pageRange(page);
        const query = supabase
          .from("payments")
          .select("*", { count: "exact" })
          .order("created_at", { ascending: false })
          .order("id", { ascending: false });
        return filterPayments(query, filters, filters.view).range(from, to);
      };

      let page = Math.max(1, filters.page);
      let { data, count, error } = await fetchPage(page);
      // Asking past the last page (rows were deleted, or a stale link) is a 416 from
      // PostgREST. Fall back to the last page that exists.
      if (error?.code === "PGRST103") {
        const head = await filterPayments(
          supabase.from("payments").select("id", { count: "exact", head: true }),
          filters,
          filters.view,
        );
        page = clampPage(page, head.count ?? 0);
        ({ data, count, error } = await fetchPage(page));
      }
      if (error) throw new Error(error.message);
      return { rows: data ?? [], total: count ?? 0, page };
    },
  });
}

/** Row counts for each status tab under the current filters. */
export function paymentViewCountsQueryOptions(filters: PaymentFilters) {
  return queryOptions({
    queryKey: [...queryKeys.payments, "view-counts", filters],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Record<PaymentView, number>> => {
      const supabase = getSupabaseBrowserClient();
      const entries = await Promise.all(
        paymentViewValues.map(async (view) => {
          const query = supabase.from("payments").select("id", { count: "exact", head: true });
          const { count, error } = await filterPayments(query, filters, view);
          if (error) throw new Error(error.message);
          return [view, count ?? 0] as const;
        }),
      );
      return Object.fromEntries(entries) as Record<PaymentView, number>;
    },
  });
}

/** The most recent payments for the overview table. */
export function recentPaymentsQueryOptions(period: Period, limit: number) {
  return queryOptions({
    queryKey: [...queryKeys.payments, "recent", period, limit],
    queryFn: async (): Promise<Payment[]> => {
      const supabase = getSupabaseBrowserClient();
      let query = supabase
        .from("payments")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      const since = periodStart(period);
      if (since) query = query.gte("created_at", since.toISOString());
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}

export function paymentMediaUrlQueryOptions(path: string | null | undefined) {
  return queryOptions({
    queryKey: [...queryKeys.payments, "media-url", path ?? null],
    queryFn: async (): Promise<string | null> => {
      if (!path) return null;

      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase.storage
        .from(PAYMENT_PROOF_BUCKET)
        .createSignedUrl(path, 5 * 60);
      if (error) throw new Error(error.message);
      return data.signedUrl;
    },
    enabled: !!path,
    staleTime: 4 * 60_000,
  });
}

export function paymentSummaryQueryOptions(period: Period) {
  return queryOptions({
    queryKey: [...queryKeys.dashboard, "summary", period],
    queryFn: () => loadPaymentSummary(period),
  });
}

export const savePaymentMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.payments, "save"],
  mutationFn: async ({ id, values }: SavePaymentInput): Promise<void> => {
    const supabase = getSupabaseBrowserClient();
    const payload = toPaymentPayload(values);

    if (id) {
      const updatePayload: PaymentUpdate = payload;
      const { error } = await supabase.from("payments").update(updatePayload).eq("id", id);
      if (error) throw new Error(error.message);
      return;
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (userError) throw new Error(userError.message);
    if (!userId) throw new Error("You must be signed in.");

    const insertPayload: PaymentInsert = {
      ...payload,
      created_by: userId,
      status: "received",
      extraction_method: "manual",
    };
    const { error } = await supabase.from("payments").insert(insertPayload);
    if (error) throw new Error(error.message);
  },
});

export const deletePaymentMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.payments, "delete"],
  mutationFn: async (paymentId: string): Promise<void> => {
    const supabase = getSupabaseBrowserClient();
    const { error } = await supabase.from("payments").delete().eq("id", paymentId);
    if (error) throw new Error(error.message);
  },
});

async function loadPaymentSummary(period: Period): Promise<PaymentSummary> {
  const supabase = getSupabaseBrowserClient();
  const since = periodStart(period)?.toISOString() ?? null;

  function countWhere(statuses: PaymentStatus[] | null) {
    let query = supabase.from("payments").select("id", { count: "exact", head: true });
    if (since) query = query.gte("created_at", since);
    if (statuses) query = query.in("status", statuses);
    return query;
  }

  const results = await Promise.all([
    countWhere(null),
    countWhere(paymentViewStatuses.verified),
    countWhere(paymentViewStatuses.unverified),
    countWhere(paymentViewStatuses.disputed),
    countWhere(paymentViewStatuses.rejected),
  ]);
  const failed = results.find((result) => result.error);
  if (failed?.error) throw new Error(failed.error.message);

  const [captured, verified, unverified, disputed, rejected] = results;
  return {
    captured: captured.count ?? 0,
    verified: verified.count ?? 0,
    unverified: unverified.count ?? 0,
    disputed: disputed.count ?? 0,
    rejected: rejected.count ?? 0,
  };
}

function toPaymentPayload(values: PaymentFormValues) {
  return {
    tenant_name: values.tenant_name.trim(),
    tenant_phone: nullable(values.tenant_phone),
    property_name: nullable(values.property_name),
    unit: nullable(values.unit),
    amount: values.amount,
    currency: values.currency.trim().toUpperCase(),
    payment_method: values.payment_method,
    transaction_reference: nullable(values.transaction_reference),
    payment_date: values.payment_date,
    rent_period: nullable(values.rent_period),
    original_media_path: nullable(values.original_media_path),
    notes: nullable(values.notes),
  };
}

function nullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export type PaymentDetail = Payment & {
  inbound_message: InboundMessage | null;
  tenant: Pick<
    Tenant,
    "id" | "full_name" | "phone_e164" | "whatsapp_name" | "property_name" | "unit" | "monthly_rent"
  > | null;
};

/** One payment with the WhatsApp message it came from (including the raw webhook payload). */
export function paymentDetailQueryOptions(paymentId: string | null) {
  return queryOptions({
    queryKey: [...queryKeys.payments, "detail", paymentId],
    queryFn: async (): Promise<PaymentDetail | null> => {
      if (!paymentId) return null;
      const { data, error } = await getSupabaseBrowserClient()
        .from("payments")
        .select(
          `*,
          inbound_message:inbound_messages!payments_inbound_message_id_fkey(*),
          tenant:tenants(id, full_name, phone_e164, whatsapp_name, property_name, unit, monthly_rent)`,
        )
        .eq("id", paymentId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
    enabled: paymentId !== null,
  });
}
