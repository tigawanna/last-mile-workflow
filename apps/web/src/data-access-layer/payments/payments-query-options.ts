import { mutationOptions, queryOptions } from "@tanstack/react-query";

import type { PaymentFormValues } from "@/lib/payment-form";
import { queryKeys } from "@/src/data-access-layer/query-keys";
import {
  getSupabaseBrowserClient,
  type Payment,
  type PaymentInsert,
  type PaymentUpdate,
} from "@/lib/supabase";

export type SavePaymentInput = {
  id: string | null;
  values: PaymentFormValues;
};

export type PaymentDashboard = {
  paymentsReceived: number;
  needsReview: number;
  approved: number;
  recentPayments: Payment[];
};

export type DashboardData = PaymentDashboard & { isAdmin: boolean };

export const PAYMENT_PROOF_BUCKET = "payment-proof";

export const paymentsQueryOptions = queryOptions({
  queryKey: queryKeys.payments,
  queryFn: async (): Promise<Payment[]> => {
    const supabase = getSupabaseBrowserClient();
    const { data, error } = await supabase
      .from("payments")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);
    return data ?? [];
  },
});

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

export const dashboardQueryOptions = queryOptions({
  queryKey: queryKeys.dashboard,
  queryFn: loadDashboard,
});

export const savePaymentMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.payments, "save"],
  mutationFn: async ({ id, values }: SavePaymentInput): Promise<void> => {
    const supabase = getSupabaseBrowserClient();
    const payload = toPaymentPayload(values);

    if (id) {
      const updatePayload: PaymentUpdate = payload;
      const { error } = await supabase
        .from("payments")
        .update(updatePayload)
        .eq("id", id);
      if (error) throw new Error(error.message);
      return;
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (userError) throw new Error(userError.message);
    if (!userId) throw new Error("You must be signed in.");

    const insertPayload: PaymentInsert = { ...payload, created_by: userId };
    const { error } = await supabase.from("payments").insert(insertPayload);
    if (error) throw new Error(error.message);
  },
});

export const deletePaymentMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.payments, "delete"],
  mutationFn: async (paymentId: string): Promise<void> => {
    const supabase = getSupabaseBrowserClient();
    const { error } = await supabase
      .from("payments")
      .delete()
      .eq("id", paymentId);
    if (error) throw new Error(error.message);
  },
});

async function loadDashboard(): Promise<DashboardData> {
  const supabase = getSupabaseBrowserClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw new Error(userError.message);
  const userId = userData.user?.id;

  const paymentDashboardQuery = supabase.rpc("get_payment_dashboard");
  const profileQuery = userId
    ? supabase.from("profiles").select("role").eq("id", userId).maybeSingle()
    : Promise.resolve({ data: null, error: null });

  const [dashboardResult, profileResult] = await Promise.all([
    paymentDashboardQuery,
    profileQuery,
  ]);
  if (dashboardResult.error) throw new Error(dashboardResult.error.message);
  if (profileResult.error) throw new Error(profileResult.error.message);

  const paymentDashboard = dashboardResult.data as PaymentDashboard | null;

  return {
    paymentsReceived: paymentDashboard?.paymentsReceived ?? 0,
    needsReview: paymentDashboard?.needsReview ?? 0,
    approved: paymentDashboard?.approved ?? 0,
    recentPayments: paymentDashboard?.recentPayments ?? [],
    isAdmin: profileResult.data?.role === "admin",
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
    status: values.status,
  };
}

function nullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
