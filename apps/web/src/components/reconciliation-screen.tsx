"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CircleAlertIcon, DownloadIcon, FileSpreadsheetIcon, LandmarkIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { PageHeader } from "@/components/page-header";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { useCurrentProfile } from "@/hooks/use-current-profile";
import { queryKeys } from "@/data-access-layer/query-keys";
import {
  applyStatementMutationOptions,
  downloadSampleStatement,
  previewStatementMutationOptions,
  reconciliationRunsQueryOptions,
  type PlanOutcome,
  type PreviewPayment,
  type ReconciliationPreview,
} from "@/data-access-layer/reconciliation/reconciliation-query-options";
import { devToolsEnabled } from "@/modules/dev/dev-tools";
import { formatAmount } from "@/modules/payments/payment-views";

const groupCopy: Record<PlanOutcome, { title: string; description: string; tone: string }> = {
  reconcile: {
    title: "Verified and on the statement",
    description: "Move to reconciled.",
    tone: "border-success/40",
  },
  reconcile_unverified: {
    title: "Not reviewed yet, but on the statement",
    description: "The bank received these, so they move to reconciled without a review.",
    tone: "border-info/40",
  },
  clear_dispute: {
    title: "Disputed before, now on the statement",
    description:
      "The bank has the payment after all, so the dispute is cleared and it moves to reconciled.",
    tone: "border-success/40",
  },
  dispute: {
    title: "Verified, but not on the statement",
    description: "Move to disputed. Send the tenants a dispute notice from Disputes.",
    tone: "border-destructive/40",
  },
  amount_mismatch: {
    title: "On the statement, but the amount differs",
    description:
      "The bank received a different amount from the one in the tenant's message. Move to insufficient, then send the tenants the amount notice from Disputes.",
    tone: "border-warning/50",
  },
  identify_first: {
    title: "On the statement, sender not identified",
    description: "Left alone. Identify the sender in Review, then import again.",
    tone: "border-warning/40",
  },
};

const groupOrder: PlanOutcome[] = [
  "dispute",
  "amount_mismatch",
  "clear_dispute",
  "reconcile_unverified",
  "identify_first",
  "reconcile",
];

function currentMonth(): string {
  return format(new Date(), "yyyy-MM");
}

function monthLabel(period: string): string {
  return format(new Date(`${period.slice(0, 7)}-01T00:00:00`), "MMMM yyyy");
}

