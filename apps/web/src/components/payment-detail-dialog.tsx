"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  BadgeCheckIcon,
  CircleAlertIcon,
  MessageSquareOffIcon,
  PencilIcon,
  Trash2Icon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import {
  MessageText,
  ParsedFields,
  ProcessingStatusBadge,
  RawPayload,
} from "@/components/message-source";
import { PaymentMessages } from "@/components/outbound-messages";
import { PaymentMedia } from "@/components/payment-media";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { ReviewHistory } from "@/components/review/review-history";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  deletePaymentMutationOptions,
  paymentDetailQueryOptions,
  type PaymentDetail,
} from "@/data-access-layer/payments/payments-query-options";
import { queryKeys } from "@/data-access-layer/query-keys";
import { reviewPaymentMutationOptions } from "@/data-access-layer/review/review-query-options";
import {
  formatAmount,
  formatPaymentMethod,
  paymentViewForStatus,
} from "@/modules/payments/payment-views";
import type { Payment } from "@/types/database";

const amendableLabels: Record<string, string> = {
  amount: "Amount",
  transaction_reference: "M-Pesa code",
  payment_date: "Payment date",
  rent_period: "Rent month",
};

const extractedKeys: Record<string, string> = {
  amount: "amount",
  transaction_reference: "transactionCode",
  payment_date: "paymentDate",
};

/** Everything about one payment: details, the WhatsApp message it came from, and its review trail. */
export function PaymentDetailDialog({
  paymentId,
  onOpenChange,
  onEdit,
  canDelete,
}: {
  paymentId: string | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (payment: Payment) => void;
  canDelete: boolean;
}) {
  const queryClient = useQueryClient();
  const detailQuery = useQuery(paymentDetailQueryOptions(paymentId));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const payment = detailQuery.data ?? null;

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.payments }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
    ]);
  }

  const review = useMutation({ ...reviewPaymentMutationOptions, onSuccess: refresh });
  const remove = useMutation({
    ...deletePaymentMutationOptions,
    onSuccess: async () => {
      setConfirmDelete(false);
      onOpenChange(false);
      await refresh();
    },
  });
  const error = review.error ?? remove.error;
  const view = payment ? paymentViewForStatus(payment.status) : null;

  function decide(decision: "accept" | "reject" | "dispute") {
    if (!payment) return;
    review.mutate({ paymentId: payment.id, decision, expectedStatus: payment.status });
  }

  return (
    <Dialog
      open={paymentId !== null}
      onOpenChange={(open) => {
        if (!open) {
          review.reset();
          remove.reset();
        }
        onOpenChange(open);
      }}
    >
      <DialogContent className="gap-0 p-0 sm:max-w-3xl">
        <DialogHeader className="border-b p-4">
          {payment ? (
            <>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {payment.tenant_name}
                <PaymentStatusBadge status={payment.status} />
              </DialogTitle>
              <DialogDescription className="tabular-nums">
                {formatAmount(payment.amount, payment.currency)} ·{" "}
                {formatPaymentMethod(payment.payment_method)}
                {payment.transaction_reference ? ` · ${payment.transaction_reference}` : ""}
              </DialogDescription>
            </>
          ) : (
            <>
              <DialogTitle>Payment</DialogTitle>
              <DialogDescription>Loading…</DialogDescription>
            </>
          )}
        </DialogHeader>

        <div className="max-h-[65vh] min-h-72 overflow-y-auto p-4">
          {detailQuery.isPending ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : null}
          {detailQuery.error ? (
            <p className="text-sm text-destructive">{detailQuery.error.message}</p>
          ) : null}
          {payment ? (
            <Tabs defaultValue="details">
              <TabsList variant="line" className="mb-4">
                <TabsTrigger value="details">Details</TabsTrigger>
                <TabsTrigger value="message">WhatsApp message</TabsTrigger>
                <TabsTrigger value="history">Review history</TabsTrigger>
                <TabsTrigger value="sent">Sent to tenant</TabsTrigger>
              </TabsList>
              <TabsContent value="details" className="flex flex-col gap-4">
                <DetailsGrid payment={payment} />
                <CapturedVsNow payment={payment} />
              </TabsContent>
              <TabsContent value="message" className="flex flex-col gap-4">
                <SourceMessage payment={payment} />
              </TabsContent>
              <TabsContent value="history">
                <ReviewHistory paymentId={payment.id} />
              </TabsContent>
              <TabsContent value="sent">
                <PaymentMessages paymentId={payment.id} />
              </TabsContent>
            </Tabs>
          ) : null}
          {error ? (
            <Alert variant="destructive" className="mt-4">
              <CircleAlertIcon />
              <AlertDescription>{error.message}</AlertDescription>
            </Alert>
          ) : null}
        </div>

        {payment ? (
          <DialogFooter className="m-0 flex-row flex-wrap items-center rounded-b-xl border-t p-4 sm:justify-between">
            <div className="flex gap-2">
              {canDelete ? (
                <Button
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2Icon data-icon="inline-start" />
                  Delete
                </Button>
              ) : null}
              <Button variant="outline" onClick={() => onEdit(payment)}>
                <PencilIcon data-icon="inline-start" />
                Edit
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {view !== "rejected" ? (
                <Button
                  variant="outline"
                  disabled={review.isPending}
                  onClick={() => decide("reject")}
                >
                  <XCircleIcon data-icon="inline-start" />
                  Reject
                </Button>
              ) : null}
              {view !== "disputed" ? (
                <Button
                  variant="outline"
                  disabled={review.isPending}
                  onClick={() => decide("dispute")}
                >
                  <CircleAlertIcon data-icon="inline-start" />
                  Dispute
                </Button>
              ) : null}
              {view !== "verified" ? (
                <Button disabled={review.isPending} onClick={() => decide("accept")}>
                  <BadgeCheckIcon data-icon="inline-start" />
                  Mark verified
                </Button>
              ) : null}
            </div>
          </DialogFooter>
        ) : null}
      </DialogContent>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this payment?</AlertDialogTitle>
            <AlertDialogDescription>
              The record is removed from every list. The WhatsApp message stays in the capture log,
              where Retry can recreate it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => {
                if (payment) remove.mutate(payment.id);
              }}
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}

