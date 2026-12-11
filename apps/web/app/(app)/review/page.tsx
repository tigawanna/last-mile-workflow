"use client";

import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import { ClipboardCheckIcon, CircleAlertIcon, PlayIcon } from "lucide-react";
import { useQueryState } from "nuqs";
import { Suspense, useState } from "react";

import { TablePagination } from "@/components/table-pagination";
import { PAGE_SIZE, pageParam, paginate } from "@/lib/pagination";
import { PageHeader } from "@/components/page-header";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { ReviewDialog } from "@/components/review/review-dialog";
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
import { formatAmount } from "@/lib/payment-views";
import {
  reviewQueueQueryOptions,
  type ReviewItem,
} from "@/src/data-access-layer/review/review-query-options";

type Session = { queue: ReviewItem[]; startIndex: number; key: number };

export default function ReviewPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Review />
    </Suspense>
  );
}

function Review() {
  const [page] = useQueryState("page", pageParam);
  const queueQuery = useQuery(reviewQueueQueryOptions);
  const [session, setSession] = useState<Session | null>(null);
  const items = queueQuery.data ?? [];
  // The table shows 50 at a time; a review session still walks the whole queue.
  const shown = paginate(items, page);
  const offset = (shown.page - 1) * PAGE_SIZE;
  const unknownSenders = items.filter((item) => !item.tenant?.full_name).length;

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
            : `${items.length} waiting, oldest first${unknownSenders ? ` · ${unknownSenders} from unknown numbers` : ""}`
        }
        actions={
          <Button onClick={() => start(0)} disabled={items.length === 0}>
            <PlayIcon data-icon="inline-start" />
            Start review
          </Button>
        }
      />

      {queueQuery.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{queueQuery.error.message}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="py-0">
        <CardContent className="px-0">
          {queueQuery.isPending ? (
            <div className="flex flex-col gap-2 p-4">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-10 w-full" />
              ))}
            </div>
          ) : null}
          {!queueQuery.isPending && items.length === 0 ? (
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
                {shown.rows.map((item, rowIndex) => {
                  const index = offset + rowIndex;
                  return (
                    <TableRow key={item.id} className="cursor-pointer" onClick={() => start(index)}>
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
                            start(index);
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
          <TablePagination page={shown.page} total={shown.total} />
        </CardContent>
      </Card>

      {session ? (
        <ReviewDialog
          key={session.key}
          queue={session.queue}
          startIndex={session.startIndex}
          remainingCount={items.length}
          onClose={() => setSession(null)}
          onRestart={() => start(0)}
        />
      ) : null}
    </>
  );
}
