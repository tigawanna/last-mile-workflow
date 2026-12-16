export type SamplePaymentMethod =
  | "m_pesa_paybill"
  | "direct_bank_transfer"
  | "bank_in_person"
  | "bank_receipt"
  | "transfer_receipt"
  | "m_pesa_confirmation"
  | "other";

export type SamplePaymentStatus =
  | "received"
  | "needs_review"
  | "approved"
  | "rejected"
  | "reconciled"
  | "disputed"
  | "failed";

export type SamplePaymentInsert = {
  id: string;
  tenant_name: string;
  tenant_phone: string | null;
  property_name: string | null;
  unit: string | null;
  amount: number;
  currency: string;
  payment_method: SamplePaymentMethod;
  transaction_reference: string | null;
  payment_date: string;
  rent_period: string | null;
  notes: string | null;
  status: SamplePaymentStatus;
  original_media_path: string | null;
  created_by: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  tenant_id: string;
  inbound_message_id: string | null;
  extracted: Record<string, unknown> | null;
  extraction_method: "regex" | "manual";
};

export type SampleTenantInsert = {
  id: string;
  full_name: string | null;
  phone_e164: string;
  whatsapp_name: string | null;
  property_name: string | null;
  unit: string | null;
  monthly_rent: number | null;
  rent_start_date: string | null;
  source: "manual" | "whatsapp_auto";
};

export type SampleInboundMessageInsert = {
  id: string;
  channel: "whatsapp";
  provider_message_id: string;
  from_phone: string;
  from_name: string | null;
  message_type: string;
  body: string | null;
  media_id: string | null;
  is_forwarded: boolean;
  received_at: string;
  raw: Record<string, unknown>;
  processing_status: "processed" | "failed" | "ignored";
  processing_error: string | null;
  attempts: number;
  tenant_id: string | null;
  created_at: string;
};

type SamplePaymentTemplate = {
  tenantName: string;
  propertyName: string;
  unit: string;
  amount: number;
  paymentMethod: SamplePaymentMethod;
  transactionReference: string;
  status: SamplePaymentStatus;
  paymentDaysAgo: number;
  proof?: boolean;
};

export const SAMPLE_PROOF_PATH = "sample/sample-payment-proof.pdf";

export function shouldSeedPayments(existingCount: number, insertCount: number): boolean {
  if (!Number.isInteger(existingCount) || !Number.isInteger(insertCount)) return false;
  if (existingCount < 0 || insertCount <= 0) return false;
  if (existingCount === insertCount) return false;
  if (existingCount === 0 || existingCount < 100) return true;
  return false;
}

