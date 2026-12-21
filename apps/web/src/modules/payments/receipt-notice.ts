import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";
import { receiptNoticeTemplate } from "@/lib/whatsapp/templates";
import { sendWhatsAppText, type SendResult } from "@/lib/whatsapp/send";
import {
  paymentForReceiptNotice,
  tenantPaymentsForBalance,
} from "@/data-access-layer/payments/payments-server-queries";
import { getWorkspaceSettings } from "@/data-access-layer/settings/settings-server-queries";
import { summarizeTenant } from "@/modules/tenants/tenant-balance";

export type ReceiptNoticeResult = {
  /** `off`: the setting is off. `skipped`: this payment does not get one; `error` says why. */
  status: SendResult["status"] | "off" | "skipped";
  error: string | null;
};

function skipped(reason: string): ReceiptNoticeResult {
  return { status: "skipped", error: reason };
}

/**
 * Tell the tenant their accepted payment was received and what they owe now, when the
 * "payment received" message is switched on. Runs after `review_payment` accepted or
 * amended the payment, so the balance already counts it. One message per payment: a
 * second call finds the first in messages_outbound and does nothing. Goes to the
 * tenant's own number, never to an alternate (a relative who paid for them).
 */
export async function sendReceiptNotice(
  admin: AdminClient,
  paymentId: string,
  sentBy: string,
): Promise<ReceiptNoticeResult> {
  const settings = await getWorkspaceSettings(admin);
  if (!settings.receipt_reply_enabled) return { status: "off", error: null };

  const payment = await paymentForReceiptNotice(admin, paymentId);
  if (!payment) return skipped("Payment not found.");
  if (payment.status !== "approved") return skipped("Only accepted payments are confirmed.");
  if (!payment.tenant_id || !payment.tenant) {
    return skipped("The sender is not matched to a tenant yet.");
  }
  const to = payment.tenant.phone_e164;
  if (!to) return skipped("The tenant has no phone number.");

  const { count, error: countError } = await admin
    .from("messages_outbound")
    .select("id", { count: "exact", head: true })
    .eq("payment_id", payment.id)
    .eq("kind", "receipt_notice");
  if (countError) throw new Error(`Could not check earlier messages: ${countError.message}`);
  if ((count ?? 0) > 0) return skipped("The tenant was already told about this payment.");

  const summary = summarizeTenant(
    payment.tenant,
    await tenantPaymentsForBalance(admin, payment.tenant_id),
  );
  const balance = summary.overall?.outstanding ?? summary.thisMonth.outstanding;

  const template = settings.receipt_reply_template;
  const body = receiptNoticeTemplate.render(template, {
    ...payment,
    tenant_name: payment.tenant.full_name || payment.tenant_name,
    balance,
  });
  const sent = await sendWhatsAppText(to, body);

  const { error: logError } = await admin.from("messages_outbound").insert({
    tenant_id: payment.tenant_id,
    payment_id: payment.id,
    kind: "receipt_notice",
    to_phone: to,
    template,
    body,
    status: sent.status,
    provider_message_id: sent.providerMessageId,
    error: sent.error,
    sent_by: sentBy,
  });
  if (logError) throw new Error(`Could not log the message: ${logError.message}`);

  return { status: sent.status, error: sent.error };
}
