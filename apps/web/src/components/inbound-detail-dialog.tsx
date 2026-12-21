"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CircleAlertIcon,
  PencilLineIcon,
  ReceiptTextIcon,
  RotateCwIcon,
  SendIcon,
} from "lucide-react";
import { useState } from "react";

import { ManualPaymentForm } from "@/components/manual-payment-form";
import { PaymentMedia } from "@/components/payment-media";

import {
  MessageText,
  ParsedFields,
  ProcessingStatusBadge,
  RawPayload,
} from "@/components/message-source";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { toast } from "@/components/ui/toast";
import { notifyInboundMutationOptions } from "@/data-access-layer/inbound/inbound-query-options";
import { queryKeys } from "@/data-access-layer/query-keys";
import type { InboundMessage } from "@/types/database";

const retryable = new Set(["failed", "pending", "ignored"]);

function resendToastTitle(status: string) {
  if (status === "simulated") return "Resend request logged (simulated)";
  if (status === "sent") return "Resend request sent";
  return "Resend request failed";
}

/** One stored WhatsApp message: the text, what the parser reads, the raw payload, the outcome. */
export function InboundDetailDialog({
  message,
  onOpenChange,
  onOpenPayment,
  onRetry,
  retrying,
  retryError,
  startEntering = false,
}: {
  message: InboundMessage | null;
  onOpenChange: (open: boolean) => void;
  onOpenPayment: (paymentId: string) => void;
  onRetry: (messageId: string) => void;
  retrying: boolean;
  retryError: Error | null;
  /** Open straight on the manual entry form. */
  startEntering?: boolean;
}) {
  return (
    <Dialog open={message !== null} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-2xl">
        {message ? (
          // Keyed so the manual entry form closes when another message opens.
          <MessageBody
            key={message.id}
            message={message}
            onOpenPayment={onOpenPayment}
            onRetry={onRetry}
            retrying={retrying}
            retryError={retryError}
            startEntering={startEntering}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function MessageBody({
  message,
  onOpenPayment,
  onRetry,
  retrying,
  retryError,
  startEntering,
}: {
  message: InboundMessage;
  onOpenPayment: (paymentId: string) => void;
  onRetry: (messageId: string) => void;
  retrying: boolean;
  retryError: Error | null;
  startEntering: boolean;
}) {
  const queryClient = useQueryClient();
  const [entering, setEntering] = useState(startEntering);
  // Anything the system could not turn into a payment can be typed in by a person, and so
  // can the rest of a flagged message (several confirmations, one unreadable).
  const needsPerson =
    Boolean(message.escalated_at) ||
    (!message.payment_id && retryable.has(message.processing_status));
  const notify = useMutation({
    ...notifyInboundMutationOptions,
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.inbound }),
        queryClient.invalidateQueries({ queryKey: queryKeys.outboundMessages }),
      ]);
      toast.add({
        title: resendToastTitle(result.status),
        description: result.error ?? undefined,
        type: result.status === "failed" ? "error" : "info",
      });
    },
    onError: (error) =>
      toast.add({ title: "Could not send the request", description: error.message, type: "error" }),
  });

  return (
    <>
      <DialogHeader className="border-b p-4">
        <DialogTitle className="flex flex-wrap items-center gap-2">
          Message from {message.from_name ?? message.from_phone}
          <ProcessingStatusBadge status={message.processing_status} />
          {message.escalated_at ? <Badge variant="warning-light">Needs manual check</Badge> : null}
          {!message.escalated_at && message.failure_notice_sent_at ? (
            <Badge variant="outline">Resend requested</Badge>
          ) : null}
        </DialogTitle>
        <DialogDescription>
          {message.processing_error ??
            (message.payment_id ? "Became a payment." : "Stored; did not become a payment.")}
          {message.attempts > 1 ? ` Processed ${message.attempts} times.` : ""}
        </DialogDescription>
      </DialogHeader>
      <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto p-4 *:shrink-0">
        {message.escalated_at ? (
          <Alert className="*:[svg]:text-warning">
            <CircleAlertIcon />
            <AlertDescription>
              Flagged for a person: automatic capture stopped here for the reason above. Read the
              message, and enter any payment it holds that is not captured yet.
            </AlertDescription>
          </Alert>
        ) : null}
        {!message.escalated_at && message.failure_notice_sent_at ? (
          <p className="text-sm text-muted-foreground">
            We asked the sender to resend the original M-Pesa SMS unmodified, showing the M-Pesa
            code and the amount.
          </p>
        ) : null}
        {message.media_path ? (
          <PaymentMedia path={message.media_path} label={message.from_phone} size="preview" />
        ) : null}
        <MessageText message={message} />
        {/* The original message stays above the form so values can be read and copied. The
            form takes the place of the parser's (failed) reading. */}
        {entering && needsPerson ? (
          <ManualPaymentForm
            message={message}
            onSaved={(result) => {
              setEntering(false);
              // The message is captured now; show the payment it became.
              if (result.paymentId) onOpenPayment(result.paymentId);
            }}
            onCancel={() => setEntering(false)}
          />
        ) : (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">What the parser reads</h3>
            <ParsedFields body={message.body} />
          </section>
        )}
        <RawPayload raw={message.raw} />
        {retryError ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{retryError.message}</AlertDescription>
          </Alert>
        ) : null}
      </div>
      <DialogFooter className="m-0 rounded-b-xl border-t p-4">
        {message.processing_status === "failed" && !message.payment_id ? (
          <Button
            variant="outline"
            disabled={notify.isPending}
            onClick={() => notify.mutate(message.id)}
          >
            <SendIcon data-icon="inline-start" />
            {notify.isPending ? "Sending…" : "Ask sender to resend"}
          </Button>
        ) : null}
        {retryable.has(message.processing_status) ? (
          <Button variant="outline" disabled={retrying} onClick={() => onRetry(message.id)}>
            <RotateCwIcon data-icon="inline-start" />
            {retrying ? "Retrying…" : "Retry"}
          </Button>
        ) : null}
        {needsPerson && !entering ? (
          <Button onClick={() => setEntering(true)}>
            <PencilLineIcon data-icon="inline-start" />
            Enter manually
          </Button>
        ) : null}
        {message.payment_id ? (
          <Button onClick={() => onOpenPayment(message.payment_id ?? "")}>
            <ReceiptTextIcon data-icon="inline-start" />
            Open payment
          </Button>
        ) : null}
      </DialogFooter>
    </>
  );
}
