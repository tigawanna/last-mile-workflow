"use client";

import { CircleAlertIcon, ReceiptTextIcon, RotateCwIcon } from "lucide-react";

import {
  MessageText,
  ParsedFields,
  ProcessingStatusBadge,
  RawPayload,
} from "@/components/message-source";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { InboundMessage } from "@/lib/supabase";

const retryable = new Set(["failed", "pending", "ignored"]);

/** One stored WhatsApp message: the text, what the parser reads, the raw payload, the outcome. */
export function InboundDetailDialog({
  message,
  onOpenChange,
  onOpenPayment,
  onRetry,
  retrying,
  retryError,
}: {
  message: InboundMessage | null;
  onOpenChange: (open: boolean) => void;
  onOpenPayment: (paymentId: string) => void;
  onRetry: (messageId: string) => void;
  retrying: boolean;
  retryError: Error | null;
}) {
  return (
    <Dialog open={message !== null} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-2xl">
        {message ? (
          <>
            <DialogHeader className="border-b p-4">
              <DialogTitle className="flex flex-wrap items-center gap-2">
                Message from {message.from_name ?? message.from_phone}
                <ProcessingStatusBadge status={message.processing_status} />
              </DialogTitle>
              <DialogDescription>
                {message.processing_error ??
                  (message.payment_id ? "Became a payment." : "Stored; did not become a payment.")}
                {message.attempts > 1 ? ` Processed ${message.attempts} times.` : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto p-4">
              <MessageText message={message} />
              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-medium">What the parser reads</h3>
                <ParsedFields body={message.body} />
              </section>
              <RawPayload raw={message.raw} />
              {retryError ? (
                <Alert variant="destructive">
                  <CircleAlertIcon />
                  <AlertDescription>{retryError.message}</AlertDescription>
                </Alert>
              ) : null}
            </div>
            <DialogFooter className="m-0 rounded-b-xl border-t p-4">
              {retryable.has(message.processing_status) ? (
                <Button variant="outline" disabled={retrying} onClick={() => onRetry(message.id)}>
                  <RotateCwIcon data-icon="inline-start" />
                  {retrying ? "Retrying…" : "Retry"}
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
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
