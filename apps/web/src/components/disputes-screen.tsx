"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import { CircleAlertIcon, SendIcon } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useRef, useState } from "react";

import { ListToolbar } from "@/components/list-toolbar";
import { PageHeader } from "@/components/page-header";
import { TablePagination } from "@/components/table-pagination";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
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
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useCurrentProfile } from "@/hooks/use-current-profile";
import { useListSearch } from "@/hooks/use-list-search";
import {
  disputeCountsQueryOptions,
  disputeFilterValues,
  disputesQueryOptions,
  disputeTemplatesQueryOptions,
  sendDisputeNoticesMutationOptions,
  type DisputedPayment,
  type DisputeFilter,
  type DisputeTemplates,
} from "@/data-access-layer/disputes/disputes-query-options";
import { queryKeys } from "@/data-access-layer/query-keys";
import { disputeNoticeTemplate } from "@/lib/whatsapp/templates";
import { pageParam } from "@/lib/pagination";
import { formatAmount } from "@/modules/payments/payment-views";

const filterParam = parseAsStringLiteral(disputeFilterValues).withDefault("waiting");
type NoticeKind = keyof DisputeTemplates;

const noticeLabels: Record<NoticeKind, string> = {
  disputed: "Code not on statement",
  insufficient: "Amount short",
};

const filterLabels: Record<DisputeFilter, string> = {
  waiting: "Not told yet",
  notified: "Told",
  all: "All disputed",
};

/**
 * Payments whose M-Pesa code the bank never received. Staff pick tenants, adjust the
 * notice, check the rendered message, and send. Every send is logged.
 */
