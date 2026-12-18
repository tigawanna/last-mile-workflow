import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/database.types";

export type AppProfile = Database["public"]["Tables"]["profiles"]["Row"];
export type AppRole = Database["public"]["Enums"]["app_role"];
export type Payment = Database["public"]["Tables"]["payments"]["Row"];
export type PaymentInsert = Database["public"]["Tables"]["payments"]["Insert"];
export type PaymentUpdate = Database["public"]["Tables"]["payments"]["Update"];
export type Tenant = Database["public"]["Tables"]["tenants"]["Row"];
export type TenantInsert = Database["public"]["Tables"]["tenants"]["Insert"];
export type InboundMessage = Database["public"]["Tables"]["inbound_messages"]["Row"];
export type PaymentReview = Database["public"]["Tables"]["payment_reviews"]["Row"];

export type PaymentMethod =
  | "m_pesa_paybill"
  | "direct_bank_transfer"
  | "bank_in_person"
  | "bank_receipt"
  | "transfer_receipt"
  | "m_pesa_confirmation"
  | "other";

export type PaymentStatus =
  | "received"
  | "needs_review"
  | "approved"
  | "rejected"
  | "reconciled"
  | "disputed"
  | "insufficient"
  | "failed";

export const paymentMethods: Array<{ value: PaymentMethod; label: string }> = [
  { value: "m_pesa_paybill", label: "M-Pesa Paybill" },
  { value: "m_pesa_confirmation", label: "M-Pesa confirmation" },
  { value: "direct_bank_transfer", label: "Direct bank transfer" },
  { value: "bank_in_person", label: "Bank in person" },
  { value: "bank_receipt", label: "Bank receipt" },
  { value: "transfer_receipt", label: "Transfer receipt" },
  { value: "other", label: "Other" },
];

export const paymentStatuses: Array<{ value: PaymentStatus; label: string }> = [
  { value: "received", label: "Received" },
  { value: "needs_review", label: "Needs review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "reconciled", label: "Reconciled" },
  { value: "disputed", label: "Disputed" },
  { value: "insufficient", label: "Insufficient" },
  { value: "failed", label: "Failed" },
];

let browserClient: SupabaseClient<Database> | undefined;

export function getSupabaseBrowserClient(): SupabaseClient<Database> {
  if (browserClient) {
    return browserClient;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  }

  browserClient = createClient<Database>(url, publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return browserClient;
}
