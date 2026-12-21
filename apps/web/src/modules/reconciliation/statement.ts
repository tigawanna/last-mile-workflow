import "server-only";

import ExcelJS from "exceljs";

import { ApiError } from "@/lib/elysia/errors";

/**
 * Bank statements arrive as Excel or CSV, and every bank puts the M-Pesa code in a
 * different column (a "Reference" column, or buried in "Narrative"). So the parser does
 * not look for columns: it reads every cell and collects anything shaped like a code.
 */

export type StatementCodeEntry = {
  /** The statement line it was found on, cells joined, for display. */
  line: string;
  /** Credit/amount on that line when the statement makes it readable, otherwise null. */
  amount: number | null;
};

export type StatementCodes = {
  /** M-Pesa code → the line and amount it was found with. */
  codes: Map<string, StatementCodeEntry>;
  rowCount: number;
};

// 10 letters and digits with at least one of each: M-Pesa's shape. Account numbers
// (digits only) and bank references (usually longer) do not match.
const codePattern = /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{10}\b/g;
const codeShape = /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{10}\b/;

export function statementKind(fileName: string): "csv" | "xlsx" | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv")) return "csv";
  if (lower.endsWith(".xlsx")) return "xlsx";
  return null;
}

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}

async function readXlsx(bytes: Buffer): Promise<string[][]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
  const rows: string[][] = [];
  workbook.eachSheet((sheet) => {
    sheet.eachRow((row) => {
      const cells: string[] = [];
      row.eachCell((cell) => cells.push(cell.text ?? ""));
      if (cells.some((cell) => cell.trim() !== "")) rows.push(cells);
    });
  });
  return rows;
}

function parseStatementAmount(cell: string): number | null {
  const trimmed = cell.trim();
  if (!trimmed) return null;
  // Dates and reference numbers are not money, even when they look numeric.
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(trimmed)) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return null;
  const normalized = trimmed
    .replace(/^(?:kes|ksh)\s*/i, "")
    .replace(/[,\s]/g, "")
    .replace(/cr$/i, "");
  const match = /^(\d+(?:\.\d{1,2})?)$/.exec(normalized);
  if (!match?.[1]) return null;
  const amount = Number(match[1]);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

type AmountLayout = {
  amountColumn: number | null;
  skipColumns: Set<number>;
};

/**
 * Most statements have a header row naming the credit/amount column. Find it once so a
 * running "Balance" column on the same line is never mistaken for the payment amount.
 */
function detectAmountLayout(rows: string[][]): AmountLayout {
  const skipColumns = new Set<number>();
  for (const cells of rows.slice(0, 10)) {
    const lower = cells.map((cell) => cell.trim().toLowerCase());
    const looksLikeHeader = lower.some((cell) =>
      /^(credit|paid in|money in|deposit|inflow|amount|debit|withdrawal|balance|date|txn|value|narrative|ref|description)/.test(
        cell,
      ),
    );
    if (!looksLikeHeader) continue;
    let amountColumn: number | null = null;
    lower.forEach((cell, index) => {
      if (
        amountColumn === null &&
        (/^(credit|paid in|money in|deposit|inflow)/.test(cell) || /^amount\b/.test(cell))
      ) {
        amountColumn = index;
      }
      if (/^(debit|withdrawal|balance)/.test(cell)) skipColumns.add(index);
    });
    return { amountColumn, skipColumns };
  }
  return { amountColumn: null, skipColumns };
}

function amountFromRow(cells: string[], layout: AmountLayout): number | null {
  if (layout.amountColumn !== null) {
    return parseStatementAmount(cells[layout.amountColumn] ?? "");
  }
  const candidates: Array<{ index: number; amount: number }> = [];
  cells.forEach((cell, index) => {
    if (layout.skipColumns.has(index)) return;
    if (codeShape.test(cell.toUpperCase())) return;
    const amount = parseStatementAmount(cell);
    if (amount !== null) candidates.push({ index, amount });
  });
  // Without headers, avoid the last column: bank statements usually put the running
  // balance there, which is larger than the payment.
  const nonLast = candidates.filter((candidate) => candidate.index < cells.length - 1);
  return (nonLast[0] ?? candidates[0])?.amount ?? null;
}

export function codesFromRows(rows: string[][]): StatementCodes {
  const layout = detectAmountLayout(rows);
  const codes = new Map<string, StatementCodeEntry>();
  for (const cells of rows) {
    const line = cells
      .map((cell) => cell.trim())
      .filter(Boolean)
      .join(" · ");
    const amount = amountFromRow(cells, layout);
    for (const cell of cells) {
      for (const match of cell.toUpperCase().matchAll(codePattern)) {
        if (!codes.has(match[0])) codes.set(match[0], { line, amount });
      }
    }
  }
  return { codes, rowCount: rows.length };
}

export async function readStatement(bytes: Buffer, fileName: string): Promise<StatementCodes> {
  const kind = statementKind(fileName);
  if (kind === "csv") return codesFromRows(parseCsv(bytes.toString("utf8")));
  if (kind === "xlsx") return codesFromRows(await readXlsx(bytes));
  throw new ApiError(400, "Upload the statement as .xlsx or .csv.");
}
