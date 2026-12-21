"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  CircleAlertIcon,
  InboxIcon,
  MessageSquarePlusIcon,
  PencilLineIcon,
  RotateCwIcon,
} from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { Suspense, useState } from "react";

import { CaptureHealthAlert } from "@/components/capture-health-alert";
import { InboundDetailDialog } from "@/components/inbound-detail-dialog";
import { ListToolbar } from "@/components/list-toolbar";
import { ProcessingStatusBadge, processingStatusMeta } from "@/components/message-source";
import { PageHeader } from "@/components/page-header";
import { PaymentDetailDialog } from "@/components/payment-detail-dialog";
import { PaymentSheet } from "@/components/payment-sheet";
import { TablePagination } from "@/components/table-pagination";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentProfile } from "@/hooks/use-current-profile";
import { useListSearch } from "@/hooks/use-list-search";
import {
  captureHealthQueryOptions,
  inboundMessagesQueryOptions,
  inboundStatusCountsQueryOptions,
  inboundStatusValues,
  manualCaptureMutationOptions,
  retryInboundMutationOptions,
  type InboundStatusFilter,
  type ProcessingResult,
} from "@/data-access-layer/inbound/inbound-query-options";
import { queryKeys } from "@/data-access-layer/query-keys";
import { pageParam } from "@/lib/pagination";
import type { InboundMessage, Payment } from "@/types/database";

const filterLabels: Record<InboundStatusFilter, string> = {
  all: "All",
  failed: "Failed",
  pending: "Pending",
  processed: "Captured",
  duplicate: "Duplicate",
  ignored: "Not a payment",
};

const statusParam = parseAsStringLiteral(inboundStatusValues).withDefault("all");

export default function InboxPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Inbox />
    </Suspense>
  );
}

function Inbox() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useQueryState("status", statusParam);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [selected, setSelected] = useState<InboundMessage | null>(null);
  const [enterOnOpen, setEnterOnOpen] = useState(false);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Payment | null | undefined>(undefined);
  const { isAdmin } = useCurrentProfile();
  const [page, setPage] = useQueryState("page", pageParam);
  const { text: search, setText: setSearch, term: searchTerm, searching } = useListSearch();
  const messagesQuery = useQuery(inboundMessagesQueryOptions(status, searchTerm, page));
  const countsQuery = useQuery(inboundStatusCountsQueryOptions(searchTerm));
  const healthQuery = useQuery(captureHealthQueryOptions);
  const retry = useMutation({
    ...retryInboundMutationOptions,
    onSuccess: () => invalidateCapture(queryClient),
  });

  const health = healthQuery.data;
  const messages = messagesQuery.data?.rows ?? [];

  function showStatus(next: InboundStatusFilter) {
    void setStatus(next);
    void setPage(null);
  }
  // Keep the open message current as Realtime refetches the list.
  const openMessage = selected
    ? (messages.find((message) => message.id === selected.id) ?? selected)
    : null;

  return (
    <>
      <PageHeader
        title="Capture log"
        description="Every WhatsApp message the webhook received, and what happened to it."
        actions={
          <Button onClick={() => setCaptureOpen(true)}>
            <MessageSquarePlusIcon data-icon="inline-start" />
            Capture a missed message
          </Button>
        }
      />

      <CaptureHealthAlert
        action={
          status === "failed" ? null : (
            <Button size="sm" variant="outline" onClick={() => showStatus("failed")}>
              Show failed
            </Button>
          )
        }
      />

      <p className="text-sm text-muted-foreground">
        Received today:{" "}
        <span className="font-medium text-foreground tabular-nums">
          {health?.receivedToday ?? "…"}
        </span>
        . Compare with the chat count in WhatsApp; if WhatsApp shows more, one did not reach us.
      </p>

      {retry.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{retry.error.message}</AlertDescription>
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
            placeholder: "Sender, phone, message text",
            label: "Search messages",
            searching,
          }}
          filter={{
            label: "Filter by result",
            value: status,
            options: inboundStatusValues.map((value) => ({
              value,
              label: filterLabels[value],
              count: countsQuery.data?.[value],
              tone: value === "failed" ? "destructive" : undefined,
            })),
            onChange: showStatus,
          }}
        />
        <CardContent className="px-0">
          {messagesQuery.isPending ? (
            <div className="flex flex-col gap-2 p-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : null}
          {messagesQuery.error ? (
            <p className="p-4 text-sm text-destructive">{messagesQuery.error.message}</p>
          ) : null}
          {!messagesQuery.isPending && messages.length === 0 ? (
            <Empty className="min-h-64">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <InboxIcon />
                </EmptyMedia>
                <EmptyTitle>No messages here</EmptyTitle>
                <EmptyDescription>{inboxEmptyText(status, searchTerm)}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : null}
          {messages.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Received</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>Message</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead className="pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {messages.map((message) => (
                  <TableRow
                    key={message.id}
                    tabIndex={0}
                    aria-label={`Open message from ${message.from_name ?? message.from_phone}`}
                    className="cursor-pointer align-top"
                    onClick={(event) => {
                      if ((event.target as HTMLElement).closest("a, button")) return;
                      setSelected(message);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && event.target === event.currentTarget) {
                        setSelected(message);
                      }
                    }}
                  >
                    <TableCell className="pl-4 text-muted-foreground tabular-nums">
                      {format(new Date(message.received_at), "d MMM, HH:mm")}
                      {message.channel === "manual" ? <div className="text-xs">By hand</div> : null}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{message.from_name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        {message.from_phone}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-md whitespace-normal">
                      <p
                        className="line-clamp-2 font-mono text-xs"
                        title={message.body ?? undefined}
                      >
                        {message.body ?? `[${message.message_type}]`}
                      </p>
                    </TableCell>
                    <TableCell className="max-w-64 whitespace-normal">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ProcessingStatusBadge status={message.processing_status} />
                        {message.escalated_at ? (
                          <Badge variant="warning-light">Needs manual check</Badge>
                        ) : null}
                        {!message.escalated_at && message.failure_notice_sent_at ? (
                          <Badge variant="outline">Resend requested</Badge>
                        ) : null}
                      </div>
                      {message.processing_error ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {message.processing_error}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      {message.payment_id ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setPaymentId(message.payment_id)}
                        >
                          View payment
                        </Button>
                      ) : null}
                      {message.processing_status === "failed" && !message.payment_id ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEnterOnOpen(true);
                            setSelected(message);
                          }}
                        >
                          <PencilLineIcon data-icon="inline-start" />
                          Enter manually
                        </Button>
                      ) : null}
                      {["failed", "pending", "ignored"].includes(message.processing_status) ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={retry.isPending && retry.variables === message.id}
                          onClick={() => retry.mutate(message.id)}
                        >
                          <RotateCwIcon data-icon="inline-start" />
                          Retry
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
          <TablePagination
            page={messagesQuery.data?.page ?? page}
            total={messagesQuery.data?.total ?? 0}
          />
        </CardContent>
      </Card>

      <ManualCaptureSheet open={captureOpen} onOpenChange={setCaptureOpen} />
      <InboundDetailDialog
        message={openMessage}
        onOpenChange={(open) => {
          if (!open) {
            setSelected(null);
            setEnterOnOpen(false);
            retry.reset();
          }
        }}
        onOpenPayment={(id) => {
          setSelected(null);
          setPaymentId(id);
        }}
        onRetry={(id) => retry.mutate(id)}
        retrying={retry.isPending}
        retryError={retry.error}
        startEntering={enterOnOpen}
      />
      <PaymentDetailDialog
        paymentId={paymentId}
        onOpenChange={(open) => {
          if (!open) setPaymentId(null);
        }}
        onEdit={(payment) => {
          setPaymentId(null);
          setEditing(payment);
        }}
        canDelete={isAdmin}
      />
      <PaymentSheet payment={editing} onClose={() => setEditing(undefined)} />
    </>
  );
}

