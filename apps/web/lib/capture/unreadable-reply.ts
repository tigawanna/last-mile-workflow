import "server-only";

import type { InboundMessage, Tenant } from "@/lib/supabase";
import type { AdminClient } from "@/lib/supabase-admin";
import { renderUnreadableReply } from "@/lib/unreadable-reply";
import { sendWhatsAppText, type SendResult } from "@/lib/whatsapp/send";

export type UnreadableNoticeResult = {
  status: SendResult["status"];
  body: string;
  error: string | null;
};

/**
 * Tell the sender we could not read their message and ask for the original M-Pesa SMS
 * with the code and amount. Logged in messages_outbound; marks the inbound message so
 * the same failure is not answered twice. The reply goes back to the number that sent
 * the message, even when it is an alternate phone for the tenant.
 */
export async function sendUnreadableNotice(
  admin: AdminClient,
  message: InboundMessage,
  tenant: Tenant | null,
  sentBy: string | null,
): Promise<UnreadableNoticeResult> {
  const { data: settings, error: settingsError } = await admin
    .from("workspace_settings")
    .select("unreadable_reply_template")
    .single();
  if (settingsError) {
    throw new Error(`Could not load the reply template: ${settingsError.message}`);
  }

  const template = settings.unreadable_reply_template;
  const recipientName = tenant?.full_name ?? tenant?.whatsapp_name ?? message.from_name;
  const body = renderUnreadableReply(template, recipientName);
  const sent = await sendWhatsAppText(message.from_phone, body);

  const { error: logError } = await admin.from("messages_outbound").insert({
    tenant_id: tenant?.id ?? message.tenant_id,
    payment_id: null,
    inbound_message_id: message.id,
    kind: "unreadable_notice",
    to_phone: message.from_phone,
    template,
    body,
    status: sent.status,
    provider_message_id: sent.providerMessageId,
    error: sent.error,
    sent_by: sentBy,
  });
  if (logError) throw new Error(`Could not log the reply: ${logError.message}`);

  if (sent.status !== "failed") {
    const { error: markError } = await admin
      .from("inbound_messages")
      .update({ failure_notice_sent_at: new Date().toISOString() })
      .eq("id", message.id);
    if (markError) throw new Error(`Could not mark the message: ${markError.message}`);
  }

  return { status: sent.status, body, error: sent.error };
}
