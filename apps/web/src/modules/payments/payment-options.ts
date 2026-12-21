import type { PaymentMethod, PaymentStatus } from "@/types/database";

/** Labels shown for each payment method and status in forms, filters and badges. */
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