function invalidateCapture(queryClient: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.inbound }),
    queryClient.invalidateQueries({ queryKey: queryKeys.payments }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
    queryClient.invalidateQueries({ queryKey: queryKeys.tenants }),
  ]);
}

const resultCopy: Record<ProcessingResult["status"], string> = {
  processed: "Captured. It is now in the review queue.",
  duplicate: "Already captured earlier; nothing new was added.",
  ignored: "Saved, but it does not look like a payment.",
  failed: "Saved, but it could not be read automatically. It is in the Failed tab.",
  pending: "Saved; processing has not finished.",
};

function ManualCaptureSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [receivedAt, setReceivedAt] = useState("");
  const capture = useMutation({
    ...manualCaptureMutationOptions,
    onSuccess: () => invalidateCapture(queryClient),
  });

  function reset() {
    setPhone("");
    setName("");
    setBody("");
    setReceivedAt("");
    capture.reset();
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <SheetContent side="right" className="w-full sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>Capture a missed message</SheetTitle>
          <SheetDescription>
            Copy the message from the WhatsApp chat. It is parsed exactly like a webhook delivery;
            if the M-Pesa code was already captured, nothing is duplicated.
          </SheetDescription>
        </SheetHeader>
        <form
          id="manual-capture"
          className="flex flex-1 flex-col gap-4 overflow-y-auto px-4"
          onSubmit={(event) => {
            event.preventDefault();
            capture.mutate({ from_phone: phone, from_name: name, body, received_at: receivedAt });
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="capture-phone">Sender number</Label>
            <Input
              id="capture-phone"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="0712 345 678"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="capture-name">Sender name (optional)</Label>
            <Input
              id="capture-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="capture-body">Message</Label>
            <Textarea
              id="capture-body"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              className="min-h-40 font-mono text-xs"
              placeholder="ABC1234567 Confirmed. Ksh5,000.00 sent to …"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="capture-received">When it arrived in WhatsApp (optional)</Label>
            <Input
              id="capture-received"
              type="datetime-local"
              value={receivedAt}
              onChange={(event) => setReceivedAt(event.target.value)}
            />
          </div>
          {capture.error ? (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{capture.error.message}</AlertDescription>
            </Alert>
          ) : null}
          {capture.data ? (
            <Alert>
              <AlertTitle>{processingStatusMeta(capture.data.status).label}</AlertTitle>
              <AlertDescription>
                {resultCopy[capture.data.status]}
                {capture.data.error ? ` ${capture.data.error}` : ""}
              </AlertDescription>
            </Alert>
          ) : null}
        </form>
        <SheetFooter className="border-t">
          <Button type="submit" form="manual-capture" disabled={capture.isPending}>
            {capture.isPending ? "Capturing…" : "Capture"}
          </Button>
          {capture.data ? (
            <Button type="button" variant="outline" onClick={reset}>
              Capture another
            </Button>
          ) : null}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function inboxEmptyText(status: InboundStatusFilter, search: string): string {
  if (search.trim()) return "No messages match the search.";
  if (status === "all") return "Nothing has arrived from WhatsApp yet.";
  return `No ${filterLabels[status].toLowerCase()} messages.`;
}
