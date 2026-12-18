/**
 * Parser for M-Pesa Paybill confirmation SMS text that tenants forward on WhatsApp.
 *
 *   TST1234567 Confirmed. Ksh500.00 sent to FAKE BANK for account 1234567890 on 8/12/26
 *   at 10:03 AM New M-PESA balance is Ksh119.50. Transaction cost, Ksh5.00. ...
 *
 * Regex only finds candidates. Every result still goes to a human reviewer.
 */

/**
 * Longest message text we try to read. One M-Pesa confirmation is about 250 characters,
 * so this leaves room for several pasted together. Anything longer is a chat log or a
 * paste of something else: a person reads it, and the model is never sent it.
 */
export const MAX_MESSAGE_CHARS = 2000;

export type MpesaPaybillConfirmation = {
  transactionCode: string;
  amount: number;
  recipient: string;
  account: string;
  /** Date as written in the message (D/M/YY), converted to YYYY-MM-DD. */
  paymentDate: string;
  /** 24-hour HH:MM, Kenya time as written in the message. */
  paymentTime: string;
  newBalance: number | null;
  transactionCost: number | null;
};

const paybillPattern =
  /\b([A-Z0-9]{10})\s+Confirmed\.?\s*Ksh\s?([\d,]+(?:\.\d{1,2})?)\s+sent\s+to\s+(.+?)\s+for\s+account\s+(.+?)\s+on\s+(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s+at\s+(\d{1,2}):(\d{2})\s*([AP]M)/i;
const balancePattern = /New\s+M-?PESA\s+balance\s+is\s+Ksh\s?([\d,]+(?:\.\d{1,2})?)/i;
const costPattern = /Transaction\s+cost,?\s+Ksh\s?([\d,]+(?:\.\d{1,2})?)/i;

function parseKsh(value: string | undefined): number | null {
  if (!value) return null;
  const amount = Number(value.replaceAll(",", ""));
  return Number.isFinite(amount) ? amount : null;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function parseMpesaPaybill(text: string): MpesaPaybillConfirmation | null {
  const normalized = text.replace(/\s+/g, " ").trim();
  const match = paybillPattern.exec(normalized);
  if (!match) return null;

  const [, code, amountText, recipient, account, dayText, monthText, yearText, hourText, minute] =
    match;
  const meridiem = match[10]?.toUpperCase();
  const amount = parseKsh(amountText);
  if (!code || !recipient || !account || !minute || amount === null || amount <= 0) return null;

  const day = Number(dayText);
  const month = Number(monthText);
  const year = Number(yearText) < 100 ? 2000 + Number(yearText) : Number(yearText);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  let hour = Number(hourText) % 12;
  if (meridiem === "PM") hour += 12;
  if (hour > 23 || Number(minute) > 59) return null;

  return {
    transactionCode: code.toUpperCase(),
    amount,
    recipient: recipient.trim(),
    account: account.trim(),
    paymentDate: `${year}-${pad(month)}-${pad(day)}`,
    paymentTime: `${pad(hour)}:${minute}`,
    newBalance: parseKsh(balancePattern.exec(normalized)?.[1]),
    transactionCost: parseKsh(costPattern.exec(normalized)?.[1]),
  };
}

// Where a confirmation starts: an optional code-like word, then "Confirmed". A damaged
// code (too short) still starts a confirmation, so it is counted even when not parsed.
const confirmationStart = /(?:\b[A-Z0-9]+\s+)?\bConfirmed\b/gi;

/**
 * Tenants sometimes paste several M-Pesa confirmations into one WhatsApp message. Each
 * is cut at its own "<code> Confirmed" and parsed on its own, so its balance and cost
 * come from its own text. `confirmations` counts every start found, including ones that
 * did not parse; `unreadable` is how many of those were left behind. A code repeated in
 * the same message is kept once.
 */
export function parseMpesaPaybills(text: string): {
  confirmations: number;
  unreadable: number;
  payments: MpesaPaybillConfirmation[];
} {
  const normalized = text.replace(/\s+/g, " ").trim();
  const starts = [...normalized.matchAll(confirmationStart)].map((match) => match.index);
  if (starts.length <= 1) {
    const single = parseMpesaPaybill(normalized);
    return {
      confirmations: starts.length,
      unreadable: single ? 0 : starts.length,
      payments: single ? [single] : [],
    };
  }

  const payments: MpesaPaybillConfirmation[] = [];
  const seen = new Set<string>();
  let unreadable = 0;
  starts.forEach((start, index) => {
    const parsed = parseMpesaPaybill(normalized.slice(start, starts[index + 1]));
    if (!parsed) unreadable += 1;
    else if (!seen.has(parsed.transactionCode)) {
      seen.add(parsed.transactionCode);
      payments.push(parsed);
    }
  });
  return { confirmations: starts.length, unreadable, payments };
}

/**
 * True when the text looks like an M-Pesa message even if the paybill pattern does not
 * match: those become "failed" captures for a human, not silently ignored chatter.
 */
export function looksLikeMpesa(text: string): boolean {
  return /m-?pesa/i.test(text) || (/\bconfirmed\b/i.test(text) && /\bksh\s?[\d,]/i.test(text));
}

export type GuessedPaymentFields = {
  transactionCode: string | null;
  amount: number | null;
  paymentDate: string | null;
};

/**
 * Best-effort guesses for prefilling the manual entry form when the paybill pattern fails
 * (Buy Goods, Send Money, a garbled forward). Each field is independent and may be null;
 * a person checks every value before saving.
 */
export function guessPaymentFields(text: string | null | undefined): GuessedPaymentFields {
  const normalized = (text ?? "").replace(/\s+/g, " ").trim();
  const code = /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{10}\b/.exec(normalized)?.[0] ?? null;
  const amount = parseKsh(/Ksh\s?([\d,]+(?:\.\d{1,2})?)/i.exec(normalized)?.[1]);
  const dateMatch = /\bon (\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/i.exec(normalized);
  let paymentDate: string | null = null;
  if (dateMatch) {
    const [, day, month, yearText] = dateMatch;
    const year = Number(yearText) < 100 ? 2000 + Number(yearText) : Number(yearText);
    const date = new Date(Date.UTC(year, Number(month) - 1, Number(day)));
    if (date.getUTCDate() === Number(day) && date.getUTCMonth() === Number(month) - 1) {
      paymentDate = `${year}-${pad(Number(month))}-${pad(Number(day))}`;
    }
  }
  return { transactionCode: code, amount: amount && amount > 0 ? amount : null, paymentDate };
}
