import { paymentMethods } from "@/modules/payments/payment-options";
import type { PaymentStatus } from "@/types/database";

/**
 * Review groupings staff work with. "Unverified" means no reviewer has acted on
 * the payment yet; "disputed" means month-end reconciliation could not find the
 * M-Pesa code in the bank statement, or found it with a different amount
 * (`insufficient`).
 */
export const paymentViewValues = ["all", "unverified", "verified", "disputed", "rejected"] as const;
export type PaymentView = (typeof paymentViewValues)[number];

export const paymentViewStatuses: Record<Exclude<PaymentView, "all">, PaymentStatus[]> = {
  unverified: ["received", "needs_review"],
  verified: ["approved", "reconciled"],
  disputed: ["disputed", "insufficient"],
  rejected: ["rejected", "failed"],
};

export const paymentViewLabels: Record<PaymentView, string> = {
  all: "All",
  unverified: "Unverified",
  verified: "Verified",
  disputed: "Disputed",
  rejected: "Rejected",
};

export function paymentViewForStatus(status: string): Exclude<PaymentView, "all"> | null {
  for (const [view, statuses] of Object.entries(paymentViewStatuses)) {
    if ((statuses as string[]).includes(status)) return view as Exclude<PaymentView, "all">;
  }
  return null;
}

export const periodValues = ["today", "7d", "30d", "month", "all"] as const;
export type Period = (typeof periodValues)[number];

export const periodLabels: Record<Period, string> = {
  today: "Today",
  "7d": "7 days",
  "30d": "30 days",
  month: "This month",
  all: "All time",
};

export const periodDescriptions: Record<Period, string> = {
  today: "since midnight",
  "7d": "in the last 7 days",
  "30d": "in the last 30 days",
  month: "this month",
  all: "all time",
};

/** Start of the capture window in the browser's local time; `null` means no lower bound. */
export function periodStart(period: Period, now: Date = new Date()): Date | null {
  switch (period) {
    case "today":
      return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    case "7d":
      return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    case "30d":
      return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    case "month":
      return new Date(now.getFullYear(), now.getMonth(), 1);
    case "all":
      return null;
  }
}

const paymentMethodLabels = new Map<string, string>(
  paymentMethods.map((method) => [method.value, method.label]),
);

export function formatPaymentMethod(value: string): string {
  return (
    paymentMethodLabels.get(value) ??
    value.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase())
  );
}

export function formatAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-KE", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}
