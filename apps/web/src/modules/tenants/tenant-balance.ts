import { paymentViewForStatus } from "@/modules/payments/payment-views";

type BalancePayment = {
  amount: number;
  status: string;
  rent_period: string | null;
  payment_date: string;
};

type BalanceTenant = {
  monthly_rent: number | null;
  rent_start_date: string | null;
};

export type MonthSummary = {
  period: string;
  rentDue: number | null;
  verified: number;
  pending: number;
};

export type TenantSummary = {
  thisMonth: MonthSummary & {
    paymentsCount: number;
    pendingCount: number;
    disputedCount: number;
    outstanding: number | null;
  };
  overall: { expected: number; verified: number; outstanding: number } | null;
  history: MonthSummary[];
};

/** `YYYY-MM-01` for the payment's rent period, falling back to the month it was paid. */
export function periodOf(payment: Pick<BalancePayment, "rent_period" | "payment_date">): string {
  return `${(payment.rent_period ?? payment.payment_date).slice(0, 7)}-01`;
}

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
}

/** Rent periods from the start month through the current month, inclusive. */
export function rentPeriodsElapsed(startDate: string, now: Date): number {
  const startYear = Number(startDate.slice(0, 4));
  const startMonth = Number(startDate.slice(5, 7));
  const months = (now.getFullYear() - startYear) * 12 + (now.getMonth() + 1 - startMonth) + 1;
  return Math.max(0, months);
}

/**
 * What a tenant sees at a glance. Only verified payments reduce what is owed; unverified
 * ones are shown as pending. "Overall" is rent × months since the start date minus
 * verified payments: it ignores deposits, arrears carried in from before the start date
 * and penalties, which belong to the accounting system.
 */
export function summarizeTenant(
  tenant: BalanceTenant,
  payments: BalancePayment[],
  now: Date = new Date(),
  historyMonths = 6,
): TenantSummary {
  const current = monthKey(now);
  const rent = tenant.monthly_rent;

  const byPeriod = new Map<string, { verified: number; pending: number }>();
  let thisMonthCount = 0;
  let pendingCount = 0;
  let disputedCount = 0;
  let verifiedSinceStart = 0;

  for (const payment of payments) {
    const period = periodOf(payment);
    const view = paymentViewForStatus(payment.status);
    const bucket = byPeriod.get(period) ?? { verified: 0, pending: 0 };

    if (view === "verified") {
      bucket.verified += payment.amount;
      if (!tenant.rent_start_date || period >= `${tenant.rent_start_date.slice(0, 7)}-01`) {
        verifiedSinceStart += payment.amount;
      }
    } else if (view === "unverified") {
      bucket.pending += payment.amount;
      if (period === current) pendingCount += 1;
    } else if (view === "disputed" && period === current) {
      disputedCount += 1;
    }
    if (period === current) thisMonthCount += 1;
    byPeriod.set(period, bucket);
  }

  const history: MonthSummary[] = [];
  for (let offset = historyMonths - 1; offset >= 0; offset -= 1) {
    const period = monthKey(new Date(now.getFullYear(), now.getMonth() - offset, 1));
    const totals = byPeriod.get(period) ?? { verified: 0, pending: 0 };
    const started = !tenant.rent_start_date || period >= `${tenant.rent_start_date.slice(0, 7)}-01`;
    history.push({ period, rentDue: rent !== null && started ? rent : null, ...totals });
  }

  const thisMonthTotals = byPeriod.get(current) ?? { verified: 0, pending: 0 };
  const overall =
    rent !== null && tenant.rent_start_date
      ? (() => {
          const expected = rent * rentPeriodsElapsed(tenant.rent_start_date, now);
          return {
            expected,
            verified: verifiedSinceStart,
            outstanding: Math.max(0, expected - verifiedSinceStart),
          };
        })()
      : null;

  return {
    thisMonth: {
      period: current,
      rentDue: rent,
      ...thisMonthTotals,
      paymentsCount: thisMonthCount,
      pendingCount,
      disputedCount,
      outstanding: rent === null ? null : Math.max(0, rent - thisMonthTotals.verified),
    },
    overall,
    history,
  };
}
