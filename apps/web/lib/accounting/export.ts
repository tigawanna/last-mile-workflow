import "server-only";

import { ApiError } from "@/lib/api-auth";
import type { AdminClient } from "@/lib/supabase-admin";

import { accountingSecret, signBody } from "./signature";

const MAX_BATCH = 500;

/**
 * What the accounting system receives. `idempotency_key` is the payment id: if a batch
 * is retried after a timeout, the receiver can drop payments it already booked.
 */
export type AccountingPayment = {
  idempotency_key: string;
  mpesa_code: string | null;
  amount: number;
  currency: string;
  paid_on: string;
  rent_period: string | null;
  method: string;
  status: "approved" | "reconciled";
  verified_at: string | null;
  tenant: { name: string; phone: string | null; property: string | null; unit: string | null };
};

export type ExportResult = {
  exportId: string;
  status: "delivered" | "failed";
  paymentCount: number;
  responseStatus: number | null;
  responseBody: string | null;
};

/**
 * Sends verified, not-yet-exported payments as one signed batch. Payments are marked
 * exported only after the receiver answers 2xx; any other answer leaves them ready to
 * send again, and the batch row keeps what the receiver said.
 */
export async function exportToAccounting(
  admin: AdminClient,
  userId: string,
  paymentIds: string[] | null,
): Promise<ExportResult> {
  const secret = accountingSecret();
  if (!secret) throw new ApiError(400, "ACCOUNTING_WEBHOOK_SECRET is not set on the server.");

  const { data: settings, error: settingsError } = await admin
    .from("workspace_settings")
    .select("accounting_webhook_url")
    .single();
  if (settingsError) throw new Error(settingsError.message);
  const url = settings.accounting_webhook_url;
  if (!url) throw new ApiError(400, "Set the accounting webhook URL first.");

  let query = admin
    .from("payments")
    .select(
      "id, transaction_reference, amount, currency, payment_date, rent_period, payment_method, status, reviewed_at, tenant_name, tenant_phone, property_name, unit",
    )
    .in("status", ["approved", "reconciled"])
    .is("accounting_export_id", null)
    .order("payment_date")
    .limit(MAX_BATCH);
  if (paymentIds) query = query.in("id", paymentIds);
  const { data: payments, error } = await query;
  if (error) throw new Error(`Could not load payments: ${error.message}`);
  if (!payments || payments.length === 0) {
    throw new ApiError(400, "Nothing to send: no verified payments are waiting.");
  }

  const total = payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const { data: batch, error: batchError } = await admin
    .from("accounting_exports")
    .insert({
      destination_url: url,
      payment_count: payments.length,
      total_amount: total,
      sent_by: userId,
    })
    .select("id")
    .single();
  if (batchError) throw new Error(`Could not record the export: ${batchError.message}`);

  const body = JSON.stringify({
    export_id: batch.id,
    sent_at: new Date().toISOString(),
    currency: "KES",
    total_amount: total,
    payments: payments.map((payment): AccountingPayment => ({
      idempotency_key: payment.id,
      mpesa_code: payment.transaction_reference,
      amount: Number(payment.amount),
      currency: payment.currency,
      paid_on: payment.payment_date,
      rent_period: payment.rent_period,
      method: payment.payment_method,
      status: payment.status as AccountingPayment["status"],
      verified_at: payment.reviewed_at,
      tenant: {
        name: payment.tenant_name,
        phone: payment.tenant_phone,
        property: payment.property_name,
        unit: payment.unit,
      },
    })),
  });

  let responseStatus: number | null = null;
  let responseBody: string | null = null;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Signature-256": signBody(body, secret),
        "Idempotency-Key": batch.id,
      },
      body,
      signal: AbortSignal.timeout(15_000),
    });
    responseStatus = response.status;
    responseBody = (await response.text()).slice(0, 2000);
  } catch (error) {
    responseBody = error instanceof Error ? error.message : "Request failed.";
  }

  const delivered = responseStatus !== null && responseStatus >= 200 && responseStatus < 300;
  if (delivered) {
    const { error: markError } = await admin
      .from("payments")
      .update({ accounting_export_id: batch.id })
      .in(
        "id",
        payments.map((payment) => payment.id),
      );
    if (markError) throw new Error(`Delivered, but payments not marked: ${markError.message}`);
  }
  const { error: finishError } = await admin
    .from("accounting_exports")
    .update({
      status: delivered ? "delivered" : "failed",
      response_status: responseStatus,
      response_body: responseBody,
      finished_at: new Date().toISOString(),
    })
    .eq("id", batch.id);
  if (finishError) throw new Error(`Could not record the response: ${finishError.message}`);

  return {
    exportId: batch.id,
    status: delivered ? "delivered" : "failed",
    paymentCount: payments.length,
    responseStatus,
    responseBody,
  };
}
