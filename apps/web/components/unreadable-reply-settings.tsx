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
import { renderUnreadableReply } from "@/lib/unreadable-reply";
import {
  updateUnreadableReplySettingsMutationOptions,
  workspaceSettingsQueryOptions,
} from "@/src/data-access-layer/settings/settings-query-options";
import { queryKeys } from "@/src/data-access-layer/query-keys";

const allowedPlaceholders = new Set(["tenant_name"]);

function unknownPlaceholders(template: string): string[] {
  return [...template.matchAll(/\{(\w+)\}/g)]
    .map((match) => match[1] ?? "")
    .filter((key) => !allowedPlaceholders.has(key));
}

/**
 * Admin switch for the automatic reply when a text message is malformed. One reply per
 * failure run; the template asks for the original M-Pesa SMS with the code and amount.
 * Screenshots and documents we cannot read go to staff and are never answered.
 */
export function UnreadableReplySettings({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery(workspaceSettingsQueryOptions);
  const settings = settingsQuery.data;
  const [draft, setDraft] = useState<string | null>(null);
  const template = draft ?? settings?.unreadable_reply_template ?? "";
  const unknown = unknownPlaceholders(template);
  const dirty = settings ? template !== settings.unreadable_reply_template : false;

  const update = useMutation({
    ...updateUnreadableReplySettingsMutationOptions,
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
          Reply settings could not be loaded: {settingsQuery.error?.message ?? "no settings row"}
        </AlertDescription>
      </Alert>
    );
  } else {
    body = (
      <div className="flex flex-col gap-5">
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="unreadable-reply-enabled">
              Reply when a text message cannot be read
            </FieldLabel>
            <FieldDescription>
              Sends one message when a text looks like an M-Pesa payment but our parser or model
              cannot read it. The template asks for the original, unmodified M-Pesa SMS showing the
              M-Pesa code and amount. A second unreadable text in the same run is flagged for staff
              instead of replying again. Screenshots and documents we cannot read are always flagged
              for staff, never answered.
            </FieldDescription>
          </FieldContent>
          <Switch
            id="unreadable-reply-enabled"
            checked={settings.unreadable_reply_enabled}
            disabled={update.isPending}
            onCheckedChange={(checked: boolean) =>
              update.mutate({ id: settings.id, userId, enabled: checked })
            }
          />
        </Field>

        <p className="text-xs text-muted-foreground">
          One WhatsApp message per unreadable text, billed by Meta at your current WhatsApp rate.
          With no access token configured, sends are simulated and cost nothing.
        </p>

        <Field>
          <FieldLabel htmlFor="unreadable-reply-template">Reply template</FieldLabel>
          <Textarea
            id="unreadable-reply-template"
            rows={8}
            value={template}
            onChange={(event) => setDraft(event.target.value)}
          />
          <FieldDescription>
            Use {`{tenant_name}`} for the sender&apos;s name. Keep the example in the message so the
            sender knows the code and amount must be visible.
          </FieldDescription>
          {unknown.length > 0 ? (
            <FieldDescription className="text-destructive">
              Unknown placeholder {`{${unknown[0]}}`}. Only {`{tenant_name}`} is available.
            </FieldDescription>
          ) : null}
        </Field>

        <div className="flex flex-col gap-1.5">
          <p className="text-xs text-muted-foreground">As a tenant will read it</p>
          <p className="rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap">
            {renderUnreadableReply(template, "Sample Amina Njoroge")}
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
        <CardTitle>Unreadable messages</CardTitle>
        <CardDescription>
          Ask the sender to resend a clear, unmodified M-Pesa message, and flag repeat failures for
          a person to check.
        </CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
