import { z } from "zod";

import { ApiError, apiErrorResponse, callerClient, requireStaff } from "@/lib/api-auth";
import { renderTemplate, unknownPlaceholders } from "@/lib/dispute-template";
import { sendWhatsAppText } from "@/lib/whatsapp/send";

const bodySchema = z.object({
  paymentIds: z.array(z.uuid()).min(1).max(100),
  template: z.string().trim().min(10).max(1000),
  saveTemplate: z.boolean().default(false),
});

/**
 * Send the dispute notice to the tenants of the chosen disputed payments. Each send is
 * logged in messages_outbound, and the payment records when its tenant was told.
 * Messages go to the tenant's own number, never to an alternate (a relative who paid).
 */
export async function POST(request: Request) {
  try {
    const { user, adminClient, role } = await requireStaff(request);
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) throw new ApiError(400, "Choose payments and write the message.");
    const { paymentIds, template, saveTemplate } = parsed.data;

    const unknown = unknownPlaceholders(template);
    if (unknown.length > 0) {
      throw new ApiError(400, `Unknown placeholder: {${unknown[0]}}.`);
    }

    if (saveTemplate) {
      if (role !== "admin") throw new ApiError(403, "Only admins change the saved template.");
      const { error } = await callerClient(request)
        .from("workspace_settings")
        .update({ dispute_template: template, updated_by: user.id })
        .eq("singleton", true);
      if (error) throw new ApiError(400, `Template not saved: ${error.message}`);
    }

    const { data: payments, error } = await adminClient
      .from("payments")
      .select(
        "id, status, tenant_id, tenant_name, tenant_phone, unit, amount, transaction_reference, payment_date, tenant:tenants(phone_e164)",
      )
      .in("id", paymentIds);
    if (error) throw new Error(`Could not load payments: ${error.message}`);

    const results: Array<{ paymentId: string; status: string; error: string | null }> = [];
    for (const payment of payments ?? []) {
      if (payment.status !== "disputed") {
        results.push({ paymentId: payment.id, status: "skipped", error: "No longer disputed." });
        continue;
      }
      const to = payment.tenant?.phone_e164 ?? payment.tenant_phone;
      if (!to) {
        results.push({ paymentId: payment.id, status: "skipped", error: "No phone number." });
        continue;
      }
      const body = renderTemplate(template, payment);
      const sent = await sendWhatsAppText(to, body);
      const { error: logError } = await adminClient.from("messages_outbound").insert({
        tenant_id: payment.tenant_id,
        payment_id: payment.id,
        kind: "dispute_notice",
        to_phone: to,
        template,
        body,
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

    return Response.json({ results });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