const sampleTemplates = [
  {
    tenantName: "Sample Amina Njoroge",
    propertyName: "Sample Greenfield Court",
    unit: "A1",
    amount: 2450.5,
    paymentMethod: "m_pesa_paybill",
    transactionReference: "TSTPB00001",
    status: "received",
    paymentDaysAgo: 4,
    proof: true,
  },
  {
    tenantName: "Sample Brian Otieno",
    propertyName: "Sample Westlands Apartments",
    unit: "B3",
    amount: 1800,
    paymentMethod: "m_pesa_confirmation",
    transactionReference: "TSTCF00002",
    status: "needs_review",
    paymentDaysAgo: 3,
    proof: true,
  },
  {
    tenantName: "Sample Caroline Wanjiku",
    propertyName: "Sample Kisumu Heights",
    unit: "C2",
    amount: 3200.75,
    paymentMethod: "direct_bank_transfer",
    transactionReference: "SAMPLE-BANK-XFER-003",
    status: "approved",
    paymentDaysAgo: 3,
    proof: true,
  },
  {
    tenantName: "Sample Daniel Kamau",
    propertyName: "Sample Greenfield Court",
    unit: "A4",
    amount: 1500,
    paymentMethod: "bank_receipt",
    transactionReference: "SAMPLE-BANK-REC-004",
    status: "rejected",
    paymentDaysAgo: 2,
    proof: true,
  },
  {
    tenantName: "Sample Eunice Achieng",
    propertyName: "Sample Westlands Apartments",
    unit: "D1",
    amount: 4100,
    paymentMethod: "bank_in_person",
    transactionReference: "SAMPLE-BANK-CASH-005",
    status: "reconciled",
    paymentDaysAgo: 2,
    proof: true,
  },
  {
    tenantName: "Sample Faith Mwangi",
    propertyName: "Sample Kisumu Heights",
    unit: "B2",
    amount: 2250,
    paymentMethod: "transfer_receipt",
    transactionReference: "SAMPLE-TRANSFER-006",
    status: "failed",
    paymentDaysAgo: 1,
    proof: true,
  },
  {
    tenantName: "Sample George Kiptoo",
    propertyName: "Sample Greenfield Court",
    unit: "A3",
    amount: 2750,
    paymentMethod: "m_pesa_paybill",
    transactionReference: "TSTPB00007",
    status: "needs_review",
    paymentDaysAgo: 1,
    proof: true,
  },
  {
    tenantName: "Sample Hannah Njoki",
    propertyName: "Sample Westlands Apartments",
    unit: "C1",
    amount: 3600,
    paymentMethod: "m_pesa_paybill",
    transactionReference: "TSTPB00008",
    status: "approved",
    paymentDaysAgo: 0,
    proof: true,
  },
  {
    tenantName: "Sample Irene Nyambura",
    propertyName: "Sample Kisumu Heights",
    unit: "D4",
    amount: 1750.25,
    paymentMethod: "other",
    transactionReference: "SAMPLE-OTHER-009",
    status: "received",
    paymentDaysAgo: 0,
    proof: false,
  },
  {
    tenantName: "Sample Joseph Mutiso",
    propertyName: "Sample Greenfield Court",
    unit: "B1",
    amount: 5200,
    paymentMethod: "direct_bank_transfer",
    transactionReference: "SAMPLE-BANK-XFER-010",
    status: "needs_review",
    paymentDaysAgo: 0,
    proof: true,
  },
  {
    tenantName: "Sample Kevin Omondi",
    propertyName: "Sample Westlands Apartments",
    unit: "A2",
    amount: 2950,
    paymentMethod: "m_pesa_confirmation",
    transactionReference: "TSTCF00011",
    status: "approved",
    paymentDaysAgo: 4,
    proof: true,
  },
  {
    tenantName: "Sample Lydia Chepkoech",
    propertyName: "Sample Kisumu Heights",
    unit: "C4",
    amount: 1900,
    paymentMethod: "m_pesa_paybill",
    transactionReference: "TSTPB00012",
    status: "rejected",
    paymentDaysAgo: 4,
    proof: true,
  },
  {
    tenantName: "Sample Brian Wekesa",
    propertyName: "Sample Greenfield Court",
    unit: "D2",
    amount: 2450,
    paymentMethod: "m_pesa_paybill",
    transactionReference: "TSTPB00013",
    status: "disputed",
    paymentDaysAgo: 12,
    proof: false,
  },
] as const satisfies readonly SamplePaymentTemplate[];

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function shiftedDate(daysAgo: number, now: Date): string {
  const shifted = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo),
  );
  return isoDate(shifted);
}

function firstDayOfMonth(now: Date): string {
  return isoDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
}

function sampleId(index: number): string {
  return `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
}

function sampleTenantId(index: number): string {
  return `00000000-0000-4000-9000-${String(index + 1).padStart(12, "0")}`;
}

function sampleMessageId(index: number): string {
  return `00000000-0000-4000-a000-${String(index + 1).padStart(12, "0")}`;
}

function samplePhone(index: number): string {
  return `+254700000${String(index + 1).padStart(3, "0")}`;
}

const monthlyRentByProperty: Record<string, number> = {
  "Sample Greenfield Court": 5000,
  "Sample Westlands Apartments": 6500,
  "Sample Kisumu Heights": 4000,
};

/** Index of the template whose sender is not in the tenant directory yet. */
export const UNKNOWN_SENDER_INDEX = 6;
const UNKNOWN_SENDER_WHATSAPP_NAME = "Sample G. Kiptoo";

/** Index of the tenant who gets a demo sign-in and payment history. */
export const DEMO_TENANT_INDEX = 0;

const capturedFromWhatsApp = new Set<SamplePaymentMethod>([
  "m_pesa_paybill",
  "m_pesa_confirmation",
]);

function shiftedMonth(now: Date, monthsAgo: number): string {
  return isoDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 1)));
}

function paybillMessage(
  reference: string,
  amount: number,
  paymentDate: string,
  index: number,
): string {
  const [year, month, day] = paymentDate.split("-");
  const formatted = amount.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${reference} Confirmed. Ksh${formatted} sent to SAMPLE PROPERTIES LTD for account SAMPLE-${String(index + 1).padStart(3, "0")} on ${Number(day)}/${Number(month)}/${year?.slice(2)} at 9:${String(10 + index).padStart(2, "0")} AM New M-PESA balance is Ksh1,250.00. Transaction cost, Ksh0.00.\n\nSample data, not a real transaction.`;
}

