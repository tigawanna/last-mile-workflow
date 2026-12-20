import { z } from "zod";

/**
 * What the model is asked to return. Every field is nullable so the model can say "not
 * in the message" instead of guessing; validation below decides what is usable.
 */
export const modelExtractionSchema = z.object({
  is_mpesa_confirmation: z
    .boolean()
    .describe(
      "True only if the message is an M-Pesa transaction confirmation (the SMS Safaricom sends after a payment), or a screenshot of one.",
    ),
  format: z
    .enum(["paybill", "buy_goods", "send_money", "bank_app", "other"])
    .nullable()
    .describe(
      "paybill: 'sent to <business> for account <n>'. buy_goods: 'paid to <till name>'. send_money: 'sent to <person> <phone>'. bank_app: a bank app's confirmation. other: anything else.",
    ),
  transaction_code: z
    .string()
    .nullable()
    .describe("The 10-character M-Pesa transaction code at the start, e.g. TST1234567."),
  amount_ksh: z
    .number()
    .nullable()
    .describe("Amount paid in Kenyan shillings, as a number without commas or currency."),
  payment_date: z
    .string()
    .nullable()
    .describe(
      "Payment date as YYYY-MM-DD. M-Pesa writes dates day first (D/M/YY), so 8/12/26 is 2026-12-08.",
    ),
  payment_time: z.string().nullable().describe("Payment time as 24-hour HH:MM."),
  recipient: z.string().nullable().describe("Who was paid: the business, till or person named."),
  account: z.string().nullable().describe("The paybill account number, when the message has one."),
});

export type ModelExtraction = z.infer<typeof modelExtractionSchema>;

export type ModelPaymentFields = {
  format: NonNullable<ModelExtraction["format"]>;
  transactionCode: string;
  amount: number;
  paymentDate: string;
  paymentTime: string | null;
  recipient: string | null;
  account: string | null;
};

export type ModelFieldsResult =
  | { outcome: "ok"; fields: ModelPaymentFields }
  | { outcome: "not_payment"; reason: string }
  | { outcome: "invalid"; reason: string };

const codePattern = /^(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{10}$/;

function validDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  if (year === undefined || month === undefined || day === undefined) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function clean(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Turns the model's answer into payment fields, or says why it cannot. The model's
 * answer is never trusted on its own: the code, amount and date must look like M-Pesa's.
 * A payment dated more than two days ahead is refused because M-Pesa never sends one.
 */
export function validateModelExtraction(
  output: ModelExtraction,
  receivedAt: Date,
): ModelFieldsResult {
  if (!output.is_mpesa_confirmation) {
    return { outcome: "not_payment", reason: "The model read this as not an M-Pesa confirmation." };
  }

  const code = clean(output.transaction_code)?.toUpperCase() ?? null;
  if (!code || !codePattern.test(code)) {
    return { outcome: "invalid", reason: "The model could not read a valid M-Pesa code." };
  }
  const amount = output.amount_ksh;
  if (amount === null || !Number.isFinite(amount) || amount <= 0) {
    return { outcome: "invalid", reason: "The model could not read the amount." };
  }
  const paymentDate = clean(output.payment_date);
  if (!paymentDate || !validDate(paymentDate)) {
    return { outcome: "invalid", reason: "The model could not read the payment date." };
  }
  const latest = new Date(receivedAt.getTime() + 2 * 24 * 60 * 60 * 1000);
  if (new Date(`${paymentDate}T00:00:00Z`) > latest) {
    return { outcome: "invalid", reason: `The model read a date in the future (${paymentDate}).` };
  }
  const paymentTime = clean(output.payment_time);

  return {
    outcome: "ok",
    fields: {
      format: output.format ?? "other",
      transactionCode: code,
      amount: Math.round(amount * 100) / 100,
      paymentDate,
      paymentTime: paymentTime && /^\d{2}:\d{2}$/.test(paymentTime) ? paymentTime : null,
      recipient: clean(output.recipient),
      account: clean(output.account),
    },
  };
}
