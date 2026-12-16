import "server-only";

import ExcelJS from "exceljs";

/**
 * Bank statements arrive as Excel or CSV, and every bank puts the M-Pesa code in a
 * different column (a "Reference" column, or buried in "Narrative"). So the parser does
 * not look for columns: it reads every cell and collects anything shaped like a code.
 */

export type StatementCodes = {
  /** M-Pesa code → the statement line it was found on, cells joined, for display. */
  lines: Map<string, string>;
  rowCount: number;
};

// 10 letters and digits with at least one of each: M-Pesa's shape. Account numbers
// (digits only) and bank references (usually longer) do not match.
const codePattern = /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{10}\b/g;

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

export function codesFromRows(rows: string[][]): StatementCodes {
  const lines = new Map<string, string>();
  for (const cells of rows) {
    const line = cells
      .map((cell) => cell.trim())
      .filter(Boolean)
      .join(" · ");
    for (const cell of cells) {
      for (const match of cell.toUpperCase().matchAll(codePattern)) {
        if (!lines.has(match[0])) lines.set(match[0], line);
      }
    }
  }
  return { lines, rowCount: rows.length };
}

export async function readStatement(bytes: Buffer, fileName: string): Promise<StatementCodes> {
  const kind = statementKind(fileName);
  if (kind === "csv") return codesFromRows(parseCsv(bytes.toString("utf8")));
  if (kind === "xlsx") return codesFromRows(await readXlsx(bytes));
  throw new Error("Upload the statement as .xlsx or .csv.");
}
