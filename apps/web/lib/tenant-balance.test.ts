import { describe, expect, it } from "vite-plus/test";

import { rentPeriodsElapsed, summarizeTenant } from "./tenant-balance";

const now = new Date(2026, 11, 11);
const tenant = { monthly_rent: 10_000, rent_start_date: "2026-10-01" };

function payment(
  amount: number,
  status: string,
  rent_period: string | null,
  payment_date = "2026-12-05",
) {
  return { amount, status, rent_period, payment_date };
}

describe("rentPeriodsElapsed", () => {
  it("counts the start month and the current month", () => {
    expect(rentPeriodsElapsed("2026-10-15", now)).toBe(3);
    expect(rentPeriodsElapsed("2026-12-01", now)).toBe(1);
    expect(rentPeriodsElapsed("2027-01-01", now)).toBe(0);
  });
});

describe("summarizeTenant", () => {
  it("counts only verified payments against rent and shows unverified as pending", () => {
    const summary = summarizeTenant(
      tenant,
      [
        payment(6_000, "approved", "2026-12-01"),
        payment(2_000, "needs_review", "2026-12-01"),
        payment(1_000, "disputed", "2026-12-01"),
        payment(10_000, "reconciled", "2026-11-01", "2026-11-03"),
      ],
      now,
    );

    expect(summary.thisMonth).toMatchObject({
      period: "2026-12-01",
      rentDue: 10_000,
      verified: 6_000,
      pending: 2_000,
      paymentsCount: 3,
      pendingCount: 1,
      disputedCount: 1,
      outstanding: 4_000,
    });
    // Oct + Nov + Dec = 30,000 expected; 16,000 verified.
    expect(summary.overall).toEqual({ expected: 30_000, verified: 16_000, outstanding: 14_000 });
  });

  it("falls back to the payment month when rent period is missing", () => {
    const summary = summarizeTenant(tenant, [payment(10_000, "approved", null, "2026-12-02")], now);
    expect(summary.thisMonth.outstanding).toBe(0);
  });

  it("never reports a negative balance when a tenant overpays", () => {
    const summary = summarizeTenant(tenant, [payment(50_000, "approved", "2026-12-01")], now);
    expect(summary.thisMonth.outstanding).toBe(0);
    expect(summary.overall?.outstanding).toBe(0);
  });

  it("omits balances when rent or start date is unknown", () => {
    const summary = summarizeTenant({ monthly_rent: null, rent_start_date: null }, [], now);
    expect(summary.thisMonth.outstanding).toBeNull();
    expect(summary.overall).toBeNull();
    expect(summary.history).toHaveLength(6);
    expect(summary.history.every((month) => month.rentDue === null)).toBe(true);
  });

  it("marks months before the start date as having no rent due", () => {
    const summary = summarizeTenant(tenant, [], now);
    expect(summary.history.map((month) => month.rentDue)).toEqual([
      null,
      null,
      null,
      10_000,
      10_000,
      10_000,
    ]);
  });
});
