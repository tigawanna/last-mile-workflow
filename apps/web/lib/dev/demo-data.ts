import "server-only";

import { ApiError } from "@/lib/api-auth";
import {
  processInboundMessage,
  storeWhatsAppMessages,
  type ProcessingResult,
} from "@/lib/capture/process";
import { PROOF_BUCKET, saveMessageMedia } from "@/lib/capture/media";
import { extractInboundMessages } from "@/lib/capture/whatsapp";
import { devToolsEnabled } from "@/lib/dev-tools";
import type { AdminClient } from "@/lib/supabase-admin";

import { renderSmsScreenshot } from "./sms-screenshot";

/**
 * Demo data for recording walkthroughs. Everything created here is findable again by
 * a marker so "Clear simulated data" removes it and leaves the seed alone:
 * - WhatsApp messages: provider id starts with `wamid.SIM.`
 * - unknown senders: phone starts with `+2547990`
 * - added tenants: phone starts with `+254711`
 * - history payments: notes = `Simulated history`
 */
export const SIM_MESSAGE_PREFIX = "wamid.SIM.";
const SIM_UNKNOWN_PREFIX = "+2547990";
const SIM_TENANT_PREFIX = "+254711";
const SIM_HISTORY_NOTE = "Simulated history";

export function requireDevTools() {
  if (!devToolsEnabled) throw new ApiError(404, "Not found.");
}

const firstNames = [
  "Achieng",
  "Wanjiru",
  "Kamau",
  "Otieno",
  "Njeri",
  "Mwangi",
  "Chebet",
  "Kiprono",
  "Atieno",
  "Mutua",
  "Wambui",
  "Omondi",
  "Nyambura",
  "Kariuki",
  "Akinyi",
  "Kipchoge",
  "Moraa",
  "Wekesa",
];
const lastNames = [
  "Odhiambo",
  "Kimani",
  "Mutiso",
  "Njoroge",
  "Kiptoo",
  "Ochieng",
  "Wafula",
  "Gitau",
  "Muthoni",
  "Rotich",
  "Nduta",
  "Oduya",
  "Macharia",
  "Jepkosgei",
  "Barasa",
  "Karanja",
];
const properties: Array<{ name: string; rent: number; block: string }> = [
  { name: "Sample Greenfield Court", rent: 5000, block: "A" },
  { name: "Sample Westlands Apartments", rent: 6500, block: "B" },
  { name: "Sample Kisumu Heights", rent: 4000, block: "C" },
];

function pick<T>(items: readonly T[]): T {
  const item = items[Math.floor(Math.random() * items.length)];
  if (item === undefined) throw new Error("Cannot pick from an empty list.");
  return item;
}

function digits(count: number): string {
  return Array.from({ length: count }, () => Math.floor(Math.random() * 10)).join("");
}

/** M-Pesa style code: 10 uppercase letters and digits, starting with letters. */
function mpesaCode(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ".split("");
  const alphabet = [...letters, ..."0123456789".split("")];
  let code = pick(letters) + pick(letters);
  for (let index = 0; index < 8; index += 1) code += pick(alphabet);
  return code;
}

function ksh(amount: number): string {
  return amount.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function mpesaDateTime(date: Date): { date: string; time: string } {
  const eat = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  const hours = eat.getUTCHours();
  return {
    date: `${eat.getUTCDate()}/${eat.getUTCMonth() + 1}/${String(eat.getUTCFullYear()).slice(2)}`,
    time: `${hours % 12 || 12}:${String(eat.getUTCMinutes()).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`,
  };
}

function paybillText(code: string, amount: number, account: string, at: Date): string {
  const { date, time } = mpesaDateTime(at);
  return `${code} Confirmed. Ksh${ksh(amount)} sent to SAMPLE PROPERTIES LTD for account ${account} on ${date} at ${time} New M-PESA balance is Ksh${ksh(1000 + Number(digits(4)))}. Transaction cost, Ksh0.00.`;
}

function buyGoodsText(code: string, amount: number, at: Date): string {
  const { date, time } = mpesaDateTime(at);
  return `${code} Confirmed. Ksh${ksh(amount)} paid to SAMPLE MINI MART. on ${date} at ${time}.New M-PESA balance is Ksh${ksh(300 + Number(digits(3)))}.`;
}

type Scenario = "payment" | "partial" | "unknown" | "buy_goods" | "image" | "duplicate" | "chatter";

function chooseScenario(withProblems: boolean): Scenario {
  const roll = Math.random();
  if (!withProblems) return roll < 0.85 ? "payment" : "partial";
  if (roll < 0.66) return "payment";
  if (roll < 0.74) return "partial";
  if (roll < 0.84) return "unknown";
  if (roll < 0.89) return "buy_goods";
  if (roll < 0.93) return "image";
  if (roll < 0.97) return "duplicate";
  return "chatter";
}

function metaPayload(message: {
  id: string;
  from: string;
  name: string;
  at: Date;
  text?: string;
  image?: boolean;
  forwarded?: boolean;
}) {
  const waMessage: Record<string, unknown> = {
    from: message.from.replace("+", ""),
    id: message.id,
    timestamp: String(Math.floor(message.at.getTime() / 1000)),
  };
  if (message.forwarded) waMessage.context = { forwarded: true };
  if (message.image) {
    waMessage.type = "image";
    waMessage.image = {
      id: `sim-media-${digits(12)}`,
      mime_type: "image/jpeg",
      sha256: digits(32),
    };
  } else {
    waMessage.type = "text";
    waMessage.text = { body: message.text ?? "" };
  }

  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "sim-waba",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: {
                display_phone_number: "254700000000",
                phone_number_id: "sim-phone-number",
              },
              contacts: [{ profile: { name: message.name }, wa_id: message.from.replace("+", "") }],
              messages: [waMessage],
            },
          },
        ],
      },
    ],
  };
}