export function buildSampleTenants(now: Date = new Date()): SampleTenantInsert[] {
  const rentStart = shiftedMonth(now, 2);
  return sampleTemplates.map((template, index) => {
    const unknown = index === UNKNOWN_SENDER_INDEX;
    return {
      id: sampleTenantId(index),
      full_name: unknown ? null : template.tenantName,
      phone_e164: samplePhone(index),
      whatsapp_name: unknown ? UNKNOWN_SENDER_WHATSAPP_NAME : template.tenantName,
      property_name: unknown ? null : template.propertyName,
      unit: unknown ? null : template.unit,
      monthly_rent: unknown ? null : (monthlyRentByProperty[template.propertyName] ?? null),
      rent_start_date: unknown ? null : rentStart,
      source: unknown ? "whatsapp_auto" : "manual",
    };
  });
}

/**
 * Source WhatsApp messages: one per M-Pesa sample payment, plus three that did not
 * become payments (a screenshot, an unrecognised M-Pesa format, and chatter).
 */
export function buildSampleInboundMessages(now: Date = new Date()): SampleInboundMessageInsert[] {
  const messages: SampleInboundMessageInsert[] = [];
  const payments = buildSamplePayments("00000000-0000-4000-8000-000000000000", now);

  payments.forEach((payment, index) => {
    if (!payment.inbound_message_id) return;
    messages.push({
      id: payment.inbound_message_id,
      channel: "whatsapp",
      provider_message_id: `wamid.SAMPLE-${String(index + 1).padStart(3, "0")}`,
      from_phone: payment.tenant_phone ?? samplePhone(index),
      from_name:
        index === UNKNOWN_SENDER_INDEX ? UNKNOWN_SENDER_WHATSAPP_NAME : payment.tenant_name,
      message_type: "text",
      body: paybillMessage(
        payment.transaction_reference ?? "",
        payment.amount,
        payment.payment_date,
        index,
      ),
      media_id: null,
      is_forwarded: true,
      received_at: payment.created_at,
      raw: { sample: true },
      processing_status: "processed",
      processing_error: null,
      attempts: 1,
      tenant_id: payment.tenant_id,
      created_at: payment.created_at,
    });
  });

  const extras = [
    {
      status: "failed" as const,
      type: "image",
      body: null,
      media: "SAMPLE-MEDIA-001",
      error: "image with no text: open WhatsApp and capture it by hand.",
      tenant: 2,
    },
    {
      status: "failed" as const,
      type: "text",
      body: "SAMPLE0099 Confirmed. Ksh2,000.00 paid to SAMPLE SHOP. on 9/12/26 at 4:12 PM.\nSample data.",
      media: null,
      error: "Looks like an M-Pesa message but does not match the paybill format.",
      tenant: 4,
    },
    {
      status: "ignored" as const,
      type: "text",
      body: "Hello, the water in B3 has been off since morning (sample message).",
      media: null,
      error: "Not a payment message.",
      tenant: 1,
    },
  ];
  extras.forEach((extra, offset) => {
    const receivedAt = new Date(now.getTime() - (offset + 1) * 45 * 60_000).toISOString();
    messages.push({
      id: sampleMessageId(100 + offset),
      channel: "whatsapp",
      provider_message_id: `wamid.SAMPLE-EXTRA-${offset + 1}`,
      from_phone: samplePhone(extra.tenant),
      from_name: sampleTemplates[extra.tenant]?.tenantName ?? null,
      message_type: extra.type,
      body: extra.body,
      media_id: extra.media,
      is_forwarded: false,
      received_at: receivedAt,
      raw: { sample: true },
      processing_status: extra.status,
      processing_error: extra.error,
      attempts: 1,
      tenant_id: sampleTenantId(extra.tenant),
      created_at: receivedAt,
    });
  });

  return messages;
}

