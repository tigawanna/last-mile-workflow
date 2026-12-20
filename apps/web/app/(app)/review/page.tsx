"use client";

import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import { CircleAlertIcon, ClipboardCheckIcon, PlayIcon, SearchIcon } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { Suspense, useState } from "react";

import { ListToolbar } from "@/components/list-toolbar";
import { PageHeader } from "@/components/page-header";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { ReviewDialog } from "@/components/review/review-dialog";
import { TablePagination } from "@/components/table-pagination";
import { tenantLabel } from "@/components/tenant-search-list";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useListSearch } from "@/hooks/use-list-search";
import {
  reviewFilterValues,
  reviewQueueCountsQueryOptions,
  reviewQueueQueryOptions,
  type ReviewFilter,
  type ReviewItem,
} from "@/data-access-layer/review/review-query-options";
import { PAGE_SIZE, pageParam } from "@/lib/pagination";
import { formatAmount } from "@/modules/payments/payment-views";

const reviewFilterParam = parseAsStringLiteral(reviewFilterValues).withDefault("all");

const reviewFilterLabels: Record<ReviewFilter, string> = {
  all: "All waiting",
  needs_review: "Needs review",
  received: "Received",
  unknown: "Unknown senders",
};

type Session = { queue: ReviewItem[]; startIndex: number; key: number };

export default function ReviewPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Review />
    </Suspense>
  );
}

function Review() {
  const [page, setPage] = useQueryState("page", pageParam);
  const [show, setShow] = useQueryState("show", reviewFilterParam);
  const { text: search, setText: setSearch, term: searchTerm, searching } = useListSearch();
  const queueQuery = useQuery(reviewQueueQueryOptions(show, searchTerm, page));
  const countsQuery = useQuery(reviewQueueCountsQueryOptions(searchTerm));
  // Search and filter run in the database; each page holds up to 50.
  const items = queueQuery.data?.rows ?? [];
  const total = queueQuery.data?.total ?? 0;
  const currentPage = queueQuery.data?.page ?? 1;
  const offset = (currentPage - 1) * PAGE_SIZE;
  const counts = countsQuery.data;
  const waiting = counts?.all;
  const unknownSenders = counts?.unknown ?? 0;
  const filtered = show !== "all" || searchTerm.trim() !== "";
  const [session, setSession] = useState<Session | null>(null);

  function start(startIndex: number, queue = items) {
    if (queue.length === 0) return;
    setSession({ queue, startIndex, key: Date.now() });
  }

  return (
    <>
      <PageHeader
        title="Review"
        description={
          queueQuery.isPending
            ? "Loading queue…"
            : `${waiting ?? total} waiting, oldest first${unknownSenders ? ` · ${unknownSenders} from unknown numbers` : ""}`
        }
        actions={
          <Button onClick={() => start(0)} disabled={items.length === 0}>
            <PlayIcon data-icon="inline-start" />
            {filtered ? `Review these ${items.length}` : "Start review"}
          </Button>
        }
      />

      {queueQuery.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{queueQuery.error.message}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="gap-0 overflow-clip py-0">
        <ListToolbar
          search={{
            value: search,
            onChange: (value) => {
              void setSearch(value || null);
              void setPage(null);
            },
            placeholder: "Sender, phone, M-Pesa code",
            label: "Search the review queue",
            searching,
          }}
          filter={{
            label: "Filter the review queue",
            value: show,
            options: reviewFilterValues.map((filter) => ({
              value: filter,
              label: reviewFilterLabels[filter],
              count: counts?.[filter],
              tone: filter === "unknown" ? "warning" : undefined,
            })),
            onChange: (next) => {
              void setShow(next);
              void setPage(null);
            },
          }}
        />
        <CardContent className="px-0">
          {queueQuery.isPending ? (
            <div className="flex flex-col gap-2 p-4">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-10 w-full" />
              ))}
            </div>
          ) : null}
          {!queueQuery.isPending && filtered && items.length === 0 ? (
            <Empty className="min-h-64">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchIcon />
                </EmptyMedia>
                <EmptyTitle>No matches</EmptyTitle>
                <EmptyDescription>Nothing waiting matches this search and filter.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : null}
          {!queueQuery.isPending && !filtered && items.length === 0 ? (
            <Empty className="min-h-72">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ClipboardCheckIcon />
                </EmptyMedia>
                <EmptyTitle>Nothing to review</EmptyTitle>
                <EmptyDescription>
                  New M-Pesa messages land here as soon as the webhook captures them.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : null}
          {items.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10 pl-4">#</TableHead>
                  <TableHead>Sender</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>M-Pesa code</TableHead>
                  <TableHead>Received</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-4 text-right">
                    <span className="sr-only">Review</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item, rowIndex) => {
                  const index = offset + rowIndex;
                  return (
                    <TableRow
                      key={item.id}
                      className="cursor-pointer"
                      onClick={() => start(rowIndex)}
                    >
                      <TableCell className="pl-4 text-muted-foreground tabular-nums">
                        {index + 1}
                      </TableCell>
                      <TableCell className="max-w-64">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium">
                            {item.tenant?.full_name ? tenantLabel(item.tenant) : item.tenant_name}
                          </span>
                          {item.tenant?.full_name ? null : (
                            <Badge variant="warning-light">Unknown</Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {item.inbound_message?.from_phone ?? item.tenant_phone ?? "No phone"}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatAmount(item.amount, item.currency)}
                      </TableCell>
                      <TableCell>
                        <code className="font-mono text-xs">
                          {item.transaction_reference ?? "—"}
                        </code>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDistanceToNowStrict(
                          new Date(item.inbound_message?.received_at ?? item.created_at),
                          { addSuffix: true },
                        )}
                      </TableCell>
                      <TableCell>
                        <PaymentStatusBadge status={item.status} />
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(event) => {
                            event.stopPropagation();
                            start(rowIndex);
                          }}
                        >
                          Review from here
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : null}
          <TablePagination page={currentPage} total={total} />
        </CardContent>
      </Card>

      {session ? (
        <ReviewDialog
          key={session.key}
          queue={session.queue}
          startIndex={session.startIndex}
          remainingCount={total}
          onClose={() => setSession(null)}
          onRestart={() => start(0)}
        />
      ) : null}
    </>
  );
}