export function DisputesScreen() {
  const { isAdmin } = useCurrentProfile();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useQueryState("show", filterParam);
  const [page, setPage] = useQueryState("page", pageParam);
  const search = useListSearch();
  const [selected, setSelected] = useState<Map<string, DisputedPayment>>(new Map());
  const [drafts, setDrafts] = useState<Partial<DisputeTemplates>>({});
  const [editing, setEditing] = useState<NoticeKind>("disputed");
  const [saveTemplate, setSaveTemplate] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const listQuery = useQuery(disputesQueryOptions(filter, search.term, page));
  const countsQuery = useQuery(disputeCountsQueryOptions);
  const templateQuery = useQuery(disputeTemplatesQueryOptions);
  const templates: DisputeTemplates = {
    disputed: drafts.disputed ?? templateQuery.data?.disputed ?? "",
    insufficient: drafts.insufficient ?? templateQuery.data?.insufficient ?? "",
  };
  const template = templates[editing];
  const edited = Object.keys(drafts).length > 0;
  const unknown = [
    ...disputeNoticeTemplate.unknownPlaceholders(templates.disputed),
    ...disputeNoticeTemplate.unknownPlaceholders(templates.insufficient),
  ];
  const setDraft = (value: string) => setDrafts((current) => ({ ...current, [editing]: value }));

  const send = useMutation({
    ...sendDisputeNoticesMutationOptions,
    onSuccess: ({ results }) => {
      const delivered = results.filter(
        (result) => result.status !== "skipped" && result.status !== "failed",
      );
      const simulated = results.filter((result) => result.status === "simulated").length;
      const problems = results.filter(
        (result) => result.status === "skipped" || result.status === "failed",
      );
      let description: string | undefined;
      if (problems.length > 0) {
        description = `${problems.length} not sent: ${problems[0]?.error ?? "unknown reason"}`;
      } else if (simulated > 0) {
        description = "No WhatsApp token is configured, so nothing left this machine.";
      }
      toast.add({
        title: `${delivered.length} dispute ${delivered.length === 1 ? "notice" : "notices"} ${simulated === delivered.length ? "logged (simulated)" : "sent"}`,
        description,
        type: problems.length > 0 ? "error" : "info",
      });
      setSelected(new Map());
      setConfirming(false);
      if (saveTemplate) {
        setDrafts({});
        void queryClient.invalidateQueries({ queryKey: queryKeys.workspaceSettings });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.disputes });
    },
    onError: () => setConfirming(false),
  });

  const rows = listQuery.data?.rows ?? [];
  const allOnPageSelected = rows.length > 0 && rows.every((row) => selected.has(row.id));
  // Preview a selected payment that gets the notice being edited, so the text shown is the one sent.
  const previewPayment =
    [...selected.values(), ...rows].find((payment) => payment.status === editing) ?? null;

  function toggle(row: DisputedPayment, checked: boolean) {
    setSelected((current) => {
      const next = new Map(current);
      if (checked) next.set(row.id, row);
      else next.delete(row.id);
      return next;
    });
  }

  function insertVariable(key: string) {
    const token = `{${key}}`;
    const element = textareaRef.current;
    if (!element) {
      setDraft(`${template}${token}`);
      return;
    }
    const start = element.selectionStart ?? template.length;
    const end = element.selectionEnd ?? template.length;
    setDraft(`${template.slice(0, start)}${token}${template.slice(end)}`);
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(start + token.length, start + token.length);
    });
  }

  let table: React.ReactNode;
  if (listQuery.isPending) {
    table = <Skeleton className="h-40 w-full" />;
  } else if (listQuery.error) {
    table = (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertDescription>Disputes could not be loaded: {listQuery.error.message}</AlertDescription>
      </Alert>
    );
  } else if (rows.length === 0) {
    table = (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        {filter === "waiting"
          ? "Every disputed payment's tenant has been told. Disputes appear here after a statement import."
          : "No disputed payments match."}
      </p>
    );
  } else {
    table = (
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
            <TableHead>Told</TableHead>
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
                <span className="block text-xs text-muted-foreground">
                  {[row.unit, row.tenant_phone].filter(Boolean).join(" · ")}
                </span>
              </TableCell>
              <TableCell className="font-mono text-xs">{row.transaction_reference}</TableCell>
              <TableCell>{row.payment_date}</TableCell>
              <TableCell className="text-right tabular-nums">
                {formatAmount(Number(row.amount), row.currency)}
                {row.status === "insufficient" ? (
                  <span className="block text-xs text-destructive">
                    {row.statement_amount === null
                      ? "amount short"
                      : `${formatAmount(Number(row.statement_amount), row.currency)} arrived`}
                  </span>
                ) : null}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {row.dispute_notified_at
                  ? formatDistanceToNowStrict(new Date(row.dispute_notified_at), {
                      addSuffix: true,
                    })
                  : "Not yet"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <PageHeader
        title="Disputes"
        description="Payments whose M-Pesa code is not on the bank statement. Tell the tenant so they can check with their bank or send the right message."
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_26rem]">
        <section className="flex min-w-0 flex-col gap-3">
          <ListToolbar
            search={{
              value: search.text,
              onChange: (value) => {
                void search.setText(value);
                void setPage(1);
              },
              placeholder: "Search tenant, phone, code",
              label: "Search disputed payments",
              searching: search.searching,
            }}
            filter={{
              label: "Show",
              value: filter,
              options: disputeFilterValues.map((value) => ({
                value,
                label: filterLabels[value],
                count: countsQuery.data?.[value],
                tone: value === "waiting" ? "destructive" : undefined,
              })),
              onChange: (value) => {
                void setFilter(value);
                void setPage(1);
              },
            }}
          />
          {table}
          <TablePagination page={listQuery.data?.page ?? page} total={listQuery.data?.total ?? 0} />
        </section>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Notice to tenants</CardTitle>
            <CardDescription>
              {selected.size === 0
                ? "Select payments to message their tenants."
                : `${selected.size} selected.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ToggleGroup
              aria-label="Which notice to edit"
              variant="outline"
              spacing={0}
              value={[editing]}
              onValueChange={(next: string[]) => {
                const kind = next[0];
                if (kind === "disputed" || kind === "insufficient") setEditing(kind);
              }}
            >
              {(Object.keys(noticeLabels) as NoticeKind[]).map((kind) => (
                <ToggleGroupItem
                  key={kind}
                  value={kind}
                  className="px-3 aria-pressed:bg-primary/20 aria-pressed:text-primary"
                >
                  {noticeLabels[kind]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Field>
              <FieldLabel htmlFor="dispute-template">Message</FieldLabel>
              <FieldDescription>
                {editing === "disputed"
                  ? "Sent when the code is not on the bank statement."
                  : "Sent when the code is on the statement but less money arrived."}
              </FieldDescription>
              <Textarea
                id="dispute-template"
                ref={textareaRef}
                rows={7}
                value={template}
                disabled={templateQuery.isPending}
                onChange={(event) => setDraft(event.target.value)}
              />
              <div className="flex flex-wrap gap-1">
                {disputeNoticeTemplate.variables.map((variable) => (
                  <Button
                    key={variable.key}
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => insertVariable(variable.key)}
                    title={`Insert {${variable.key}}`}
                  >
                    {variable.label}
                  </Button>
                ))}
              </div>
              {unknown.length > 0 ? (
                <FieldDescription className="text-destructive">
                  Unknown placeholder {`{${unknown[0]}}`}. Use the buttons to insert one.
                </FieldDescription>
              ) : null}
            </Field>

            {previewPayment ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs text-muted-foreground">
                  As {previewPayment.tenant_name} will read it
                </p>
                <p className="rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap">
                  {disputeNoticeTemplate.render(template, previewPayment)}
                </p>
              </div>
            ) : null}

            {isAdmin && edited ? (
              <Label className="flex items-center gap-2 text-sm font-normal">
                <Checkbox
                  checked={saveTemplate}
                  onCheckedChange={(checked: boolean) => setSaveTemplate(checked)}
                />
                Save as the default notices
              </Label>
            ) : null}

            {send.error ? (
              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertDescription>{send.error.message}</AlertDescription>
              </Alert>
            ) : null}

            <Button
              disabled={selected.size === 0 || unknown.length > 0 || send.isPending}
              onClick={() => setConfirming(true)}
            >
              <SendIcon />
              Send to {selected.size} {selected.size === 1 ? "tenant" : "tenants"}
            </Button>
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Send notices to {selected.size} {selected.size === 1 ? "tenant" : "tenants"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Each tenant gets the notice that fits their payment (code not on the statement, or
              amount short), with their own code, amount and date, on WhatsApp to their own number.
              Every message is logged with your name.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={send.isPending}
              onClick={() =>
                send.mutate({
                  paymentIds: [...selected.keys()],
                  templates,
                  saveTemplates: isAdmin && saveTemplate && edited,
                })
              }
            >
              {send.isPending ? "Sending…" : "Send"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
