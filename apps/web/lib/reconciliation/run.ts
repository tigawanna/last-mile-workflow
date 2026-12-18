import "server-only";

import { ApiError, callerClient } from "@/lib/api-auth";
import type { Payment } from "@/lib/supabase";
import type { AdminClient } from "@/lib/supabase-admin";

import { readStatement } from "./statement";

export const STATEMENTS_BUCKET = "statements";

export type PlanOutcome =
  | "reconcile"
  | "reconcile_unverified"
  | "clear_dispute"
  | "amount_mismatch"
  | "identify_first"
  | "dispute";

export type PreviewPayment = Pick<
  Payment,
  | "id"
  | "tenant_name"
  | "tenant_phone"
  | "unit"
  | "amount"
  | "currency"
  | "transaction_reference"
  | "payment_date"
  | "status"
> & { statement_amount: number | null };

export type ReconciliationPreview = {
  period: string;
  filePath: string;
  fileName: string;
  rowCount: number;
  codeCount: number;
  groups: Record<PlanOutcome, PreviewPayment[]>;
  unclaimed: Array<{ code: string; line: string }>;
};

/** "2026-12" → "2026-12-01". Refuses anything else. */
export function periodStart(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    throw new ApiError(400, "Choose the month the statement covers.");
  }
  return `${value}-01`;
}

export async function downloadStatement(admin: AdminClient, path: string): Promise<Buffer> {
  const { data, error } = await admin.storage.from(STATEMENTS_BUCKET).download(path);
  if (error) throw new ApiError(404, `Statement file not found: ${error.message}`);
  return Buffer.from(await data.arrayBuffer());
}

const previewColumns =
  "id, tenant_name, tenant_phone, unit, amount, currency, transaction_reference, payment_date, status";

/**
 * What applying the statement would do, computed by the same database rule the apply
 * uses (`private.reconciliation_plan`), as the calling admin.
 */
export async function previewStatement(
  request: Request,
  admin: AdminClient,
  period: string,
  filePath: string,
  fileName: string,
): Promise<ReconciliationPreview> {
  const statement = await readStatement(await downloadStatement(admin, filePath), fileName);
  const codes = [...statement.codes.keys()];
  if (codes.length === 0) {
    throw new ApiError(400, "No M-Pesa codes found in this file. Is it the right statement?");
  }
  const amounts = Object.fromEntries(
    [...statement.codes.entries()]
      .filter(([, entry]) => entry.amount !== null)
      .map(([code, entry]) => [code, entry.amount]),
  );

  const caller = callerClient(request);
  const { data, error } = await caller.rpc("preview_reconciliation", {
    p_period: period,
    p_codes: codes,
    p_amounts: amounts,
  });
  if (error) throw new ApiError(400, error.message);
  const result = data as {
    plan: Array<{
      payment_id: string;
      outcome: PlanOutcome;
      statement_amount: number | null;
    }>;
    unclaimed: string[];
  };

  const ids = result.plan.map((row) => row.payment_id);
  const payments = new Map<string, Omit<PreviewPayment, "statement_amount">>();
  for (let start = 0; start < ids.length; start += 100) {
    const { data: rows, error: loadError } = await admin
      .from("payments")
      .select(previewColumns)
      .in("id", ids.slice(start, start + 100));
    if (loadError) throw new Error(`Could not load payments: ${loadError.message}`);
    for (const row of rows ?? []) payments.set(row.id, row);
  }

  const groups: ReconciliationPreview["groups"] = {
    reconcile: [],
    reconcile_unverified: [],
    clear_dispute: [],
    amount_mismatch: [],
    identify_first: [],
    dispute: [],
  };
  for (const row of result.plan) {
    const payment = payments.get(row.payment_id);
    if (payment) {
      groups[row.outcome].push({
        ...payment,
        statement_amount: row.statement_amount === null ? null : Number(row.statement_amount),
      });
    }
  }
  for (const list of Object.values(groups)) {
    list.sort((a, b) => a.payment_date.localeCompare(b.payment_date));
  }

  return {
    period,
    filePath,
    fileName,
    rowCount: statement.rowCount,
    codeCount: codes.length,
    groups,
    unclaimed: result.unclaimed.map((code) => ({
      code,
      line: statement.codes.get(code)?.line ?? "",
    })),
  };
}

export async function applyStatement(
  request: Request,
  admin: AdminClient,
  period: string,
  filePath: string,
  fileName: string,
) {
  const statement = await readStatement(await downloadStatement(admin, filePath), fileName);
  const amounts = Object.fromEntries(
    [...statement.codes.entries()]
      .filter(([, entry]) => entry.amount !== null)
      .map(([code, entry]) => [code, entry.amount]),
  );
  const { data, error } = await callerClient(request).rpc("reconcile_payments", {
    p_period: period,
    p_codes: [...statement.codes.keys()],
    p_amounts: amounts,
    p_file_path: filePath,
    p_file_name: fileName,
  });
  if (error) throw new ApiError(400, error.message);
  return data;
}
