"use client";

import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { MessageSquareTextIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  myOutboundMessagesQueryOptions,
  outboundMessagesForPaymentQueryOptions,
} from "@/src/data-access-layer/disputes/disputes-query-options";

const statusLabel: Record<
  string,
  { label: string; variant: "secondary" | "success-light" | "destructive-light" }
> = {
  simulated: { label: "Simulated", variant: "secondary" },
  sent: { label: "Sent", variant: "success-light" },
  failed: { label: "Failed", variant: "destructive-light" },
};

/** Staff view: what was sent to the tenant about this payment. */
export function PaymentMessages({ paymentId }: { paymentId: string }) {
  const query = useQuery(outboundMessagesForPaymentQueryOptions(paymentId));
  if (query.isPending) return <Skeleton className="h-16 w-full" />;
  if (query.error) {
    return <p className="text-sm text-destructive">{query.error.message}</p>;
  }
  if (query.data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nothing has been sent to the tenant about this payment.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {query.data.map((message) => {
        const status = statusLabel[message.status] ?? statusLabel.simulated;
        return (
          <li key={message.id} className="flex flex-col gap-1.5 rounded-lg border p-3 text-sm">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{format(new Date(message.created_at), "d MMM yyyy, HH:mm")}</span>
              <span>to {message.to_phone}</span>
              {status ? <Badge variant={status.variant}>{status.label}</Badge> : null}
            </div>
            <p className="whitespace-pre-wrap">{message.body}</p>
            {message.error ? <p className="text-xs text-destructive">{message.error}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Tenant view: messages the office sent them. */
export function MyMessagesCard() {
  const query = useQuery(myOutboundMessagesQueryOptions);
  if (query.isPending || query.error || query.data.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquareTextIcon className="size-4" aria-hidden />
          Messages from the office
        </CardTitle>
        <CardDescription>Also sent to you on WhatsApp</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-3">
          {query.data.map((message) => (
            <li key={message.id} className="rounded-lg bg-muted p-3 text-sm">
              <p className="text-xs text-muted-foreground">
                {format(new Date(message.created_at), "d MMM yyyy, HH:mm")}
              </p>
              <p className="mt-1 whitespace-pre-wrap">{message.body}</p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
