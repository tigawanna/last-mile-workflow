import { mutationOptions, queryOptions } from "@tanstack/react-query";

import { paymentViewStatuses } from "@/lib/payment-views";
import {
  getSupabaseBrowserClient,
  type InboundMessage,
  type Payment,
  type PaymentReview,
  type Tenant,
} from "@/lib/supabase";
import { queryKeys } from "@/src/data-access-layer/query-keys";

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

/** Unverified payments, oldest first: the order they arrived in. */
export const reviewQueueQueryOptions = queryOptions({
  queryKey: [...queryKeys.payments, "review-queue"],
  queryFn: async (): Promise<ReviewItem[]> => {
    const supabase = getSupabaseBrowserClient();
    const { data, error } = await supabase
      .from("payments")
      .select(
        `*,
        inbound_message:inbound_messages!payments_inbound_message_id_fkey(id, body, from_phone, from_name, received_at, message_type, is_forwarded, channel),
        tenant:tenants(id, full_name, phone_e164, whatsapp_name, property_name, unit)`,
      )
      .in("status", paymentViewStatuses.unverified)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  },
});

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
    return data;
  },
});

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