export type SimulatedMessage = {
  scenario: Scenario;
  from: string;
  result: ProcessingResult | null;
};

/**
 * One incoming WhatsApp message, built as a real Meta webhook payload and run through
 * the same store-and-process path as live traffic.
 */
export async function simulateIncomingMessage(
  admin: AdminClient,
  withProblems: boolean,
): Promise<SimulatedMessage> {
  const { data: tenants, error } = await admin
    .from("tenants")
    .select("full_name, phone_e164, unit, monthly_rent")
    .eq("active", true)
    .not("full_name", "is", null)
    .not("monthly_rent", "is", null);
  if (error) throw new Error(error.message);
  if (!tenants || tenants.length === 0) {
    throw new ApiError(400, "Add tenants with a monthly rent first.");
  }

  let scenario = chooseScenario(withProblems);
  const tenant = pick(tenants);
  const now = new Date();
  const id = `${SIM_MESSAGE_PREFIX}${now.getTime()}.${digits(6)}`;
  const rent = Number(tenant.monthly_rent);
  let payload: ReturnType<typeof metaPayload>;
  // For screenshot messages: the SMS drawn into the image, uploaded once the row exists.
  let screenshot: { text: string; time: string } | null = null;

  if (scenario === "duplicate") {
    const { data: earlier } = await admin
      .from("inbound_messages")
      .select("body, from_phone, from_name")
      .eq("processing_status", "processed")
      .like("provider_message_id", `${SIM_MESSAGE_PREFIX}%`)
      .order("received_at", { ascending: false })
      .limit(5);
    const resend = earlier && earlier.length > 0 ? pick(earlier) : null;
    if (resend?.body) {
      payload = metaPayload({
        id,
        from: resend.from_phone,
        name: resend.from_name ?? "Sample sender",
        at: now,
        text: resend.body,
        forwarded: true,
      });
    } else {
      scenario = "payment";
      payload = metaPayload({
        id,
        from: tenant.phone_e164,
        name: tenant.full_name ?? "Sample tenant",
        at: now,
        text: paybillText(mpesaCode(), rent, tenant.unit ?? "RENT", now),
        forwarded: true,
      });
    }
  } else if (scenario === "unknown") {
    const name = `Sample ${pick(firstNames)} ${pick(lastNames)}`;
    payload = metaPayload({
      id,
      from: `${SIM_UNKNOWN_PREFIX}${digits(5)}`,
      name,
      at: now,
      text: paybillText(
        mpesaCode(),
        pick(properties).rent,
        `${pick(["A", "B", "C"])}${digits(1)}`,
        now,
      ),
      forwarded: true,
    });
  } else {
    const sender = {
      id,
      from: tenant.phone_e164,
      name: tenant.full_name ?? "Sample tenant",
      at: now,
    };
    const textByScenario: Record<Exclude<Scenario, "duplicate" | "unknown">, string | null> = {
      payment: paybillText(mpesaCode(), rent, tenant.unit ?? "RENT", now),
      partial: paybillText(mpesaCode(), Math.round(rent / 2), tenant.unit ?? "RENT", now),
      buy_goods: buyGoodsText(mpesaCode(), Math.round(rent / 2), now),
      chatter: pick([
        "Hello, I will send the rest of the rent on Friday.",
        "Good morning, the gate remote for block B is not working.",
        "Received, thank you.",
      ]),
      image: null,
    };
    const text = textByScenario[scenario];
    if (text === null) {
      screenshot = {
        text:
          Math.random() < 0.7
            ? paybillText(mpesaCode(), rent, tenant.unit ?? "RENT", now)
            : buyGoodsText(mpesaCode(), rent, now),
        time: mpesaDateTime(now).time,
      };
      payload = metaPayload({ ...sender, image: true });
    } else {
      payload = metaPayload({ ...sender, text, forwarded: scenario !== "chatter" });
    }
  }

  const { messages } = extractInboundMessages(JSON.parse(JSON.stringify(payload)));
  const [storedId] = await storeWhatsAppMessages(admin, messages);
  if (storedId && screenshot) {
    const bytes = await renderSmsScreenshot(screenshot.text, screenshot.time);
    await saveMessageMedia(admin, storedId, `inbound/${storedId}.png`, bytes, "image/png");
  }
  const result = storedId ? await processInboundMessage(admin, storedId) : null;
  return { scenario, from: messages[0]?.fromPhone ?? "", result };
}

