"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { BookUpIcon, CircleAlertIcon, KeyRoundIcon } from "lucide-react";
import { useQueryState } from "nuqs";
import { useState } from "react";

import { PageHeader } from "@/components/page-header";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { TablePagination } from "@/components/table-pagination";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  accountingDestinationQueryOptions,
  accountingExportsQueryOptions,
  exportPaymentsMutationOptions,
  readyToExportQueryOptions,
  saveAccountingUrlMutationOptions,
  type ReadyPayment,
} from "@/data-access-layer/accounting/accounting-query-options";
import { queryKeys } from "@/data-access-layer/query-keys";
import { devToolsEnabled } from "@/modules/dev/dev-tools";
import { pageParam } from "@/lib/pagination";
import { formatAmount } from "@/modules/payments/payment-views";

const exportStatus: Record<string, "success-light" | "destructive-light" | "secondary"> = {
  delivered: "success-light",
  failed: "destructive-light",
  pending: "secondary",
};

/**
 * The admin's last look before verified payments leave for the accounting system.
 * Nothing is marked exported until the receiver accepts the batch.
 */
export function ExportScreen() {
  const { isAdmin, isLoading, userId } = useCurrentProfile();
  const queryClient = useQueryClient();
  const [page] = useQueryState("page", pageParam);
  const [selected, setSelected] = useState<Map<string, ReadyPayment>>(new Map());
  const [confirming, setConfirming] = useState(false);
  const [urlDraft, setUrlDraft] = useState<string | null>(null);

  const readyQuery = useQuery({ ...readyToExportQueryOptions(page), enabled: isAdmin });
  const historyQuery = useQuery({ ...accountingExportsQueryOptions, enabled: isAdmin });
  const destinationQuery = useQuery({ ...accountingDestinationQueryOptions, enabled: isAdmin });

  const saveUrl = useMutation({
    ...saveAccountingUrlMutationOptions,
    onSuccess: () => {
      setUrlDraft(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.workspaceSettings });
    },
  });
  const exportPayments = useMutation({
    ...exportPaymentsMutationOptions,
    onSuccess: (result) => {
      setConfirming(false);
      setSelected(new Map());
      if (result.status === "delivered") {
        toast.add({
          title: `${result.paymentCount} payments sent to accounting`,
          description: `Receiver answered ${result.responseStatus}.`,
          type: "info",
        });
      } else {
        toast.add({
          title: "Accounting did not accept the batch",
          description: `${result.responseStatus ?? "No answer"}: ${result.responseBody ?? ""}. The payments stay ready to send.`,
          type: "error",
        });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.accountingExports });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
    onError: () => setConfirming(false),
  });

  if (!isLoading && !isAdmin) {
    return (
      <Empty className="min-h-80 border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BookUpIcon />
          </EmptyMedia>
          <EmptyTitle>Admins only</EmptyTitle>
          <EmptyDescription>An admin sends verified payments to accounting.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const destination = destinationQuery.data;
  const savedUrl = destination?.accounting_webhook_url ?? "";
  const url = urlDraft ?? savedUrl;
  const rows = readyQuery.data?.rows ?? [];
  const totalReady = readyQuery.data?.total ?? 0;
  const sendCount = selected.size > 0 ? selected.size : Math.min(totalReady, 500);
  const canSend = Boolean(savedUrl) && Boolean(destination?.secretConfigured) && sendCount > 0;
  const allOnPageSelected = rows.length > 0 && rows.every((row) => selected.has(row.id));

  function toggle(row: ReadyPayment, checked: boolean) {
    setSelected((current) => {
      const next = new Map(current);
      if (checked) next.set(row.id, row);
      else next.delete(row.id);
      return next;
    });
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <PageHeader
        title="Export to accounting"
        description="Verified payments that the accounting system has not received yet. Sent as one signed batch to the webhook it registered."
        actions={
          <Button
            disabled={!canSend || exportPayments.isPending}
            onClick={() => setConfirming(true)}
          >
            <BookUpIcon />
            {selected.size > 0 ? `Send ${selected.size} selected` : `Send all ${sendCount} ready`}
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Destination</CardTitle>
          <CardDescription>
            The accounting system gives us a URL. Each batch is signed with HMAC-SHA256 in an{" "}
            <code className="font-mono">X-Signature-256</code> header so it can check the batch came
            from here.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {destination && !destination.secretConfigured ? (
            <Alert>
              <KeyRoundIcon />
              <AlertTitle>No signing secret</AlertTitle>
              <AlertDescription>
                Set <code className="font-mono">ACCOUNTING_WEBHOOK_SECRET</code> in{" "}
                <code className="font-mono">apps/web/.env</code> and share it with the receiver.
              </AlertDescription>
            </Alert>
          ) : null}
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              if (destination && userId) {
                saveUrl.mutate({ id: destination.id, url: url.trim() || null, userId });
              }
            }}
          >
            <Field className="flex-1">
              <FieldLabel htmlFor="accounting-url">Webhook URL</FieldLabel>
              <Input
                id="accounting-url"
                type="url"
                placeholder="https://accounting.example/webhooks/rent-payments"
                value={url}
                onChange={(event) => setUrlDraft(event.target.value)}
              />
            </Field>
            <Button
              type="submit"
              variant="outline"
              disabled={urlDraft === null || urlDraft === savedUrl || saveUrl.isPending}
            >
              Save
            </Button>
            {devToolsEnabled ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setUrlDraft(`${window.location.origin}/api/dev/accounting-sink`)}
              >
                Use demo receiver
              </Button>
            ) : null}
          </form>
          {devToolsEnabled ? (
            <FieldDescription>
              Demo tools: the demo receiver checks the signature and the totals, then answers with
              what it booked. It stands in for an accounting system you do not have locally.
            </FieldDescription>
          ) : null}
          {saveUrl.error ? (
            <p className="text-sm text-destructive">{saveUrl.error.message}</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Ready to send <Badge variant="secondary">{totalReady}</Badge>
          </CardTitle>
          <CardDescription>
            Verified or reconciled, not yet exported. Leave all unticked to send everything ready
            (up to 500 per batch), or tick the ones to send now.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {readyQuery.isPending ? <Skeleton className="h-32 w-full" /> : null}
          {readyQuery.error ? (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{readyQuery.error.message}</AlertDescription>
            </Alert>
          ) : null}
          {readyQuery.data && rows.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              Nothing waiting. Payments appear here once a reviewer verifies them.
            </p>
          ) : null}
          {rows.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Select every payment on this page"
                      checked={allOnPageSelected}
                      onCheckedChange={(checked: boolean) => {
                        for (const row of rows) toggle(row, checked);
                      }}
                    />
                  </TableHead>
                  <TableHead>Tenant</TableHead>
                  <TableHead>M-Pesa code</TableHead>
                  <TableHead>Paid on</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id} data-state={selected.has(row.id) ? "selected" : undefined}>
                    <TableCell>
                      <Checkbox
                        aria-label={`Select ${row.tenant_name}`}
                        checked={selected.has(row.id)}
                        onCheckedChange={(checked: boolean) => toggle(row, checked)}
                      />
                    </TableCell>
                    <TableCell>
                      <span className="font-medium">{row.tenant_name}</span>
                      {row.unit ? (
                        <span className="text-muted-foreground"> · {row.unit}</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{row.transaction_reference}</TableCell>
                    <TableCell>{row.payment_date}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatAmount(Number(row.amount), row.currency)}
                    </TableCell>
                    <TableCell>
                      <PaymentStatusBadge status={row.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
          <TablePagination page={readyQuery.data?.page ?? page} total={totalReady} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sent batches</CardTitle>
          <CardDescription>The latest twelve, with what the receiver answered.</CardDescription>
        </CardHeader>
        <CardContent>
          {historyQuery.data && historyQuery.data.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sent</TableHead>
                  <TableHead className="text-right">Payments</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Receiver said</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historyQuery.data.map((batch) => (
                  <TableRow key={batch.id}>
                    <TableCell>{format(new Date(batch.sent_at), "d MMM yyyy, HH:mm")}</TableCell>
                    <TableCell className="text-right tabular-nums">{batch.payment_count}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatAmount(Number(batch.total_amount), "KES")}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={exportStatus[batch.status] ?? "secondary"}
                        className="capitalize"
                      >
                        {batch.status}
                        {batch.response_status ? ` · ${batch.response_status}` : ""}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-md truncate font-mono text-xs text-muted-foreground">
                      {batch.response_body}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">
              {historyQuery.isPending ? "Loading…" : "Nothing has been sent yet."}
            </p>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send {sendCount} payments to accounting?</AlertDialogTitle>
            <AlertDialogDescription>
              One signed batch goes to {savedUrl}. The payments are marked exported only if the
              receiver accepts it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={exportPayments.isPending}
              onClick={() => exportPayments.mutate(selected.size > 0 ? [...selected.keys()] : null)}
            >
              {exportPayments.isPending ? "Sending…" : "Send"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
