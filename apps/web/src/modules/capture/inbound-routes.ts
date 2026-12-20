import { Elysia, status, t } from "elysia";

import { ApiError } from "@/lib/elysia/errors";
import { staffGuard } from "@/modules/auth/api-auth";
import {
  capturePaymentManually,
  findOrCreateTenant,
  processInboundMessage,
} from "@/modules/capture/process";
import { sendUnreadableNotice } from "@/modules/capture/unreadable-reply";
import { nullable } from "@/lib/elysia/schemas";
import { paymentMethodValues } from "@/modules/payments/payment-form";
import { normalizePhone } from "@/utils/phone";
import { getInboundMessage } from "@/data-access-layer/inbound/inbound-server-queries";
import { getTenant } from "@/data-access-layer/tenants/tenants-server-queries";

const inboundParams = t.Object({ id: t.String() });

const manualCaptureBody = t.Object(
  {
    from_phone: t.String({ error: "Enter the sender's phone number." }),
    from_name: t.Optional(nullable(t.String())),
    body: t.String({ error: "Paste the message text." }),
    received_at: t.Optional(nullable(t.String())),
  },
  { error: "Check the captured message." },
);

const manualPaymentBody = t.Object(
  {
    amount: t.Number({ exclusiveMinimum: 0, error: "Enter the amount paid." }),
    transaction_reference: nullable(t.String(), { error: "Check the payment details." }),
    payment_date: t.String({ error: "Enter the payment date." }),
    payment_method: t.UnionEnum(paymentMethodValues, {
      error: "Check the payment details.",
    }),
  },
  { error: "Check the payment details." },
);

function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Manual capture: staff paste a message that never reached the webhook. It goes through
 * the same processor as a webhook delivery.
 */
export const inboundRoutes = new Elysia({ prefix: "/inbound" })
  .use(staffGuard)
  .post(
    "",
    async ({ body, user, adminClient }) => {
      const fromPhone = normalizePhone(body.from_phone);
      if (!fromPhone) throw new ApiError(400, "Enter the sender's phone number.");
      if (body.body.trim().length === 0) {
        throw new ApiError(400, "Paste the message text.");
      }
      const receivedAt =
        typeof body.received_at === "string" && !Number.isNaN(Date.parse(body.received_at))
          ? new Date(body.received_at).toISOString()
          : new Date().toISOString();
      const fromName =
        typeof body.from_name === "string" && body.from_name.trim() ? body.from_name.trim() : null;

      const { data: message, error } = await adminClient
        .from("inbound_messages")
        .insert({
          channel: "manual",
          from_phone: fromPhone,
          from_name: fromName,
          message_type: "text",
          body: body.body.trim(),
          received_at: receivedAt,
          captured_by: user.id,
          raw: { captured_manually: true },
        })
        .select("id")
        .single();
      if (error) throw new ApiError(500, error.message);

      const result = await processInboundMessage(adminClient, message.id);
      return status(201, result);
    },
    { body: manualCaptureBody },
  )
  .post(
    "/:id/notify",
    async ({ params, user, adminClient }) => {
      const message = await getInboundMessage(adminClient, params.id);
      if (!message) throw new ApiError(404, "Message not found.");
      if (message.processing_status !== "failed" || message.payment_id) {
        throw new ApiError(409, "Only an unreadable message without a payment can be answered.");
      }

      let tenant = message.tenant_id ? await getTenant(adminClient, message.tenant_id) : null;
      if (!tenant) {
        const found = await findOrCreateTenant(adminClient, message.from_phone, message.from_name);
        tenant = await getTenant(adminClient, found.id);
      }

      return sendUnreadableNotice(adminClient, message, tenant, user.id);
    },
    { params: inboundParams },
  )
  .post(
    "/:id/payment",
    async ({ params, body, user, adminClient }) => {
      const transactionReference = body.transaction_reference?.trim() ?? null;
      if (transactionReference && transactionReference.length > 300) {
        throw new ApiError(400, "Check the payment details.");
      }
      if (!isIsoDate(body.payment_date)) {
        throw new ApiError(400, "Enter the payment date.");
      }
      const result = await capturePaymentManually(
        adminClient,
        params.id,
        {
          amount: body.amount,
          transactionReference,
          paymentDate: body.payment_date,
          paymentMethod: body.payment_method,
        },
        user.id,
      );
      return status(201, result);
    },
    { params: inboundParams, body: manualPaymentBody },
  )
  .post(
    "/:id/retry",
    async ({ params, adminClient }) => {
      return processInboundMessage(adminClient, params.id);
    },
    { params: inboundParams },
  );
