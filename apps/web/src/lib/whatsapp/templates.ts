import { format } from "date-fns";

import { defineTemplate } from "./template";

/*
 * The WhatsApp messages this app sends tenants. Staff edit the wording in Settings and
 * on the Disputes screen (stored in `workspace_settings`); these definitions say which
 * placeholders that wording may use and what each becomes. Safe to import in the
 * browser, where the editors use them for previews and validation.
 */

/** Demo tenants are named "Sample …"; tenants never see that prefix. */
function displayName(name: string | null | undefined): string {
  return (name ?? "").replace(/^Sample /, "").trim();
}

/** "5,000" for whole shillings, "2,450.50" when there are cents (never "2,450.5"). */
function shillings(amount: number): string {
  const value = Number(amount);
  const cents = Number.isInteger(value) ? 0 : 2;
  return value.toLocaleString("en-KE", {
    minimumFractionDigits: cents,
    maximumFractionDigits: cents,
  });
}

export type DisputeNoticePayment = {
  tenant_name: string;
  transaction_reference: string | null;
  amount: number;
  statement_amount?: number | null;
  payment_date: string;
  unit: string | null;
};

/**
 * Sent when a payment's code is missing from the bank statement (`disputed`) or the
 * statement shows less than the message said (`insufficient`). Both notices share
 * these placeholders.
 */
export const disputeNoticeTemplate = defineTemplate({
  variables: [
    { key: "tenant_name", label: "Tenant name" },
    { key: "code", label: "M-Pesa code" },
    { key: "amount", label: "Message amount" },
    { key: "statement_amount", label: "Statement amount" },
    { key: "payment_date", label: "Payment date" },
    { key: "period", label: "Statement month" },
    { key: "unit", label: "Unit" },
  ] as const,
  values: (payment: DisputeNoticePayment) => {
    const paid = new Date(`${payment.payment_date}T00:00:00`);
    return {
      tenant_name: displayName(payment.tenant_name),
      code: payment.transaction_reference ?? "(no code)",
      amount: shillings(payment.amount),
      statement_amount:
        payment.statement_amount === null || payment.statement_amount === undefined
          ? "(not on the statement)"
          : shillings(payment.statement_amount),
      payment_date: format(paid, "d MMM yyyy"),
      period: format(paid, "MMMM yyyy"),
      unit: payment.unit ?? "your unit",
    };
  },
});

/** Sent once per failure run when a tenant's text looks like M-Pesa but cannot be read. */
export const unreadableReplyTemplate = defineTemplate({
  variables: [{ key: "tenant_name", label: "Tenant name" }] as const,
  values: (recipientName: string | null | undefined) => ({
    tenant_name: displayName(recipientName) || "there",
  }),
});

export type ReceiptNoticePayment = {
  tenant_name: string;
  transaction_reference: string | null;
  amount: number;
  payment_date: string;
  unit: string | null;
  /** What the tenant owes after this payment; null when no rent is set for them. */
  balance: number | null;
};

/**
 * Sent when staff accept or amend a payment, if switched on in Settings: the payment
 * was received, the bank statement confirms it at month end, and the balance now.
 */
export const receiptNoticeTemplate = defineTemplate({
  variables: [
    { key: "tenant_name", label: "Tenant name" },
    { key: "amount", label: "Amount" },
    { key: "code", label: "M-Pesa code" },
    { key: "payment_date", label: "Payment date" },
    { key: "unit", label: "Unit" },
    { key: "balance", label: "New balance" },
  ] as const,
  values: (payment: ReceiptNoticePayment) => ({
    tenant_name: displayName(payment.tenant_name),
    amount: shillings(payment.amount),
    code: payment.transaction_reference ?? "(no code)",
    payment_date: format(new Date(`${payment.payment_date}T00:00:00`), "d MMM yyyy"),
    unit: payment.unit ?? "your unit",
    balance: payment.balance === null ? "(not set)" : shillings(payment.balance),
  }),
});
