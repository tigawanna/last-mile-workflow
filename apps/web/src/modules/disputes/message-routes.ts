import { Elysia, t } from "elysia";

import { ApiError } from "@/lib/elysia/errors";
import { callerClient, staffGuard } from "@/modules/auth/api-auth";
import { disputeNoticeTemplate } from "@/lib/whatsapp/templates";
import { uuid } from "@/lib/elysia/schemas";
import { sendWhatsAppText } from "@/lib/whatsapp/send";
import { paymentsForDisputeNotice } from "@/data-access-layer/payments/payments-server-queries";
import { sendReceiptNotice } from "@/modules/payments/receipt-notice";

const templatesSchema = t.Object(
  {
    disputed: t.String({ error: "Choose payments and write the message." }),
    insufficient: t.String({ error: "Choose payments and write the message." }),
  },
  { error: "Choose payments and write the message." },
);

const disputeBody = t.Object(
  {
    paymentIds: t.Array(uuid(), {
      minItems: 1,
      maxItems: 100,
      error: "Choose payments and write the message.",
    }),
    templates: templatesSchema,
    saveTemplates: t.Optional(t.Boolean()),
  },
  { error: "Choose payments and write the message." },
);

/** Which notice a payment gets: the code was missing, or less money arrived than the message said. */
const noticeKind = {
  disputed: "dispute_notice",
  insufficient: "insufficient_notice",
} as const;

/**
 * Send the dispute notice to the tenants of the chosen disputed payments. Each send is
 * logged in messages_outbound, and the payment records when its tenant was told.
 * Messages go to the tenant's own number, never to an alternate (a relative who paid).
 */
export const messageRoutes = new Elysia({ prefix: "/messages" })
  .use(staffGuard)
  .post(
    "/dispute",
    async ({ request, body, user, adminClient, role }) => {
      const templates = {
        disputed: body.templates.disputed.trim(),
        insufficient: body.templates.insufficient.trim(),
      };
      if (
        templates.disputed.length < 10 ||
        templates.disputed.length > 1000 ||
        templates.insufficient.length < 10 ||
        templates.insufficient.length > 1000
      ) {
        throw new ApiError(400, "Choose payments and write the message.");
      }
      const saveTemplates = body.saveTemplates ?? false;

      const unknown = [
        ...disputeNoticeTemplate.unknownPlaceholders(templates.disputed),
        ...disputeNoticeTemplate.unknownPlaceholders(templates.insufficient),
      ];
      if (unknown.length > 0) {
        throw new ApiError(400, `Unknown placeholder: {${unknown[0]}}.`);
      }

      if (saveTemplates) {
        if (role !== "admin") throw new ApiError(403, "Only admins change the saved templates.");
        const { error } = await callerClient(request)
          .from("workspace_settings")
          .update({
            dispute_template: templates.disputed,
            insufficient_template: templates.insufficient,
            updated_by: user.id,
          })
          .eq("singleton", true);
        if (error) throw new ApiError(400, `Template not saved: ${error.message}`);
      }

      const payments = await paymentsForDisputeNotice(adminClient, body.paymentIds);

      const results: Array<{ paymentId: string; status: string; error: string | null }> = [];
      for (const payment of payments) {
        if (payment.status !== "disputed" && payment.status !== "insufficient") {
          results.push({ paymentId: payment.id, status: "skipped", error: "No longer disputed." });
          continue;
        }
        const template = templates[payment.status];
        const to = payment.tenant?.phone_e164 ?? payment.tenant_phone;
        if (!to) {
          results.push({ paymentId: payment.id, status: "skipped", error: "No phone number." });
          continue;
        }
        const bodyText = disputeNoticeTemplate.render(template, payment);
        const sent = await sendWhatsAppText(to, bodyText);
        const { error: logError } = await adminClient.from("messages_outbound").insert({
          tenant_id: payment.tenant_id,
          payment_id: payment.id,
          kind: noticeKind[payment.status],
          to_phone: to,
          template,
          body: bodyText,
          status: sent.status,
          provider_message_id: sent.providerMessageId,
          error: sent.error,
          sent_by: user.id,
        });
        if (logError) throw new Error(`Could not log the message: ${logError.message}`);
        if (sent.status !== "failed") {
          const { error: markError } = await adminClient
            .from("payments")
            .update({ dispute_notified_at: new Date().toISOString() })
            .eq("id", payment.id);
          if (markError) throw new Error(`Could not mark the payment: ${markError.message}`);
        }
        results.push({ paymentId: payment.id, status: sent.status, error: sent.error });
      }

      return { results };
    },
    { body: disputeBody },
  )
  /**
   * After a reviewer accepts or amends a payment: the "payment received" message with the
   * tenant's new balance, when switched on in Settings. Does nothing otherwise.
   */
  .post(
    "/receipt",
    ({ body, user, adminClient }) => sendReceiptNotice(adminClient, body.paymentId, user.id),
    { body: t.Object({ paymentId: uuid() }, { error: "Choose a payment." }) },
  );
