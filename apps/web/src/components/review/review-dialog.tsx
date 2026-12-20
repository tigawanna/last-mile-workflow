"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  PencilLineIcon,
  RotateCcwIcon,
  SparklesIcon,
  UserRoundSearchIcon,
  XIcon,
} from "lucide-react";
import { useState, type KeyboardEvent } from "react";

import { PaymentMedia } from "@/components/payment-media";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { TenantAttachSheet } from "@/components/review/tenant-attach-sheet";
import { tenantLabel } from "@/components/tenant-search-list";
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
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { queryKeys } from "@/data-access-layer/query-keys";
import {
  reviewPaymentMutationOptions,
  type AmendableField,
  type ReviewChanges,
  type ReviewItem,
} from "@/data-access-layer/review/review-query-options";
import { formatAmount } from "@/modules/payments/payment-views";
import type { Tenant } from "@/types/database";

type Draft = Record<AmendableField, string>;
type Outcome = "accepted" | "amended" | "rejected" | "skipped";

const fieldLabels: Record<AmendableField, string> = {
  amount: "Amount (KES)",
  transaction_reference: "M-Pesa code",
  payment_date: "Payment date",
  rent_period: "Rent month",
};

function draftFrom(item: ReviewItem): Draft {
  return {
    amount: String(item.amount),
    transaction_reference: item.transaction_reference ?? "",
    payment_date: item.payment_date,
    rent_period: item.rent_period?.slice(0, 7) ?? "",
  };
}

/** Only fields whose value differs from what was captured. */
function changesBetween(item: ReviewItem, draft: Draft): ReviewChanges {
  const original = draftFrom(item);
  const changes: ReviewChanges = {};
  if (Number(draft.amount) !== Number(original.amount)) changes.amount = Number(draft.amount);
  if (draft.transaction_reference.trim().toUpperCase() !== original.transaction_reference) {
    changes.transaction_reference = draft.transaction_reference.trim().toUpperCase();
  }
  if (draft.payment_date !== original.payment_date) changes.payment_date = draft.payment_date;
  if (draft.rent_period !== original.rent_period) {
    changes.rent_period = draft.rent_period ? `${draft.rent_period}-01` : null;
  }
  return changes;
}