/** Two earlier verified months for the demo tenant, so their dashboard has history. */
export function buildSampleHistoryPayments(
  userId: string,
  now: Date = new Date(),
): SamplePaymentInsert[] {
  const template = sampleTemplates[DEMO_TENANT_INDEX];
  const rent = monthlyRentByProperty[template.propertyName] ?? 5000;
  return [1, 2].map((monthsAgo) => {
    const rentPeriod = shiftedMonth(now, monthsAgo);
    const paymentDate = `${rentPeriod.slice(0, 7)}-03`;
    const createdAt = new Date(`${paymentDate}T09:00:00.000Z`).toISOString();
    // M-Pesa shape (10 letters and digits) so reconciliation can match it; TST marks test data.
    const reference = `TSTPBH000${monthsAgo}`;
    return {
      id: sampleId(50 + monthsAgo),
      tenant_name: template.tenantName,
      tenant_phone: samplePhone(DEMO_TENANT_INDEX),
      property_name: template.propertyName,
      unit: template.unit,
      amount: rent,
      currency: "KES",
      payment_method: "m_pesa_paybill",
      transaction_reference: reference,
      payment_date: paymentDate,
      rent_period: rentPeriod,
      notes: `Sample data for local dashboard inspection. Reference ${reference}.`,
      status: "reconciled",
      original_media_path: null,
      created_by: userId,
      reviewed_by: userId,
      reviewed_at: createdAt,
      created_at: createdAt,
      updated_at: createdAt,
      tenant_id: sampleTenantId(DEMO_TENANT_INDEX),
      inbound_message_id: null,
      extracted: null,
      extraction_method: "manual",
    };
  });
}

export function buildSamplePayments(userId: string, now: Date = new Date()): SamplePaymentInsert[] {
  const rentPeriod = firstDayOfMonth(now);

  return sampleTemplates.map((template, index) => {
    // Spread capture times across days so the dashboard period filters have something to split.
    const createdAt = new Date(
      now.getTime() -
        template.paymentDaysAgo * 86_400_000 -
        (sampleTemplates.length - index) * 60_000,
    ).toISOString();
    const reviewed = template.status !== "received" && template.status !== "needs_review";
    const reviewedAt = reviewed
      ? new Date(new Date(createdAt).getTime() + 30_000).toISOString()
      : null;

    const fromWhatsApp = capturedFromWhatsApp.has(template.paymentMethod);
    const unknown = index === UNKNOWN_SENDER_INDEX;
    const paymentDate = shiftedDate(template.paymentDaysAgo, now);

    return {
      id: sampleId(index),
      tenant_name: unknown ? UNKNOWN_SENDER_WHATSAPP_NAME : template.tenantName,
      tenant_phone: samplePhone(index),
      property_name: unknown ? null : template.propertyName,
      unit: unknown ? null : template.unit,
      amount: template.amount,
      currency: "KES",
      payment_method: template.paymentMethod,
      transaction_reference: template.transactionReference,
      payment_date: paymentDate,
      rent_period: rentPeriod,
      notes: `Sample data for local dashboard inspection. Reference ${template.transactionReference}.`,
      status: template.status,
      original_media_path: template.proof === false ? null : SAMPLE_PROOF_PATH,
      created_by: userId,
      reviewed_by: reviewed ? userId : null,
      reviewed_at: reviewedAt,
      created_at: createdAt,
      updated_at: createdAt,
      tenant_id: sampleTenantId(index),
      inbound_message_id: fromWhatsApp ? sampleMessageId(index) : null,
      extracted: fromWhatsApp
        ? {
            transactionCode: template.transactionReference,
            amount: template.amount,
            recipient: "SAMPLE PROPERTIES LTD",
            account: `SAMPLE-${String(index + 1).padStart(3, "0")}`,
            paymentDate,
          }
        : null,
      extraction_method: fromWhatsApp ? "regex" : "manual",
    };
  });
}

export function createSampleProofPdf(lines: string[]): Uint8Array {
  function escapePdfText(value: string): string {
    return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  }

  const content = [
    "BT",
    "/F1 18 Tf",
    "72 770 Td",
    `(${escapePdfText(lines[0] ?? "Sample payment proof")}) Tj`,
    "/F1 12 Tf",
    ...lines.slice(1).flatMap((line) => [`0 -24 Td`, `(${escapePdfText(line)}) Tj`]),
    "ET",
  ].join("\n");

  let output = "%PDF-1.4\n";
  const offsets: number[] = [0];

  function addObject(object: string): void {
    offsets.push(Buffer.byteLength(output, "ascii"));
    output += `${offsets.length - 1} 0 obj\n${object}\nendobj\n`;
  }

  addObject("<< /Type /Catalog /Pages 2 0 R >>");
  addObject("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  addObject(
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
  );
  addObject(`<< /Length ${Buffer.byteLength(content, "ascii")} >>\nstream\n${content}\nendstream`);
  addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");

  const xrefOffset = Buffer.byteLength(output, "ascii");
  output += `xref\n0 ${offsets.length}\n`;
  output += "0000000000 65535 f \n";
  for (let index = 1; index < offsets.length; index += 1) {
    output += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  output += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(output, "ascii");
}
