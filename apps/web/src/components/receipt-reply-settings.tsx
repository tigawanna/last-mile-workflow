"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon, MessageSquareReplyIcon } from "lucide-react";
import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { queryKeys } from "@/data-access-layer/query-keys";
import {
  updateReceiptReplySettingsMutationOptions,
  workspaceSettingsQueryOptions,
} from "@/data-access-layer/settings/settings-query-options";
import { receiptNoticeTemplate } from "@/lib/whatsapp/templates";

const placeholderList = receiptNoticeTemplate.variables.map((variable) => `{${variable.key}}`);

/** What the preview renders: a demo tenant who still owes part of this month's rent. */
const previewPayment = {
  tenant_name: "Sample Amina Njoroge",
  transaction_reference: "TSTPB00042",
  amount: 15000,
  payment_date: "2026-12-05",
  unit: "B4",
  balance: 3000,
};

/**
 * Admin switch for the "payment received" message. When on, accepting or amending a
 * payment in review sends the tenant one WhatsApp message with their new balance.
 */
export function ReceiptReplySettings({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery(workspaceSettingsQueryOptions);
  const settings = settingsQuery.data;
  const [draft, setDraft] = useState<string | null>(null);
  const template = draft ?? settings?.receipt_reply_template ?? "";
  const unknown = receiptNoticeTemplate.unknownPlaceholders(template);
  const dirty = settings ? template !== settings.receipt_reply_template : false;

  const update = useMutation({
    ...updateReceiptReplySettingsMutationOptions,
    onSuccess: () => {
      setDraft(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.workspaceSettings });
    },
    onError: (error) =>
      toast.add({ title: "Setting not saved", description: error.message, type: "error" }),
  });

  let body: React.ReactNode;
  if (settingsQuery.isPending) {
    body = <Skeleton className="h-32 w-full" />;
  } else if (settingsQuery.error || !settings) {
    body = (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertDescription>
          Message settings could not be loaded: {settingsQuery.error?.message ?? "no settings row"}
        </AlertDescription>
      </Alert>
    );
  } else {
    body = (
      <div className="flex flex-col gap-5">
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="receipt-reply-enabled">
              Confirm accepted payments to the tenant
            </FieldLabel>
            <FieldDescription>
              When a reviewer accepts or amends a payment, the tenant gets one WhatsApp message
              saying it was received and what they owe now. The balance counts accepted payments
              only; month-end reconciliation still checks each one against the bank statement.
              Payments from senders not yet matched to a tenant get no message.
            </FieldDescription>
          </FieldContent>
          <Switch
            id="receipt-reply-enabled"
            checked={settings.receipt_reply_enabled}
            disabled={update.isPending}
            onCheckedChange={(checked: boolean) =>
              update.mutate({ id: settings.id, userId, enabled: checked })
            }
          />
        </Field>

        <p className="text-xs text-muted-foreground">
          One WhatsApp message per accepted payment, billed by Meta at your current WhatsApp rate.
          With no access token configured, sends are simulated and cost nothing.
        </p>

        <Field>
          <FieldLabel htmlFor="receipt-reply-template">Message template</FieldLabel>
          <Textarea
            id="receipt-reply-template"
            rows={6}
            value={template}
            onChange={(event) => setDraft(event.target.value)}
          />
          <FieldDescription>Placeholders: {placeholderList.join(", ")}.</FieldDescription>
          {unknown.length > 0 ? (
            <FieldDescription className="text-destructive">
              Unknown placeholder {`{${unknown[0]}}`}.
            </FieldDescription>
          ) : null}
        </Field>

        <div className="flex flex-col gap-1.5">
          <p className="text-xs text-muted-foreground">As a tenant will read it</p>
          <p className="rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap">
            {receiptNoticeTemplate.render(template, previewPayment)}
          </p>
        </div>

        <div className="flex justify-end">
          <Button
            disabled={
              !dirty || unknown.length > 0 || template.trim().length === 0 || update.isPending
            }
            onClick={() => update.mutate({ id: settings.id, userId, template })}
          >
            <MessageSquareReplyIcon data-icon="inline-start" />
            {update.isPending ? "Saving…" : "Save template"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Payment received message</CardTitle>
        <CardDescription>
          Let tenants know their payment was recorded and what their balance is, as soon as a
          reviewer accepts it.
        </CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
