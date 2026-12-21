"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRightIcon, BookUpIcon, CircleAlertIcon, ReceiptTextIcon } from "lucide-react";
import Link from "next/link";
import { useQueryState } from "nuqs";
import { Suspense, useState } from "react";

import { CaptureHealthAlert } from "@/components/capture-health-alert";
import { ListToolbar } from "@/components/list-toolbar";
import { PageHeader } from "@/components/page-header";
import { PaymentSheet } from "@/components/payment-sheet";
import { PaymentsTable } from "@/components/payments-table";
import { PeriodToggle } from "@/components/period-toggle";
import { TenantDashboard } from "@/components/tenant-dashboard";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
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
import { useCurrentProfile } from "@/hooks/use-current-profile";
import { useListSearch } from "@/hooks/use-list-search";
import { useWorkspaceMode } from "@/hooks/use-workspace-mode";
import { readyToExportCountQueryOptions } from "@/data-access-layer/accounting/accounting-query-options";
import {
  paymentSummaryQueryOptions,
  recentPaymentsQueryOptions,
  type PaymentSummary,
} from "@/data-access-layer/payments/payments-query-options";
import { periodDescriptions } from "@/modules/payments/payment-views";
import { periodParam } from "@/modules/payments/search-params";
import type { Payment } from "@/types/database";
import { cn } from "@/lib/utils";

const RECENT_LIMIT = 10;

export default function OverviewPage() {
  const mode = useWorkspaceMode();
  if (mode.kind === "tenant") return <TenantDashboard tenantId={mode.tenantId} />;

  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Overview />
    </Suspense>
  );
}

function Overview() {
  const { isAdmin } = useCurrentProfile();
  const [period, setPeriod] = useQueryState("period", periodParam.withDefault("30d"));
  const [editing, setEditing] = useState<Payment | null | undefined>(undefined);

  const summaryQuery = useQuery(paymentSummaryQueryOptions(period));
  const { text: search, setText: setSearch, term: searchTerm, searching } = useListSearch();
  const recentQuery = useQuery(recentPaymentsQueryOptions(period, searchTerm, RECENT_LIMIT));

  const summary = summaryQuery.data;
  const error = summaryQuery.error ?? recentQuery.error;
  const paymentsHref = (view?: string) =>
    `/payments?period=${period}${view ? `&view=${view}` : ""}${
      searchTerm.trim() && !view ? `&q=${encodeURIComponent(searchTerm.trim())}` : ""
    }`;

  return (
    <>
      <PageHeader
        title="Overview"
        description={`Payments captured ${periodDescriptions[period]}`}
        actions={<PeriodToggle value={period} onChange={(next) => void setPeriod(next)} />}
      />

      <CaptureHealthAlert
        action={
          <Button
            size="sm"
            variant="outline"
            render={<Link href="/inbox?status=failed" />}
            nativeButton={false}
          >
            Open capture log
          </Button>
        }
      />

      <ExportReadyNotice />

      {error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-label="Payment summary">
        <CapturedCard summary={summary} loading={summaryQuery.isPending} />
        <VerifiedCard summary={summary} loading={summaryQuery.isPending} />
        <ActionCard
          title="Unverified"
          value={summary?.unverified}
          loading={summaryQuery.isPending}
          description="No reviewer has checked these yet"
          href="/review"
          linkLabel="Review"
          tone="warning"
        />
        <ActionCard
          title="Disputed"
          value={summary?.disputed}
          loading={summaryQuery.isPending}
          description="M-Pesa code missing from the bank statement"
          href="/disputes"
          linkLabel="Tell tenants"
          tone="destructive"
        />
      </section>

      <Card className="gap-0 overflow-clip pb-0">
        <CardHeader className="pb-4">
          <CardTitle>Latest payments</CardTitle>
          <CardDescription>
            The {RECENT_LIMIT} most recent{searchTerm.trim() ? " matching the search," : ""}{" "}
            captured {periodDescriptions[period]}
          </CardDescription>
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              render={<Link href={paymentsHref()} />}
              nativeButton={false}
            >
              View all
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardAction>
        </CardHeader>
        <ListToolbar
          search={{
            value: search,
            onChange: (value) => void setSearch(value || null),
            placeholder: "Tenant, phone, property, M-Pesa code",
            label: "Search latest payments",
            searching,
          }}
          className="border-t"
        />
        <CardContent className="px-0">
          <PaymentsTable
            payments={recentQuery.data ?? []}
            loading={recentQuery.isPending}
            canDelete={isAdmin}
            onEdit={setEditing}
            empty={
              <Empty className="min-h-56">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ReceiptTextIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {searchTerm.trim()
                      ? "No matching payments"
                      : `No payments ${periodDescriptions[period]}`}
                  </EmptyTitle>
                  <EmptyDescription>
                    {searchTerm.trim()
                      ? "Try another name, phone number or M-Pesa code, or a longer period."
                      : "Payments appear here as soon as a tenant forwards an M-Pesa message."}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            }
          />
        </CardContent>
      </Card>

      <PaymentSheet payment={editing} onClose={() => setEditing(undefined)} />
    </>
  );
}

function StatValue({ value, loading }: { value: number | undefined; loading: boolean }) {
  if (loading) return <Skeleton className="h-8 w-16" />;
  return <span className="tabular-nums">{value ?? 0}</span>;
}

const segments = [
  { key: "verified", label: "Verified", className: "bg-success" },
  { key: "unverified", label: "Unverified", className: "bg-warning" },
  { key: "disputed", label: "Disputed", className: "bg-destructive" },
  { key: "rejected", label: "Rejected", className: "bg-muted-foreground/40" },
] as const satisfies ReadonlyArray<{ key: keyof PaymentSummary; label: string; className: string }>;

function CapturedCard({
  summary,
  loading,
}: {
  summary: PaymentSummary | undefined;
  loading: boolean;
}) {
  const total = summary?.captured ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardDescription>Payments captured</CardDescription>
        <CardTitle className="text-3xl font-semibold">
          <StatValue value={summary?.captured} loading={loading} />
        </CardTitle>
      </CardHeader>
      <CardFooter className="mt-auto flex-col items-stretch gap-3 border-t-0 bg-transparent pt-0">
        <div
          className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
          role="img"
          aria-label={segments
            .map((segment) => `${summary?.[segment.key] ?? 0} ${segment.label.toLowerCase()}`)
            .join(", ")}
        >
          {total > 0
            ? segments.map((segment) => {
                const count = summary?.[segment.key] ?? 0;
                if (count === 0) return null;
                return (
                  <div
                    key={segment.key}
                    className={cn("h-full", segment.className)}
                    style={{ flexGrow: count }}
                  />
                );
              })
            : null}
        </div>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {segments.map((segment) => (
            <li key={segment.key} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", segment.className)} aria-hidden />
              <span className="tabular-nums text-foreground">{summary?.[segment.key] ?? 0}</span>
              {segment.label}
            </li>
          ))}
        </ul>
      </CardFooter>
    </Card>
  );
}

