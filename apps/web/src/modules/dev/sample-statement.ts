import "server-only";

import ExcelJS from "exceljs";

import type { AdminClient } from "@/lib/supabase/admin";

/**
 * A synthetic bank statement for one month, so reconciliation can be shown end to end.
 * Built from the payments in the database, with deliberate gaps:
 * - three approved payments are left off (they will be disputed),
 * - two payments from known tenants arrive short, with less than the tenant's message
 *   says (they will be marked insufficient),
 * - unreviewed payments are included (the statement confirms them),
 * - three lines have codes nobody forwarded ("on the statement, not claimed").
 * The M-Pesa code sits inside the narrative text, as many banks print it.
 */

const headers = ["Txn Date", "Value Date", "Narrative", "Bank Ref", "Debit", "Credit", "Balance"];
const MISSING_APPROVED = 3;
const SHORT_PAYMENTS = 2;
/** A short payment lists this share of what the message claimed, rounded to KES 100. */
const SHORT_SHARE = 0.6;
const UNCLAIMED = 3;

function randomCode(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const alphabet = `${letters}0123456789`;
  let code = "";
  for (let index = 0; index < 10; index += 1) {
    const pool = index < 2 ? letters : alphabet;
    code += pool[Math.floor(Math.random() * pool.length)];
  }
  return /\d/.test(code) ? code : `${code.slice(0, 9)}7`;
}

function bankRef(): string {
  return `FT${Math.floor(Math.random() * 1e11)
    .toString()
    .padStart(11, "0")}`;
}

function maskedPhone(phone: string | null): string {
  if (!phone) return "2547XXXXXXXX";
  const digits = phone.replace(/\D/g, "");
  return `${digits.slice(0, 6)}XXX${digits.slice(-3)}`;
}

export type SampleStatement = {
  rows: string[][];
  omitted: string[];
  short: string[];
  unclaimed: string[];
};

export async function buildSampleStatement(
  admin: AdminClient,
  period: string,
): Promise<SampleStatement> {
  const start = `${period}-01`;
  const [year, month] = period.split("-").map(Number);
  const end = new Date(Date.UTC(year ?? 2026, month ?? 1, 1)).toISOString().slice(0, 10);

  const { data, error } = await admin
    .from("payments")
    .select(
      "transaction_reference, amount, payment_date, tenant_id, tenant_name, tenant_phone, status",
    )
    .in("payment_method", ["m_pesa_paybill", "m_pesa_confirmation"])
    // Disputed payments are listed too, as on a corrected statement, so a second import
    // shows disputes being cleared.
    .in("status", ["approved", "reconciled", "received", "needs_review", "disputed"])
    .not("transaction_reference", "is", null)
    .gte("payment_date", start)
    .lt("payment_date", end)
    .order("payment_date");
  if (error) throw new Error(error.message);
  const payments = data ?? [];

  const approved = payments.filter((payment) => payment.status === "approved");
  const shuffle = (list: typeof payments) =>
    list
      .map((payment) => ({ payment, key: Math.random() }))
      .sort((a, b) => a.key - b.key)
      .map(({ payment }) => payment.transaction_reference ?? "");
  const omitted = new Set(shuffle(approved).slice(0, MISSING_APPROVED));
  // Short payments need a known tenant: an unidentified sender's payment is left alone.
  const short = new Set(
    shuffle(
      payments.filter(
        (payment) =>
          payment.tenant_id !== null &&
          payment.status !== "disputed" &&
          !omitted.has(payment.transaction_reference ?? ""),
      ),
    ).slice(0, SHORT_PAYMENTS),
  );

  let balance = 250_000;
  const rows: string[][] = [headers];
  const line = (date: string, narrative: string, credit: number) => {
    balance += credit;
    const [y, m, d] = date.split("-");
    const shown = `${d}/${m}/${y}`;
    rows.push([shown, shown, narrative, bankRef(), "", credit.toFixed(2), balance.toFixed(2)]);
  };

  for (const payment of payments) {
    const code = payment.transaction_reference ?? "";
    if (omitted.has(code)) continue;
    const amount = Number(payment.amount);
    line(
      payment.payment_date,
      `MPESA C2B ${maskedPhone(payment.tenant_phone)} ${code} ${payment.tenant_name.replace(/^Sample /, "").toUpperCase()}`,
      short.has(code) ? Math.round((amount * SHORT_SHARE) / 100) * 100 : amount,
    );
  }

  const unclaimed: string[] = [];
  for (let index = 0; index < UNCLAIMED; index += 1) {
    const code = randomCode();
    unclaimed.push(code);
    const day = String(3 + index * 7).padStart(2, "0");
    line(`${period}-${day}`, `MPESA C2B 2547XXXXX${400 + index} ${code} SAMPLE PAYER`, 5000);
  }
  // A bank charge line: no code, shows the parser skips lines without one.
  rows.push([
    `28/${period.slice(5, 7)}/${period.slice(0, 4)}`,
    "",
    "LEDGER FEE",
    bankRef(),
    "150.00",
    "",
    (balance - 150).toFixed(2),
  ]);

  return { rows, omitted: [...omitted], short: [...short], unclaimed };
}

export function statementCsv(rows: string[][]): string {
  return rows
    .map((cells) =>
      cells
        .map((cell) => (/[",\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell))
        .join(","),
    )
    .join("\n");
}

export async function statementXlsx(rows: string[][]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Statement");
  for (const cells of rows) sheet.addRow(cells);
  sheet.columns.forEach((column, index) => {
    column.width = index === 2 ? 60 : 16;
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
