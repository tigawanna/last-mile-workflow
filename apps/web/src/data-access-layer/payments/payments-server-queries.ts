import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";

/** The id of a payment already recorded with this M-Pesa code (case-insensitive), if any. */
export async function findPaymentIdByReference(
  admin: AdminClient,
  reference: string,
): Promise<string | null> {
  const { data, error } = await admin
    .from("payments")
    .select("id")
    .ilike("transaction_reference", reference)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Duplicate check failed: ${error.message}`);
  return data?.id ?? null;
}

/** What a dispute notice needs about each chosen payment, with the tenant's own number. */
export async function paymentsForDisputeNotice(admin: AdminClient, paymentIds: string[]) {
  const { data, error } = await admin
    .from("payments")
    .select(
      "id, status, tenant_id, tenant_name, tenant_phone, unit, amount, statement_amount, transaction_reference, payment_date, tenant:tenants(phone_e164)",
    )
    .in("id", paymentIds);
  if (error) throw new Error(`Could not load payments: ${error.message}`);
  return data ?? [];
}

/** Verified payments not yet sent to accounting, oldest first; `paymentIds` narrows them. */
export async function paymentsReadyForAccounting(
  admin: AdminClient,
  paymentIds: string[] | null,
  limit: number,
) {
  let query = admin
    .from("payments")
    .select(
      "id, transaction_reference, amount, currency, payment_date, rent_period, payment_method, status, reviewed_at, tenant_name, tenant_phone, property_name, unit",
    )
    .in("status", ["approved", "reconciled"])
    .is("accounting_export_id", null)
    .order("payment_date")
    .limit(limit);
  if (paymentIds) query = query.in("id", paymentIds);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load payments: ${error.message}`);
  return data ?? [];
}

/** The rows a reconciliation preview lists, loaded 100 ids at a time. */
export async function paymentsForReconciliationPreview(admin: AdminClient, paymentIds: string[]) {
  const rows = [];
  for (let start = 0; start < paymentIds.length; start += 100) {
    const { data, error } = await admin
      .from("payments")
      .select(
        "id, tenant_name, tenant_phone, unit, amount, currency, transaction_reference, payment_date, status",
      )
      .in("id", paymentIds.slice(start, start + 100));
    if (error) throw new Error(`Could not load payments: ${error.message}`);
    rows.push(...(data ?? []));
  }
  return rows;
}
