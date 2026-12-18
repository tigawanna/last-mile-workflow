import { format } from "date-fns";

/** Placeholders a dispute notice can use, with what each is replaced by. */
export const templateVariables = [
  { key: "tenant_name", label: "Tenant name" },
  { key: "code", label: "M-Pesa code" },
  { key: "amount", label: "Message amount" },
  { key: "statement_amount", label: "Statement amount" },
  { key: "payment_date", label: "Payment date" },
  { key: "period", label: "Statement month" },
  { key: "unit", label: "Unit" },
] as const;

export type TemplateKey = (typeof templateVariables)[number]["key"];

export type TemplatePayment = {
  tenant_name: string;
  transaction_reference: string | null;
  amount: number;
  statement_amount?: number | null;
  payment_date: string;
  unit: string | null;
};

export function templateValues(payment: TemplatePayment): Record<TemplateKey, string> {
  const paid = new Date(`${payment.payment_date}T00:00:00`);
  return {
    tenant_name: payment.tenant_name.replace(/^Sample /, ""),
    code: payment.transaction_reference ?? "(no code)",
    amount: Number(payment.amount).toLocaleString("en-KE", { maximumFractionDigits: 2 }),
    statement_amount:
      payment.statement_amount === null || payment.statement_amount === undefined
        ? "(not on the statement)"
        : Number(payment.statement_amount).toLocaleString("en-KE", { maximumFractionDigits: 2 }),
    payment_date: format(paid, "d MMM yyyy"),
    period: format(paid, "MMMM yyyy"),
    unit: payment.unit ?? "your unit",
  };
}

/** Replaces `{key}` with the payment's value. Unknown placeholders are left as typed. */
export function renderTemplate(template: string, payment: TemplatePayment): string {
  const values = templateValues(payment);
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in values ? values[key as TemplateKey] : whole,
  );
}

export function unknownPlaceholders(template: string): string[] {
  const known = new Set<string>(templateVariables.map((variable) => variable.key));
  return [...template.matchAll(/\{(\w+)\}/g)]
    .map((match) => match[1] ?? "")
    .filter((key) => !known.has(key));
}