function DetailsGrid({ payment }: { payment: PaymentDetail }) {
  const location = [payment.property_name, payment.unit].filter(Boolean).join(" · ");
  const rows: Array<[string, React.ReactNode]> = [
    [
      "Tenant",
      <span key="tenant" className="flex flex-wrap items-center gap-2">
        {payment.tenant?.full_name ?? payment.tenant_name}
        {payment.tenant && !payment.tenant.full_name ? (
          <Badge variant="warning-light">Not identified</Badge>
        ) : null}
      </span>,
    ],
    [
      "Phone",
      payment.tenant_phone ? (
        <Link
          key="phone"
          href={`/payments?tenant=${encodeURIComponent(payment.tenant_phone)}`}
          className="tabular-nums underline-offset-4 hover:underline"
        >
          {payment.tenant_phone}
        </Link>
      ) : (
        "—"
      ),
    ],
    ["Property", location || "—"],
    ["Amount", formatAmount(payment.amount, payment.currency)],
    ["Method", formatPaymentMethod(payment.payment_method)],
    ["Reference", payment.transaction_reference ?? "—"],
    ["Paid on", format(new Date(payment.payment_date), "d MMM yyyy")],
    ["Rent month", payment.rent_period ? format(new Date(payment.rent_period), "MMMM yyyy") : "—"],
    [
      "Captured",
      `${format(new Date(payment.created_at), "d MMM yyyy, HH:mm")} · ${
        payment.inbound_message_id ? "from WhatsApp" : "entered by hand"
      }`,
    ],
  ];

  return (
    <dl className="divide-y rounded-lg border text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 px-3 py-2">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
      {payment.original_media_path ? (
        <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 px-3 py-2">
          <dt className="text-muted-foreground">Proof</dt>
          <dd>
            <PaymentMedia
              path={payment.original_media_path}
              label={payment.tenant_name}
              size="preview"
            />
          </dd>
        </div>
      ) : null}
      {payment.notes ? (
        <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 px-3 py-2">
          <dt className="text-muted-foreground">Notes</dt>
          <dd className="break-words text-muted-foreground">{payment.notes}</dd>
        </div>
      ) : null}
    </dl>
  );
}

/** What the parser read versus the payment now, so a human amendment is visible at a glance. */
function CapturedVsNow({ payment }: { payment: PaymentDetail }) {
  const extracted = payment.extracted;
  if (!extracted || typeof extracted !== "object" || Array.isArray(extracted)) return null;

  const current: Record<string, string> = {
    amount: String(Number(payment.amount)),
    transaction_reference: payment.transaction_reference ?? "",
    payment_date: payment.payment_date,
  };
  const rows = Object.entries(extractedKeys).map(([field, key]) => {
    const read = extracted[key];
    const readText = typeof read === "string" || typeof read === "number" ? String(read) : "";
    const now = current[field] ?? "";
    return { field, readText, now, changed: readText !== "" && readText !== now };
  });

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">
        Read from the message {payment.extraction_method ? `(${payment.extraction_method})` : ""}
      </h3>
      <div className="overflow-hidden rounded-lg border text-sm">
        <div className="grid grid-cols-[8rem_1fr_1fr_auto] gap-3 border-b bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          <span>Field</span>
          <span>In the message</span>
          <span>Saved now</span>
          <span className="w-16" />
        </div>
        {rows.map((row) => (
          <div
            key={row.field}
            className="grid grid-cols-[8rem_1fr_1fr_auto] items-center gap-3 border-b px-3 py-2 last:border-b-0"
          >
            <span className="text-muted-foreground">{amendableLabels[row.field]}</span>
            <span className="font-mono text-xs">{row.readText || "—"}</span>
            <span className="font-mono text-xs">{row.now || "—"}</span>
            {row.changed ? (
              <Badge variant="info-light" className="w-16">
                Amended
              </Badge>
            ) : (
              <span className="w-16" />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function SourceMessage({ payment }: { payment: PaymentDetail }) {
  const message = payment.inbound_message;
  if (!message) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MessageSquareOffIcon />
          </EmptyMedia>
          <EmptyTitle>No WhatsApp message</EmptyTitle>
          <EmptyDescription>This payment was entered by hand.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <>
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Capture result</span>
        <ProcessingStatusBadge status={message.processing_status} />
      </div>
      <MessageText message={message} />
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">What the parser reads</h3>
        <ParsedFields body={message.body} />
      </section>
      <RawPayload raw={message.raw} />
    </>
  );
}
