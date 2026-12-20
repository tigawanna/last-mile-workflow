"use client";

import { format } from "date-fns";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { parseMpesaPaybill } from "@/modules/capture/mpesa";
import { formatAmount } from "@/modules/payments/payment-views";
import type { InboundMessage } from "@/types/database";

type StatusMeta = { label: string; variant: BadgeProps["variant"] };

const processingMeta: Record<string, StatusMeta> = {
  pending: { label: "Pending", variant: "secondary" },
  processed: { label: "Captured", variant: "success-light" },
  duplicate: { label: "Duplicate", variant: "outline" },
  ignored: { label: "Not a payment", variant: "outline" },
  failed: { label: "Failed", variant: "destructive-light" },
};

export function processingStatusMeta(status: string): StatusMeta {
  return processingMeta[status] ?? { label: status, variant: "secondary" };
}

export function ProcessingStatusBadge({ status }: { status: string }) {
  const meta = processingStatusMeta(status);
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

/** Sender, time and the text exactly as it arrived. */
export function MessageText({ message }: { message: InboundMessage }) {
  const body = message.body ?? `[${message.message_type} with no text]`;
  return (
    <CodeBlock size="sm">
      <CodeBlockHeader>
        <CodeBlockTitle className="flex min-w-0 flex-wrap items-center gap-x-2">
          <span className="font-medium text-foreground">{message.from_name ?? "Unknown name"}</span>
          <span className="tabular-nums">{message.from_phone}</span>
          <span>· {format(new Date(message.received_at), "d MMM yyyy, HH:mm")}</span>
          {message.is_forwarded ? <Badge variant="outline">Forwarded</Badge> : null}
          {message.channel === "manual" ? <Badge variant="outline">Captured by hand</Badge> : null}
        </CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value={body} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent wrap>{body}</CodeBlockContent>
    </CodeBlock>
  );
}

/** What the paybill parser reads from the text right now. */
export function ParsedFields({ body }: { body: string | null }) {
  const parsed = body ? parseMpesaPaybill(body) : null;
  if (!parsed) {
    return (
      <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
        The paybill pattern cannot read this message. With model reading on in Settings, a model
        reads it instead; otherwise a person captures it.
      </p>
    );
  }
  const rows: Array<[string, string]> = [
    ["M-Pesa code", parsed.transactionCode],
    ["Amount", formatAmount(parsed.amount, "KES")],
    ["Paid to", parsed.recipient],
    ["Account", parsed.account],
    ["Date and time", `${parsed.paymentDate} ${parsed.paymentTime}`],
    ["New balance", parsed.newBalance === null ? "—" : formatAmount(parsed.newBalance, "KES")],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg border p-3 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 truncate font-mono text-xs leading-5">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** This message's entry from the webhook body Meta sent, as stored. */
export function RawPayload({ raw }: { raw: InboundMessage["raw"] }) {
  const json = JSON.stringify(raw, null, 2);
  return (
    <CodeBlock size="sm">
      <CodeBlockHeader>
        <CodeBlockTitle>Message object from the Meta webhook</CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value={json} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent className="max-h-72">{json}</CodeBlockContent>
    </CodeBlock>
  );
}
