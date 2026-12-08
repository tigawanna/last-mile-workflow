import { z } from "zod";

export const paymentMethodValues = [
  "m_pesa_paybill",
  "m_pesa_confirmation",
  "direct_bank_transfer",
  "bank_in_person",
  "bank_receipt",
  "transfer_receipt",
  "other",
] as const;

export const paymentStatusValues = [
  "received",
  "needs_review",
  "approved",
  "rejected",
  "reconciled",
  "failed",
] as const;

export const paymentFormSchema = z.object({
  tenant_name: z.string().trim().min(1, "Tenant name is required.").max(200),
  tenant_phone: z.string().trim().max(50),
  property_name: z.string().trim().max(200),
  unit: z.string().trim().max(100),
  amount: z
    .number("Amount must be a number.")
    .finite()
    .nonnegative("Amount cannot be negative."),
  currency: z
    .string()
    .trim()
    .length(3, "Currency must be a three-letter code.")
    .regex(/^[a-zA-Z]{3}$/, "Currency must contain letters only."),
  payment_method: z.enum(paymentMethodValues),
  transaction_reference: z.string().trim().max(300),
  payment_date: z.string().min(1, "Payment date is required."),
  rent_period: z.string(),
  original_media_path: z.string().trim().max(2000),
  notes: z.string().max(5000),
  status: z.enum(paymentStatusValues),
});

export type PaymentFormValues = z.infer<typeof paymentFormSchema>;

export function emptyPaymentForm(): PaymentFormValues {
  return {
    tenant_name: "",
    tenant_phone: "",
    property_name: "",
    unit: "",
    amount: 0,
    currency: "KES",
    payment_method: "m_pesa_paybill",
    transaction_reference: "",
    payment_date: new Date().toISOString().slice(0, 10),
    rent_period: "",
    original_media_path: "",
    notes: "",
    status: "received",
  };
}