function isChanged(field: AmendableField, value: string, original: string): boolean {
  if (field === "amount") return Number(value) !== Number(original);
  if (field === "transaction_reference") return value.trim().toUpperCase() !== original;
  return value !== original;
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/**
 * Works through a frozen snapshot of the queue, starting at `startIndex`. Decisions are
 * saved one at a time; the snapshot keeps the order stable while the live list refetches.
 */
export function ReviewDialog({
  queue,
  startIndex,
  remainingCount,
  onClose,
  onRestart,
}: {
  queue: ReviewItem[];
  startIndex: number;
  remainingCount: number;
  onClose: () => void;
  onRestart: () => void;
}) {
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(startIndex);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [tenantOverrides, setTenantOverrides] = useState<Record<string, ReviewItem["tenant"]>>({});
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [note, setNote] = useState("");
  const [attachOpen, setAttachOpen] = useState(false);

  const review = useMutation(reviewPaymentMutationOptions);

  const baseItem = queue[index];
  const item = baseItem
    ? { ...baseItem, tenant: tenantOverrides[baseItem.id] ?? baseItem.tenant }
    : undefined;
  const draft = item ? (drafts[item.id] ?? draftFrom(item)) : null;
  const changes = item && draft ? changesBetween(item, draft) : {};
  const dirty = Object.keys(changes).length > 0;
  const tenantIdentified = Boolean(item?.tenant?.full_name);
  const draftValid =
    draft !== null &&
    Number(draft.amount) > 0 &&
    draft.transaction_reference.trim().length > 0 &&
    draft.payment_date.length > 0;
  const canAccept = tenantIdentified && draftValid && !review.isPending;
  const decided = Object.values(outcomes).filter((outcome) => outcome !== "skipped").length;

  function go(nextIndex: number) {
    review.reset();
    setNote("");
    setIndex(Math.max(0, Math.min(queue.length, nextIndex)));
  }

  function updateDraft(field: AmendableField, value: string) {
    if (!item || !draft) return;
    setDrafts((current) => ({ ...current, [item.id]: { ...draft, [field]: value } }));
  }

  function resetField(field: AmendableField) {
    if (!item || !draft) return;
    updateDraft(field, draftFrom(item)[field]);
  }

  async function decide(decision: "accept" | "reject") {
    if (!item || review.isPending) return;
    if (decision === "accept" && !canAccept) return;
    try {
      await review.mutateAsync({
        paymentId: item.id,
        decision,
        expectedStatus: item.status,
        changes: decision === "accept" ? changes : undefined,
        note,
      });
      const acceptOutcome: Outcome = dirty ? "amended" : "accepted";
      setOutcomes((current) => ({
        ...current,
        [item.id]: decision === "reject" ? "rejected" : acceptOutcome,
      }));
      void queryClient.invalidateQueries({ queryKey: queryKeys.payments });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      go(index + 1);
    } catch {
      // review.error renders in the dialog; the reviewer can skip or retry.
    }
  }

  function skip() {
    if (!item) return;
    setOutcomes((current) => ({ ...current, [item.id]: current[item.id] ?? "skipped" }));
    go(index + 1);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // Keys typed in the tenant drawer bubble here through the React tree; ignore them.
    if (attachOpen || !item) return;
    const typing = isTyping(event.target);
    const onButton = event.target instanceof HTMLButtonElement;
    const mod = event.metaKey || event.ctrlKey;

    if (event.key === "Enter" && !event.shiftKey && !onButton) {
      event.preventDefault();
      void decide("accept");
    } else if (mod && event.key === "Backspace") {
      event.preventDefault();
      void decide("reject");
    } else if (typing) {
      return;
    } else if (event.key === "n" || event.key === "N" || event.key === "Delete") {
      event.preventDefault();
      void decide("reject");
    } else if (event.key === "ArrowRight" || event.key === "j") {
      event.preventDefault();
      skip();
    } else if (event.key === "ArrowLeft" || event.key === "k") {
      event.preventDefault();
      go(index - 1);
    } else if (event.key === "t") {
      event.preventDefault();
      setAttachOpen(true);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        className="gap-0 p-0 sm:max-w-4xl"
        onKeyDown={handleKeyDown}
        aria-describedby={undefined}
      >
        {item && draft ? (
          <>
            <DialogHeader className="gap-2 border-b p-4 pr-12">
              <div className="flex items-center gap-2">
                <DialogTitle>
                  Payment {index + 1} of {queue.length}
                </DialogTitle>
                <PaymentStatusBadge status={item.status} />
              </div>
              <Progress value={((index + 1) / queue.length) * 100} aria-label="Queue progress" />
            </DialogHeader>

            <div className="grid max-h-[70svh] gap-0 overflow-y-auto md:grid-cols-2">
              <section className="flex flex-col gap-3 border-b p-4 md:border-r md:border-b-0">
                <h3 className="text-sm font-medium">What the tenant sent</h3>
                <SenderLine item={item} />
                <SourceMessage item={item} />
              </section>

              <section className="flex flex-col gap-4 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-medium">What we captured</h3>
                  <ModelReadBadge payment={item} />
                </div>
                <TenantRow item={item} onIdentify={() => setAttachOpen(true)} />
                <div className="grid gap-3 sm:grid-cols-2">
                  {(Object.keys(fieldLabels) as AmendableField[]).map((field) => (
                    <AmendableInput
                      key={`${item.id}-${field}`}
                      field={field}
                      value={draft[field]}
                      original={draftFrom(item)[field]}
                      onChange={(value) => updateDraft(field, value)}
                      onReset={() => resetField(field)}
                    />
                  ))}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="review-note">Note (optional)</Label>
                  <Input
                    id="review-note"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="Why you rejected or changed it"
                  />
                </div>
                {review.error ? (
                  <Alert variant="destructive">
                    <CircleAlertIcon />
                    <AlertDescription>{review.error.message}</AlertDescription>
                  </Alert>
                ) : null}
              </section>
            </div>

            <DialogFooter className="m-0 flex-col items-stretch gap-3 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <ShortcutHints />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => go(index - 1)}
                  disabled={index === 0}
                  aria-label="Previous"
                >
                  <ChevronLeftIcon />
                </Button>
                <Button variant="ghost" onClick={skip}>
                  Skip
                  <ChevronRightIcon data-icon="inline-end" />
                </Button>
                <Button
                  variant="outline"
                  className="text-destructive"
                  onClick={() => void decide("reject")}
                  disabled={review.isPending}
                >
                  <XIcon data-icon="inline-start" />
                  Reject
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void decide("accept")}
                  disabled={dirty || !canAccept}
                >
                  <CheckIcon data-icon="inline-start" />
                  Accept
                </Button>
                <Button onClick={() => void decide("accept")} disabled={!dirty || !canAccept}>
                  <PencilLineIcon data-icon="inline-start" />
                  Amend &amp; accept
                </Button>
              </div>
            </DialogFooter>

            <TenantAttachSheet
              item={item}
              open={attachOpen}
              onOpenChange={setAttachOpen}
              onAttached={(tenant: Tenant) =>
                setTenantOverrides((current) => ({ ...current, [item.id]: tenant }))
              }
            />
          </>
        ) : (
          <QueueDone
            decided={decided}
            outcomes={outcomes}
            remainingCount={remainingCount}
            onRestart={onRestart}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The tenant's message: the screenshot if there is one, the text if there is any. */
function SourceMessage({ item }: { item: ReviewItem }) {
  const message = item.inbound_message;
  const media = item.original_media_path ? (
    <PaymentMedia path={item.original_media_path} label={item.tenant_name} size="preview" />
  ) : null;
  if (message?.body) {
    return (
      <>
        {media}
        <pre className="rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
          {message.body}
        </pre>
      </>
    );
  }
  if (media) return media;
  return (
    <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
      {message
        ? `A ${message.message_type} with no text.`
        : "Recorded by hand. There is no source message."}
    </p>
  );
}

/** Fields a model read deserve a closer look than the regex's, so say which model. */
function ModelReadBadge({ payment }: { payment: ReviewItem }) {
  if (payment.extraction_method !== "model") return null;
  const extracted = payment.extracted;
  const model =
    extracted && typeof extracted === "object" && !Array.isArray(extracted)
      ? extracted.model
      : null;
  return (
    <Badge variant="warning-light" title="Check every field against the message">
      <SparklesIcon aria-hidden />
      Read by model{typeof model === "string" ? ` · ${model}` : ""}
    </Badge>
  );
}

function SenderLine({ item }: { item: ReviewItem }) {
  const message = item.inbound_message;
  if (!message) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span className="font-medium">{message.from_name ?? "No WhatsApp name"}</span>
      <span className="text-muted-foreground tabular-nums">{message.from_phone}</span>
      <span className="text-muted-foreground" title={message.received_at}>
        · {formatDistanceToNowStrict(new Date(message.received_at), { addSuffix: true })}
      </span>
      {message.is_forwarded ? <Badge variant="secondary">Forwarded</Badge> : null}
      {message.channel === "manual" ? <Badge variant="outline">Captured by hand</Badge> : null}
    </div>
  );
}

function TenantRow({ item, onIdentify }: { item: ReviewItem; onIdentify: () => void }) {
  const tenant = item.tenant;
  const identified = Boolean(tenant?.full_name);

  return (
    <div
      className={
        identified
          ? "flex items-center gap-3 rounded-lg border p-3"
          : "flex items-center gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3"
      }
    >
      <div className="min-w-0 flex-1 text-sm">
        {identified && tenant ? (
          <>
            <div className="truncate font-medium">{tenantLabel(tenant)}</div>
            <div className="truncate text-xs text-muted-foreground">
              {[tenant.property_name, tenant.unit].filter(Boolean).join(" · ") || tenant.phone_e164}
            </div>
          </>
        ) : (
          <>
            <div className="font-medium">Unknown sender</div>
            <div className="text-xs text-muted-foreground">
              Identify the tenant before accepting.
            </div>
          </>
        )}
      </div>
      <Button size="sm" variant={identified ? "ghost" : "default"} onClick={onIdentify}>
        <UserRoundSearchIcon data-icon="inline-start" />
        {identified ? "Change" : "Identify"}
        <Kbd className="ml-1 hidden sm:inline-flex">T</Kbd>
      </Button>
    </div>
  );
}

function AmendableInput({
  field,
  value,
  original,
  onChange,
  onReset,
}: {
  field: AmendableField;
  value: string;
  original: string;
  onChange: (value: string) => void;
  onReset: () => void;
}) {
  const changed = isChanged(field, value, original);
  const id = `review-${field}`;
  const inputType = {
    amount: "number",
    transaction_reference: "text",
    payment_date: "date",
    rent_period: "month",
  }[field];

  let shownOriginal = original || "empty";
  if (field === "amount") shownOriginal = formatAmount(Number(original), "KES");

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{fieldLabels[field]}</Label>
      <Input
        id={id}
        type={inputType}
        inputMode={field === "amount" ? "decimal" : undefined}
        step={field === "amount" ? "0.01" : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={field !== "rent_period" && value.trim() === "" ? true : undefined}
        className={changed ? "border-info ring-1 ring-info/30" : undefined}
      />
      {changed ? (
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          Captured: <span className="font-mono text-foreground">{shownOriginal}</span>
          <Button variant="link" size="xs" className="h-auto p-0" onClick={onReset}>
            <RotateCcwIcon data-icon="inline-start" />
            Undo
          </Button>
        </p>
      ) : null}
    </div>
  );
}

function ShortcutHints() {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <li className="flex items-center gap-1">
        <Kbd>Enter</Kbd> accept
      </li>
      <li className="flex items-center gap-1">
        <Kbd>N</Kbd> reject
      </li>
      <li className="flex items-center gap-1">
        <Kbd>→</Kbd> skip
      </li>
      <li className="flex items-center gap-1">
        <Kbd>←</Kbd> back
      </li>
      <li className="flex items-center gap-1">
        <Kbd>Esc</Kbd> close
      </li>
    </ul>
  );
}

function QueueDone({
  decided,
  outcomes,
  remainingCount,
  onRestart,
  onClose,
}: {
  decided: number;
  outcomes: Record<string, Outcome>;
  remainingCount: number;
  onRestart: () => void;
  onClose: () => void;
}) {
  const counts = Object.values(outcomes).reduce<Record<Outcome, number>>(
    (totals, outcome) => ({ ...totals, [outcome]: totals[outcome] + 1 }),
    { accepted: 0, amended: 0, rejected: 0, skipped: 0 },
  );

  return (
    <Empty className="p-10">
      <EmptyHeader>
        <EmptyTitle>Reached the end of the list</EmptyTitle>
        <EmptyDescription>
          {decided === 0
            ? "No decisions made this round."
            : `${counts.accepted} accepted, ${counts.amended} amended, ${counts.rejected} rejected, ${counts.skipped} skipped.`}{" "}
          {remainingCount > 0
            ? `${remainingCount} payment${remainingCount === 1 ? " is" : "s are"} still waiting, including any above where you started.`
            : "Nothing is waiting for review."}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center">
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
        {remainingCount > 0 ? <Button onClick={onRestart}>Review from the top</Button> : null}
      </EmptyContent>
      <DialogDescription className="sr-only">Review session summary</DialogDescription>
    </Empty>
  );
}