/** Named tenants on the three sample properties, rent starting three months ago. */
export async function addSampleTenants(admin: AdminClient, count: number): Promise<number> {
  const now = new Date();
  const rentStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, 1));
  const rows = Array.from({ length: count }, () => {
    const property = pick(properties);
    return {
      full_name: `Sample ${pick(firstNames)} ${pick(lastNames)}`,
      phone_e164: `${SIM_TENANT_PREFIX}${digits(6)}`,
      property_name: property.name,
      unit: `${property.block}${1 + Math.floor(Math.random() * 24)}`,
      monthly_rent: property.rent,
      rent_start_date: rentStart.toISOString().slice(0, 10),
      source: "import",
    };
  });
  const { data, error } = await admin
    .from("tenants")
    .upsert(rows, { onConflict: "phone_e164", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

/**
 * Past months of reconciled rent for every named tenant, so tenant dashboards and
 * balances have history. Most pay in full; about one in eight paid only part.
 */
export async function addPaymentHistory(
  admin: AdminClient,
  months: number,
  createdBy: string,
): Promise<number> {
  const { data: tenants, error } = await admin
    .from("tenants")
    .select("id, full_name, phone_e164, property_name, unit, monthly_rent, rent_start_date")
    .not("full_name", "is", null)
    .not("monthly_rent", "is", null);
  if (error) throw new Error(error.message);

  const { data: existing, error: existingError } = await admin
    .from("payments")
    .select("tenant_id, rent_period")
    .in("status", ["approved", "reconciled"])
    .not("tenant_id", "is", null);
  if (existingError) throw new Error(existingError.message);
  const paid = new Set((existing ?? []).map((row) => `${row.tenant_id}:${row.rent_period}`));

  const now = new Date();
  const rows = [];
  for (const tenant of tenants ?? []) {
    for (let back = 1; back <= months; back += 1) {
      const period = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
      const periodKey = period.toISOString().slice(0, 10);
      if (tenant.rent_start_date && periodKey < tenant.rent_start_date) continue;
      if (paid.has(`${tenant.id}:${periodKey}`)) continue;
      const paidOn = new Date(period.getTime() + (1 + Math.floor(Math.random() * 6)) * 86_400_000);
      const rent = Number(tenant.monthly_rent);
      rows.push({
        tenant_id: tenant.id,
        tenant_name: tenant.full_name ?? "Sample tenant",
        tenant_phone: tenant.phone_e164,
        property_name: tenant.property_name,
        unit: tenant.unit,
        amount: Math.random() < 0.125 ? Math.round(rent * 0.6) : rent,
        currency: "KES",
        payment_method: "m_pesa_paybill",
        transaction_reference: mpesaCode(),
        payment_date: paidOn.toISOString().slice(0, 10),
        rent_period: periodKey,
        status: "reconciled",
        extraction_method: "manual",
        notes: SIM_HISTORY_NOTE,
        created_by: createdBy,
        created_at: paidOn.toISOString(),
      });
    }
  }
  if (rows.length === 0) return 0;
  const { error: insertError } = await admin.from("payments").insert(rows);
  if (insertError) throw new Error(insertError.message);
  return rows.length;
}

/** Remove everything the demo tools created. Seeded sample data stays. */
export async function clearSimulatedData(
  admin: AdminClient,
): Promise<{ payments: number; messages: number; tenants: number }> {
  const { data: messages, error: messagesError } = await admin
    .from("inbound_messages")
    .select("id, media_path")
    .like("provider_message_id", `${SIM_MESSAGE_PREFIX}%`);
  if (messagesError) throw new Error(messagesError.message);
  const messageIds = (messages ?? []).map((message) => message.id);
  const mediaPaths = (messages ?? []).flatMap((message) =>
    message.media_path ? [message.media_path] : [],
  );
  if (mediaPaths.length > 0) {
    const { error } = await admin.storage.from(PROOF_BUCKET).remove(mediaPaths);
    if (error) throw new Error(`Could not remove simulated screenshots: ${error.message}`);
  }

  let removedPayments = 0;
  if (messageIds.length > 0) {
    const { data, error } = await admin
      .from("payments")
      .delete()
      .in("inbound_message_id", messageIds)
      .select("id");
    if (error) throw new Error(error.message);
    removedPayments += data?.length ?? 0;
  }
  const { data: history, error: historyError } = await admin
    .from("payments")
    .delete()
    .eq("notes", SIM_HISTORY_NOTE)
    .select("id");
  if (historyError) throw new Error(historyError.message);
  removedPayments += history?.length ?? 0;

  if (messageIds.length > 0) {
    const { error } = await admin.from("inbound_messages").delete().in("id", messageIds);
    if (error) throw new Error(error.message);
  }

  const { data: tenants, error: tenantsError } = await admin
    .from("tenants")
    .delete()
    .or(`phone_e164.like.${SIM_TENANT_PREFIX}*,phone_e164.like.${SIM_UNKNOWN_PREFIX}*`)
    .select("id");
  if (tenantsError) throw new Error(tenantsError.message);

  return { payments: removedPayments, messages: messageIds.length, tenants: tenants?.length ?? 0 };
}
