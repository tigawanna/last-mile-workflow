import { describe, expect, it } from "vite-plus/test";

import {
  formatAmount,
  formatPaymentMethod,
  paymentViewForStatus,
  paymentViewStatuses,
  periodStart,
} from "./payment-views";
import { paymentStatuses } from "@/modules/payments/payment-options";

describe("periodStart", () => {
  const now = new Date(2026, 11, 11, 15, 30);

  it("starts today at local midnight", () => {
    expect(periodStart("today", now)).toEqual(new Date(2026, 11, 11));
  });

  it("starts rolling windows exactly 7 and 30 days back", () => {
    expect(periodStart("7d", now)?.getTime()).toBe(now.getTime() - 7 * 86_400_000);
    expect(periodStart("30d", now)?.getTime()).toBe(now.getTime() - 30 * 86_400_000);
  });

  it("starts this month on the 1st", () => {
    expect(periodStart("month", now)).toEqual(new Date(2026, 11, 1));
  });

  it("has no lower bound for all time", () => {
    expect(periodStart("all", now)).toBeNull();
  });
});

describe("payment views", () => {
  it("places every payment status in exactly one view", () => {
    const grouped = Object.values(paymentViewStatuses).flat();
    for (const { value } of paymentStatuses) {
      expect(grouped.filter((status) => status === value)).toHaveLength(1);
    }
  });

  it("treats received and needs_review as unverified", () => {
    expect(paymentViewForStatus("received")).toBe("unverified");
    expect(paymentViewForStatus("needs_review")).toBe("unverified");
    expect(paymentViewForStatus("reconciled")).toBe("verified");
    expect(paymentViewForStatus("unknown_status")).toBeNull();
  });
});

describe("formatting", () => {
  it("labels known payment methods and title-cases unknown ones", () => {
    expect(formatPaymentMethod("m_pesa_paybill")).toBe("M-Pesa Paybill");
    expect(formatPaymentMethod("cash_drop")).toBe("Cash Drop");
  });

  it("formats amounts in the payment currency", () => {
    expect(formatAmount(2950, "KES")).toContain("2,950");
    expect(formatAmount(10, "XX1")).toBe("XX1 10.00");
  });
});