export function ReconciliationScreen() {
  const { isAdmin, isLoading } = useCurrentProfile();
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState(currentMonth);
  const [file, setFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [preview, setPreview] = useState<ReconciliationPreview | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const runsQuery = useQuery({ ...reconciliationRunsQueryOptions, enabled: isAdmin });
  const previewMutation = useMutation({
    ...previewStatementMutationOptions,
    onSuccess: (result) => setPreview(result),
  });
  const applyMutation = useMutation({
    ...applyStatementMutationOptions,
    onSuccess: ({ run }) => {
      toast.add({
        title: `Statement for ${monthLabel(period)} applied`,
        description: `${run.matched_count} reconciled, ${run.disputed_count} disputed, ${run.insufficient_count} with a different amount.`,
        type: "info",
      });
      setPreview(null);
      setFile(null);
      setFileInputKey((key) => key + 1);
      setConfirming(false);
      void queryClient.invalidateQueries({ queryKey: queryKeys.reconciliationRuns });
      void queryClient.invalidateQueries({ queryKey: queryKeys.payments });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
    onError: () => setConfirming(false),
  });

  async function downloadSample(kind: "xlsx" | "csv") {
    setDownloading(true);
    try {
      await downloadSampleStatement(period, kind);
    } catch (error) {
      toast.add({
        title: "Sample statement failed",
        description: error instanceof Error ? error.message : "Download failed.",
        type: "error",
      });
    } finally {
      setDownloading(false);
    }
  }

  if (!isLoading && !isAdmin) {
    return (
      <Empty className="min-h-80 border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <LandmarkIcon />
          </EmptyMedia>
          <EmptyTitle>Admins only</EmptyTitle>
          <EmptyDescription>An admin imports the bank statement at month end.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const willReconcile = preview
    ? preview.groups.reconcile.length +
      preview.groups.reconcile_unverified.length +
      preview.groups.clear_dispute.length
    : 0;
  const willDispute = preview?.groups.dispute.length ?? 0;
  const willFlagAmount = preview?.groups.amount_mismatch.length ?? 0;

  return (
    <div className="flex w-full flex-col gap-6">
      <PageHeader
        title="Reconciliation"
        description="Check every M-Pesa code against the bank's statement for the month. Codes the bank never received become disputes."
      />

      <Card>
        <CardHeader>
          <CardTitle>Import a statement</CardTitle>
          <CardDescription>
            Excel (.xlsx) or CSV, as the bank sends it. Every cell is searched for M-Pesa codes, so
            the column layout does not matter.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (file) previewMutation.mutate({ file, period });
            }}
          >
            <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
              <Field>
                <FieldLabel htmlFor="statement-period">Month</FieldLabel>
                <Input
                  id="statement-period"
                  type="month"
                  value={period}
                  max={currentMonth()}
                  onChange={(event) => {
                    setPeriod(event.target.value);
                    setPreview(null);
                  }}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="statement-file">Statement file</FieldLabel>
                <Input
                  key={fileInputKey}
                  id="statement-file"
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={(event) => {
                    setFile(event.target.files?.[0] ?? null);
                    setPreview(null);
                  }}
                  required
                />
              </Field>
            </div>
            {previewMutation.error ? (
              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertDescription>{previewMutation.error.message}</AlertDescription>
              </Alert>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={!file || previewMutation.isPending}>
                <FileSpreadsheetIcon />
                {previewMutation.isPending ? "Reading statement…" : "Preview changes"}
              </Button>
              {devToolsEnabled ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={downloading}
                    onClick={() => void downloadSample("xlsx")}
                  >
                    <DownloadIcon />
                    Sample statement (.xlsx)
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={downloading}
                    onClick={() => void downloadSample("csv")}
                  >
                    .csv
                  </Button>
                  <FieldDescription className="basis-full">
                    Demo tools: a synthetic statement for {monthLabel(period)} built from the
                    payments in the database, with three approved codes left off, two that arrived
                    short and three codes nobody forwarded.
                  </FieldDescription>
                </>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {preview ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm">
              <p className="font-medium">
                {preview.fileName}: {preview.codeCount} M-Pesa codes on {preview.rowCount} lines,{" "}
                {monthLabel(preview.period)}
              </p>
              <p className="text-muted-foreground">
                {willReconcile} will be reconciled, {willDispute} disputed and {willFlagAmount}{" "}
                flagged for a different amount. {preview.groups.identify_first.length} need the
                sender identified first; {preview.unclaimed.length} statement codes match no
                forwarded message.
              </p>
            </div>
            <Button
              disabled={
                willReconcile + willDispute + willFlagAmount === 0 || applyMutation.isPending
              }
              onClick={() => setConfirming(true)}
            >
              Apply statement
            </Button>
          </div>
          {applyMutation.error ? (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{applyMutation.error.message}</AlertDescription>
            </Alert>
          ) : null}
          {groupOrder.map((outcome) =>
            preview.groups[outcome].length > 0 ? (
              <PlanGroup key={outcome} outcome={outcome} payments={preview.groups[outcome]} />
            ) : null,
          )}
          {preview.unclaimed.length > 0 ? <UnclaimedLines lines={preview.unclaimed} /> : null}
        </section>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Past imports</CardTitle>
          <CardDescription>The latest twelve. Each keeps the file it was run from.</CardDescription>
        </CardHeader>
        <CardContent>
          <RunsTable query={runsQuery} />
        </CardContent>
      </Card>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Apply the {preview ? monthLabel(preview.period) : ""} statement?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {willReconcile} payments move to reconciled, {willDispute} to disputed and{" "}
              {willFlagAmount} to insufficient. Each change is written to the payment&apos;s review
              history under your name. Disputes are not moved back automatically by later imports.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={applyMutation.isPending}
              onClick={() => {
                if (preview) {
                  applyMutation.mutate({
                    period: preview.period,
                    filePath: preview.filePath,
                    fileName: preview.fileName,
                  });
                }
              }}
            >
              {applyMutation.isPending ? "Applying…" : "Apply"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function PlanGroup({ outcome, payments }: { outcome: PlanOutcome; payments: PreviewPayment[] }) {
  const copy = groupCopy[outcome];
  const total = payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  return (
    <Card className={copy.tone}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {copy.title}
          <Badge variant="secondary">{payments.length}</Badge>
        </CardTitle>
        <CardDescription>
          {copy.description} Total {formatAmount(total, "KES")}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tenant</TableHead>
              <TableHead>M-Pesa code</TableHead>
              <TableHead>Paid on</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status now</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.map((payment) => (
              <TableRow key={payment.id}>
                <TableCell>
                  <span className="font-medium">{payment.tenant_name}</span>
                  {payment.unit ? (
                    <span className="text-muted-foreground"> · {payment.unit}</span>
                  ) : null}
                </TableCell>
                <TableCell className="font-mono text-xs">{payment.transaction_reference}</TableCell>
                <TableCell>{payment.payment_date}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatAmount(Number(payment.amount), payment.currency)}
                  {outcome === "amount_mismatch" && payment.statement_amount !== null ? (
                    <span className="block text-xs text-warning">
                      {formatAmount(payment.statement_amount, payment.currency)} on the statement
                    </span>
                  ) : null}
                </TableCell>
                <TableCell>
                  <PaymentStatusBadge status={payment.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function UnclaimedLines({ lines }: { lines: Array<{ code: string; line: string }> }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          On the statement, not claimed
          <Badge variant="secondary">{lines.length}</Badge>
        </CardTitle>
        <CardDescription>
          The bank received these, but nobody forwarded the message. Nothing is changed; follow up
          from the line details, or capture the message when the tenant sends it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Statement line</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line) => (
              <TableRow key={line.code}>
                <TableCell className="font-mono text-xs">{line.code}</TableCell>
                <TableCell className="max-w-xl truncate text-xs text-muted-foreground">
                  {line.line}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function RunsTable({ query }: { query: ReturnType<typeof useQuery<RunsData>> }) {
  if (query.isPending) return <Skeleton className="h-24 w-full" />;
  if (query.error) {
    return (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertDescription>Imports could not be loaded: {query.error.message}</AlertDescription>
      </Alert>
    );
  }
  if (query.data.length === 0) {
    return <p className="text-sm text-muted-foreground">No statement has been imported yet.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Month</TableHead>
          <TableHead>File</TableHead>
          <TableHead className="text-right">Reconciled</TableHead>
          <TableHead className="text-right">Disputed</TableHead>
          <TableHead className="text-right">Amount differs</TableHead>
          <TableHead className="text-right">Not claimed</TableHead>
          <TableHead>Imported</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {query.data.map((run) => (
          <TableRow key={run.id}>
            <TableCell className="font-medium">{monthLabel(run.period)}</TableCell>
            <TableCell className="max-w-48 truncate text-muted-foreground">
              {run.file_name ?? run.file_path}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {run.matched_count}
              <MatchedBreakdown
                unreviewed={run.confirmed_unverified_count}
                cleared={run.cleared_dispute_count}
              />
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {run.disputed_count > 0 ? (
                <Link className="underline underline-offset-4" href="/disputes">
                  {run.disputed_count}
                </Link>
              ) : (
                0
              )}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {run.insufficient_count > 0 ? (
                <Link className="underline underline-offset-4 text-warning" href="/disputes">
                  {run.insufficient_count}
                </Link>
              ) : (
                0
              )}
            </TableCell>
            <TableCell className="text-right tabular-nums">{run.unclaimed_count}</TableCell>
            <TableCell className="text-muted-foreground">
              {format(new Date(run.run_at), "d MMM yyyy, HH:mm")}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

type RunsData = Awaited<
  ReturnType<NonNullable<(typeof reconciliationRunsQueryOptions)["queryFn"]>>
>;

function MatchedBreakdown({ unreviewed, cleared }: { unreviewed: number; cleared: number }) {
  const parts: string[] = [];
  if (unreviewed > 0) parts.push(`${unreviewed} unreviewed`);
  if (cleared > 0) parts.push(`${cleared} cleared disputes`);
  if (parts.length === 0) return null;
  return <span className="text-muted-foreground"> ({parts.join(", ")})</span>;
}
