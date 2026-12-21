import type { Database } from "@/lib/supabase/database.types";

/** Row and enum aliases for the generated Supabase schema. */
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
