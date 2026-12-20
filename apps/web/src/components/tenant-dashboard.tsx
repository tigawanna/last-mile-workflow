"use client";

import { MyMessagesCard } from "@/components/outbound-messages";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { CircleAlertIcon, ReceiptTextIcon, UserRoundXIcon } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { tenantDashboardQueryOptions } from "@/data-access-layer/tenants/tenants-query-options";
import { formatAmount, paymentViewForStatus } from "@/modules/payments/payment-views";
import { summarizeTenant, type MonthSummary } from "@/modules/tenants/tenant-balance";
import { cn } from "@/lib/utils";

const kes = (amount: number) => formatAmount(amount, "KES");

export function TenantDashboard({ tenantId }: { tenantId: string | null }) {
  const dashboardQuery = useQuery(tenantDashboardQueryOptions(tenantId));

  if (!tenantId) {
    return (
      <Empty className="min-h-80 border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UserRoundXIcon />
          </EmptyMedia>
          <EmptyTitle>Account not linked yet</EmptyTitle>
          <EmptyDescription>
            Your sign-in is not connected to a tenant record. Ask the office to link it.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  if (dashboardQuery.isPending) {
    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-36 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (dashboardQuery.error) {
    return (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertDescription>{dashboardQuery.error.message}</AlertDescription>
      </Alert>
    );
  }

  const { tenant, payments } = dashboardQuery.data;
  const summary = summarizeTenant(tenant, payments);
  const month = summary.thisMonth;
  const monthName = format(new Date(`${month.period}T00:00:00`), "MMMM");
  const rentDue = month.rentDue;
  const paidShare = rentDue ? Math.min(100, (month.verified / rentDue) * 100) : 0;

  return (
    <>
      <PageHeader
        title={tenant.full_name ?? "My payments"}
        description={
          [tenant.property_name, tenant.unit].filter(Boolean).join(" · ") || "Your rent payments"
        }
      />

      {month.disputedCount > 0 ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>
            {month.disputedCount === 1
              ? "One payment could not be found on the bank statement"
              : `${month.disputedCount} payments could not be found on the bank statement`}
          </AlertTitle>
          <AlertDescription>
            Please contact the office with your M-Pesa message so they can check it.
          </AlertDescription>
        </Alert>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-label="Rent summary">
        <Card>
          <CardHeader>
            <CardDescription>Left to pay for {monthName}</CardDescription>
            <CardTitle className="text-3xl font-semibold tabular-nums">
              {month.outstanding === null ? "—" : kes(month.outstanding)}
            </CardTitle>
          </CardHeader>
          <CardFooter className="mt-auto flex-col items-stretch gap-2 border-t-0 bg-transparent pt-0">
            {rentDue === null ? (
              <p className="text-xs text-muted-foreground">Rent amount not set up yet.</p>
            ) : (
              <>
                <Progress value={paidShare} aria-label={`Share of ${monthName} rent confirmed`} />
                <p className="text-xs text-muted-foreground">
                  {kes(month.verified)} of {kes(rentDue)} confirmed
                </p>
              </>
            )}
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Confirmed in {monthName}</CardDescription>
            <CardTitle className="text-3xl font-semibold tabular-nums">
              {kes(month.verified)}
            </CardTitle>
          </CardHeader>
          <CardFooter className="mt-auto border-t-0 bg-transparent pt-0">
            <p className="text-xs text-muted-foreground">
              {month.paymentsCount} payment{month.paymentsCount === 1 ? "" : "s"} sent this month
            </p>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-2">
              <span
                aria-hidden
                className={cn(
                  "size-2 rounded-full",
                  month.pendingCount > 0 ? "bg-warning" : "bg-muted",
                )}
              />
              Waiting for confirmation
            </CardDescription>
            <CardTitle className="text-3xl font-semibold tabular-nums">
              {month.pendingCount}
            </CardTitle>
          </CardHeader>
          <CardFooter className="mt-auto border-t-0 bg-transparent pt-0">
            <p className="text-xs text-muted-foreground">
              {month.pendingCount > 0
                ? `${kes(month.pending)} received, being checked by the office`
                : "Nothing waiting"}
            </p>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Overall balance</CardDescription>
            <CardTitle className="text-3xl font-semibold tabular-nums">
              {summary.overall ? kes(summary.overall.outstanding) : "—"}
            </CardTitle>
          </CardHeader>
          <CardFooter className="mt-auto border-t-0 bg-transparent pt-0">
            <p className="text-xs text-muted-foreground">
              {summary.overall && tenant.rent_start_date
                ? `Since ${format(new Date(`${tenant.rent_start_date}T00:00:00`), "MMM yyyy")}: ${kes(summary.overall.verified)} of ${kes(summary.overall.expected)} confirmed`
                : "Needs a rent amount and start date from the office."}
            </p>
          </CardFooter>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Last 6 months</CardTitle>
            <CardDescription>Confirmed payments against rent due</CardDescription>
          </CardHeader>
          <CardContent>
            <MonthBars history={summary.history} />
          </CardContent>
        </Card>

        <Card className="gap-0 lg:col-span-3">
          <CardHeader className="pb-4">
            <CardTitle>Your payments</CardTitle>
            <CardDescription>Most recent first</CardDescription>
          </CardHeader>
          <CardContent className="border-t px-0">
            {payments.length === 0 ? (
              <Empty className="min-h-48">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ReceiptTextIcon />
                  </EmptyMedia>
                  <EmptyTitle>No payments yet</EmptyTitle>
                  <EmptyDescription>
                    Forward your M-Pesa confirmation on WhatsApp and it will show up here.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ul className="divide-y">
                {payments.slice(0, 8).map((payment) => (
                  <li key={payment.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium tabular-nums">
                        {formatAmount(payment.amount, payment.currency)}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {format(new Date(`${payment.payment_date}T00:00:00`), "d MMM yyyy")}
                        {payment.transaction_reference ? ` · ${payment.transaction_reference}` : ""}
                        {payment.rent_period
                          ? ` · for ${format(new Date(`${payment.rent_period}T00:00:00`), "MMMM")}`
                          : ""}
                      </div>
                    </div>
                    <TenantStatus status={payment.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <MyMessagesCard />
    </>
  );
}

/** Tenants see plain wording: "Confirmed" rather than internal review states. */
function TenantStatus({ status }: { status: string }) {
  const view = paymentViewForStatus(status);
  if (view === "unverified")
    return <PaymentStatusBadge status="needs_review" label="Being checked" />;
  if (view === "verified") return <PaymentStatusBadge status="approved" label="Confirmed" />;
  return <PaymentStatusBadge status={status} />;
}

function MonthBars({ history }: { history: MonthSummary[] }) {
  const max = Math.max(
    1,
    ...history.map((month) => Math.max(month.rentDue ?? 0, month.verified + month.pending)),
  );

  return (
    <div className="flex flex-col gap-3">
      <div
        className="flex h-40 items-end gap-2"
        role="img"
        aria-label="Confirmed and pending payments for the last six months"
      >
        {history.map((month) => {
          const confirmed = (month.verified / max) * 100;
          const pending = (month.pending / max) * 100;
          const due = month.rentDue === null ? null : (month.rentDue / max) * 100;
          return (
            <div key={month.period} className="relative flex h-full flex-1 flex-col justify-end">
              {due !== null ? (
                <div
                  className="absolute inset-x-0 border-t border-dashed border-muted-foreground/50"
                  style={{ bottom: `${due}%` }}
                  aria-hidden
                />
              ) : null}
              <div className="rounded-t-sm bg-warning/60" style={{ height: `${pending}%` }} />
              <div className="rounded-t-sm bg-success" style={{ height: `${confirmed}%` }} />
            </div>
          );
        })}
      </div>
      <div className="flex gap-2 text-center text-xs text-muted-foreground">
        {history.map((month) => (
          <span key={month.period} className="flex-1">
            {format(new Date(`${month.period}T00:00:00`), "MMM")}
          </span>
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-success" aria-hidden /> Confirmed
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-warning/60" aria-hidden /> Being checked
        </li>
        <li className="flex items-center gap-1.5">
          <span className="w-3 border-t border-dashed border-muted-foreground/50" aria-hidden />{" "}
          Rent due
        </li>
      </ul>
    </div>
  );
}
