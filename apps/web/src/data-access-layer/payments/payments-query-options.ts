import { mutationOptions, queryOptions } from "@tanstack/react-query";

import type { PaymentFormValues } from "@/lib/payment-form";
import { paymentViewStatuses, periodStart, type Period } from "@/lib/payment-views";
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
  limit?: number;
};

export type PaymentSummary = {
  captured: number;
  verified: number;
  unverified: number;
  disputed: number;
  rejected: number;
};

export const PAYMENT_PROOF_BUCKET = "payment-proof";

export function paymentsQueryOptions(filters: PaymentFilters) {
  return queryOptions({
    queryKey: [...queryKeys.payments, "list", filters],
    queryFn: async (): Promise<Payment[]> => {
      const supabase = getSupabaseBrowserClient();
      let query = supabase.from("payments").select("*").order("created_at", { ascending: false });

      const since = periodStart(filters.period);
      if (since) query = query.gte("created_at", since.toISOString());
      if (filters.method !== "all") query = query.eq("payment_method", filters.method);
      if (filters.tenantPhone) query = query.eq("tenant_phone", filters.tenantPhone);
      if (filters.limit) query = query.limit(filters.limit);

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
