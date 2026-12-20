"use client";

import { useQuery } from "@tanstack/react-query";
import {
  CircleAlertIcon,
  FilterXIcon,
  PlusIcon,
  ReceiptTextIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import { useQueryState } from "nuqs";
import { Suspense, useState } from "react";

import { ListToolbar } from "@/components/list-toolbar";
import { PageHeader } from "@/components/page-header";
import { PaymentSheet } from "@/components/payment-sheet";
import { PaymentsTable } from "@/components/payments-table";
import { PeriodToggle } from "@/components/period-toggle";
import { TablePagination } from "@/components/table-pagination";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentProfile } from "@/hooks/use-current-profile";
import { useListSearch } from "@/hooks/use-list-search";
import {
  paymentViewCountsQueryOptions,
  paymentsQueryOptions,
} from "@/data-access-layer/payments/payments-query-options";
import { pageParam } from "@/lib/pagination";
import { paymentMethodValues } from "@/modules/payments/payment-form";
import {
  formatPaymentMethod,
  paymentViewLabels,
  paymentViewValues,
  periodDescriptions,
} from "@/modules/payments/payment-views";
import {
  paymentMethodFilterValues,
  paymentMethodParam,
  paymentViewParam,
  periodParam,
  tenantPhoneParam,
} from "@/modules/payments/search-params";
import type { Payment } from "@/types/database";

export default function PaymentsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Payments />
    </Suspense>
  );
}

function Payments() {
  const { isAdmin } = useCurrentProfile();
  const [editing, setEditing] = useState<Payment | null | undefined>(undefined);
  const [period, setPeriod] = useQueryState("period", periodParam.withDefault("all"));
  const [view, setView] = useQueryState("view", paymentViewParam);
  const [method, setMethod] = useQueryState("method", paymentMethodParam);
  const { text: search, setText: setSearch, term: searchTerm, searching } = useListSearch();
  const [tenantPhone, setTenantPhone] = useQueryState("tenant", tenantPhoneParam);

  const [page, setPage] = useQueryState("page", pageParam);

  const filters = { period, method, tenantPhone, search: searchTerm };
  const paymentsQuery = useQuery(paymentsQueryOptions({ ...filters, view, page }));
  const countsQuery = useQuery(paymentViewCountsQueryOptions(filters));
  const payments = paymentsQuery.data?.rows ?? [];
  const total = paymentsQuery.data?.total ?? 0;
  const viewCounts = countsQuery.data;

  const term = search.trim();
  const hasFilters = Boolean(term) || method !== "all" || period !== "all" || tenantPhone !== null;

  /** Any filter change starts again from page 1. */
  function resetPage() {
    void setPage(null);
  }

  async function clearFilters() {
    await Promise.all([
      setSearch(null),
      setMethod(null),
      setPeriod(null),
      setTenantPhone(null),
      setPage(null),
    ]);
  }

  let empty: React.ReactNode;
  if (total === 0 && view === "all" && !hasFilters) {
    empty = (
      <Empty className="min-h-64">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ReceiptTextIcon />
          </EmptyMedia>
          <EmptyTitle>No payments yet</EmptyTitle>
          <EmptyDescription>
            Payments appear here when a tenant forwards an M-Pesa message, or when you record one by
            hand.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button size="sm" onClick={() => setEditing(null)}>
            <PlusIcon data-icon="inline-start" />
            New payment
          </Button>
        </EmptyContent>
      </Empty>
    );
  } else {
    empty = (
      <Empty className="min-h-64">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchIcon />
          </EmptyMedia>
          <EmptyTitle>No matching payments</EmptyTitle>
          <EmptyDescription>
            Nothing {view === "all" ? "" : `${paymentViewLabels[view].toLowerCase()} `}
            matches these filters.
          </EmptyDescription>
        </EmptyHeader>
        {hasFilters ? (
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={() => void clearFilters()}>
              <FilterXIcon data-icon="inline-start" />
              Clear filters
            </Button>
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }

  return (
    <>
      <PageHeader
        title="Payments"
        description={
          paymentsQuery.isPending
            ? "Loading payments…"
            : `${viewCounts?.all ?? total} captured ${periodDescriptions[period]}`
        }
        actions={
          <Button onClick={() => setEditing(null)}>
            <PlusIcon data-icon="inline-start" />
            New payment
          </Button>
        }
      />

      {paymentsQuery.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{paymentsQuery.error.message}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="gap-0 overflow-clip py-0">
        <ListToolbar
          search={{
            value: search,
            onChange: (value) => {
              void setSearch(value || null);
              resetPage();
            },
            placeholder: "Tenant, phone, property, M-Pesa code",
            label: "Search payments",
            searching,
          }}
          filter={{
            label: "Filter by status",
            value: view,
            options: paymentViewValues.map((value) => ({
              value,
              label: paymentViewLabels[value],
              count: viewCounts?.[value],
              tone: value === "disputed" ? "destructive" : undefined,
            })),
            onChange: (next) => {
              void setView(next);
              resetPage();
            },
          }}
        >
          <NativeSelect
            aria-label="Filter by payment method"
            value={method}
            onChange={(event) => {
              void setMethod(event.target.value as (typeof paymentMethodFilterValues)[number]);
              resetPage();
            }}
            className="lg:w-48"
          >
            <NativeSelectOption value="all">All methods</NativeSelectOption>
            {paymentMethodValues.map((value) => (
              <NativeSelectOption key={value} value={value}>
                {formatPaymentMethod(value)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {tenantPhone ? (
            <Badge variant="outline" className="h-8 gap-1.5 pr-1 font-normal">
              Tenant <span className="font-medium tabular-nums">{tenantPhone}</span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Show all tenants"
                onClick={() => {
                  void setTenantPhone(null);
                  resetPage();
                }}
              >
                <XIcon />
              </Button>
            </Badge>
          ) : null}
          <PeriodToggle
            value={period}
            onChange={(next) => {
              void setPeriod(next);
              resetPage();
            }}
          />
        </ListToolbar>

        <CardContent className="px-0">
          <PaymentsTable
            payments={payments}
            loading={paymentsQuery.isPending}
            canDelete={isAdmin}
            onEdit={setEditing}
            rows={8}
            empty={empty}
          />
          <TablePagination page={paymentsQuery.data?.page ?? page} total={total} />
        </CardContent>
      </Card>

      <PaymentSheet payment={editing} onClose={() => setEditing(undefined)} />
    </>
  );
}