function VerifiedCard({
  summary,
  loading,
}: {
  summary: PaymentSummary | undefined;
  loading: boolean;
}) {
  const verified = summary?.verified ?? 0;
  const captured = summary?.captured ?? 0;
  const percent = captured === 0 ? 0 : Math.round((verified / captured) * 100);

  return (
    <Card>
      <CardHeader>
        <CardDescription>Verified</CardDescription>
        <CardTitle className="flex items-baseline gap-1.5 text-3xl font-semibold">
          <StatValue value={summary?.verified} loading={loading} />
          {loading ? null : (
            <span className="text-base font-normal text-muted-foreground tabular-nums">
              of {captured}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardFooter className="mt-auto flex-col items-stretch gap-3 border-t-0 bg-transparent pt-0">
        <Progress value={percent} aria-label="Share of captured payments verified" />
        <p className="text-xs text-muted-foreground">
          <span className="text-foreground tabular-nums">{percent}%</span> approved or reconciled
        </p>
      </CardFooter>
    </Card>
  );
}

const toneDot = { warning: "bg-warning", destructive: "bg-destructive" } as const;

function ActionCard({
  title,
  value,
  loading,
  description,
  href,
  linkLabel,
  tone,
}: {
  title: string;
  value: number | undefined;
  loading: boolean;
  description: string;
  href: string;
  linkLabel: string;
  tone: keyof typeof toneDot;
}) {
  const hasItems = !loading && (value ?? 0) > 0;

  return (
    <Card>
      <CardHeader>
        <CardDescription className="flex items-center gap-2">
          <span
            aria-hidden
            className={cn("size-2 rounded-full", hasItems ? toneDot[tone] : "bg-muted")}
          />
          {title}
        </CardDescription>
        <CardTitle className="text-3xl font-semibold">
          <StatValue value={value} loading={loading} />
        </CardTitle>
        <CardAction>
          <Button
            variant={hasItems ? "outline" : "ghost"}
            size="sm"
            render={<Link href={href} />}
            nativeButton={false}
          >
            {linkLabel}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </CardAction>
      </CardHeader>
      <CardFooter className="mt-auto border-t-0 bg-transparent pt-0">
        <p className="text-xs text-muted-foreground">{description}</p>
      </CardFooter>
    </Card>
  );
}

/** Admins: verified payments the accounting system has not been sent yet. */
function ExportReadyNotice() {
  const { isAdmin } = useCurrentProfile();
  const readyQuery = useQuery({ ...readyToExportCountQueryOptions, enabled: isAdmin });
  const ready = readyQuery.data ?? 0;
  if (!isAdmin || ready === 0) return null;
  return (
    <Alert>
      <BookUpIcon />
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span>
          {ready.toLocaleString()} verified {ready === 1 ? "payment has" : "payments have"} not been
          sent to accounting.
        </span>
        <Button size="sm" variant="outline" render={<Link href="/export" />} nativeButton={false}>
          Open export
        </Button>
      </AlertDescription>
    </Alert>
  );
}
