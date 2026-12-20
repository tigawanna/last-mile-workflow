import "server-only";

import { ApiError } from "@/lib/elysia/errors";
import { PROOF_BUCKET, saveMessageMedia } from "@/modules/capture/media";
import { MAX_MESSAGE_CHARS } from "@/modules/capture/mpesa";
import { processInboundMessage, storeWhatsAppMessages } from "@/modules/capture/process";
import { extractInboundMessages } from "@/lib/whatsapp/webhook";
import { devToolsEnabled } from "@/modules/dev/dev-tools";
import type { AdminClient } from "@/lib/supabase/admin";

import type { MessageMixKey } from "./message-mix";
import { renderSmsScreenshot } from "./sms-screenshot";

/**
 * Demo data for recording walkthroughs. Everything created here is findable again by
 * a marker so "Clear simulated data" removes it and leaves the seed alone:
 * - WhatsApp messages: provider id starts with `wamid.SIM.`
 * - unknown senders: phone starts with `+2547990`
 * - added tenants: phone starts with `+254711`
 * - history payments: notes = `Simulated history`
 * - resend replies: `messages_outbound.inbound_message_id` points at a simulated message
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

type Scenario =
  | "payment"
  | "partial"
  | "unknown"
  | "buy_goods"
  | "duplicate"
  | "broken_text"
  | "broken_text_pair"
  | "several"
  | "chatter"
  | "gibberish"
  | "voice_note"
  | "too_long"
  | "image"
  | "unreadable_screenshot"
  | "document";

/** Share of sends each mix option gets when on; clean payments fill the rest. */
const mixWeights: Record<MessageMixKey, { weight: number; scenarios: Scenario[] }> = {
  messy: { weight: 15, scenarios: ["unknown", "partial", "buy_goods", "duplicate"] },
  broken: {
    weight: 8,
    scenarios: ["broken_text", "broken_text", "broken_text", "broken_text_pair"],
  },
  several: { weight: 6, scenarios: ["several"] },
  chatter: { weight: 6, scenarios: ["chatter", "gibberish", "voice_note"] },
  too_long: { weight: 3, scenarios: ["too_long"] },
  screenshots: { weight: 6, scenarios: ["image"] },
  unreadable_files: { weight: 5, scenarios: ["unreadable_screenshot", "document"] },
};
const CLEAN_WEIGHT = 55;

function chooseScenario(include: readonly MessageMixKey[]): Scenario {
  const total = include.reduce((sum, key) => sum + mixWeights[key].weight, CLEAN_WEIGHT);
  let roll = Math.random() * total;
  for (const key of include) {
    roll -= mixWeights[key].weight;
    if (roll < 0) return pick(mixWeights[key].scenarios);
  }
  return "payment";
}

type SimMessageKind = "text" | "image" | "document" | "audio";

/** One message object as Meta puts it in `value.messages`. */
function waMessage(message: {
  from: string;
  at: Date;
  kind: SimMessageKind;
  text?: string;
  forwarded?: boolean;
}): Record<string, unknown> {
  const result: Record<string, unknown> = {
    from: message.from.replace("+", ""),
    id: `${SIM_MESSAGE_PREFIX}${Date.now()}.${digits(6)}`,
    timestamp: String(Math.floor(message.at.getTime() / 1000)),
    type: message.kind,
  };
  if (message.forwarded) result.context = { forwarded: true };
  const mediaId = `sim-media-${digits(12)}`;
  switch (message.kind) {
    case "text":
      result.text = { body: message.text ?? "" };
      break;
    case "image":
      result.image = { id: mediaId, mime_type: "image/jpeg", sha256: digits(32) };
      break;
    case "document":
      result.document = {
        id: mediaId,
        mime_type: "application/pdf",
        filename: "mpesa-statement.pdf",
        sha256: digits(32),
      };
      break;
    case "audio":
      result.audio = { id: mediaId, mime_type: "audio/ogg; codecs=opus", voice: true };
      break;
  }
  return result;
}

/** A webhook POST body carrying one or more messages from the same sender. */
function metaEnvelope(from: string, name: string, messages: Array<Record<string, unknown>>) {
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
              contacts: [{ profile: { name }, wa_id: from.replace("+", "") }],
              messages,
            },
          },
        ],
      },
    ],
  };
}

/**
 * A forwarded confirmation damaged the way real forwards are: the code cut short, or
 * every amount deleted. Both look like M-Pesa, so the tenant is asked to resend.
 */
function brokenPaybillText(rent: number, account: string, at: Date): string {
  const code = mpesaCode();
  if (Math.random() < 0.5) {
    return paybillText(code.slice(0, 5 + Math.floor(Math.random() * 4)), rent, account, at);
  }
  return paybillText(code, rent, account, at).replace(/Ksh[\d,.]+/g, "Ksh");
}

/** Two to four confirmations pasted into one message, the amounts adding up to the rent. */
function severalPaybillText(rent: number, account: string, at: Date): string {
  const count = 2 + Math.floor(Math.random() * 3);
  const share = Math.round(rent / count);
  const parts = Array.from({ length: count }, (_, index) => {
    const amount = index === count - 1 ? rent - share * (count - 1) : share;
    return paybillText(mpesaCode(), amount, account, new Date(at.getTime() - index * 90_000));
  });
  return parts.join(pick(["", " ", "\n\n", "\n"]));
}

function gibberishText(): string {
  const letters = "asdfghjklqwertyuiopzxcvbnm";
  return Array.from({ length: 3 + Math.floor(Math.random() * 5) }, () =>
    Array.from({ length: 3 + Math.floor(Math.random() * 7) }, () => pick(letters.split(""))).join(
      "",
    ),
  ).join(" ");
}

/** A whole chat thread pasted in, with a payment buried somewhere in the middle. */
function overlongText(rent: number, account: string, at: Date): string {
  const lines = [
    "Good morning, please confirm you received this month's rent.",
    "The caretaker said the water tank will be cleaned on Saturday.",
    "I sent part of it last week and the rest today, see below.",
    "Please also check the receipt from November, it did not come through.",
    "Thank you, I will pass by the office on Monday if there is a problem.",
  ];
  const parts: string[] = [];
  while (parts.join("\n").length < MAX_MESSAGE_CHARS + 300) {
    parts.push(pick(lines));
    if (parts.length === 6) parts.push(paybillText(mpesaCode(), rent, account, at));
  }
  return parts.join("\n");
}

type RentPayingTenant = {
  full_name: string | null;
  phone_e164: string;
  unit: string | null;
  monthly_rent: number | null;
};

async function loadRentPayingTenants(admin: AdminClient): Promise<RentPayingTenant[]> {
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
  return tenants;
}

/**
 * Half the broken texts come from whoever sent the last simulated broken text in the
 * past hour, so a run shows both paths: the first gets the resend reply, the repeat is
 * flagged for staff.
 */
async function recentBrokenSender(
  admin: AdminClient,
  tenants: RentPayingTenant[],
): Promise<RentPayingTenant | null> {
  if (Math.random() < 0.5) return null;
  const { data } = await admin
    .from("inbound_messages")
    .select("from_phone")
    .like("provider_message_id", `${SIM_MESSAGE_PREFIX}%`)
    .eq("message_type", "text")
    .eq("processing_status", "failed")
    .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return tenants.find((tenant) => tenant.phone_e164 === data?.from_phone) ?? null;
}

/** What became of one simulated message, as the panel counts it. */
export type SimulatedOutcome =
  | "processed"
  | "duplicate"
  | "ignored"
  | "failed"
  | "resend"
  | "flagged"
  | "pending";

export type SimulatedMessage = {
  scenario: Scenario;
  from: string;
  outcomes: SimulatedOutcome[];
};

/**
 * One webhook delivery, built as a real Meta payload and run through the same
 * store-and-process path as live traffic. Most deliveries hold one message; a broken
 * pair holds two, to show the second being flagged.
 */
export async function simulateIncomingMessage(
  admin: AdminClient,
  include: readonly MessageMixKey[],
): Promise<SimulatedMessage> {
  const tenants = await loadRentPayingTenants(admin);
  let scenario = chooseScenario(include);
  let tenant = pick(tenants);
  if (scenario === "broken_text") tenant = (await recentBrokenSender(admin, tenants)) ?? tenant;

  const now = new Date();
  const rent = Number(tenant.monthly_rent);
  const account = tenant.unit ?? "RENT";
  let from = tenant.phone_e164;
  let name = tenant.full_name ?? "Sample tenant";
  const sender = { from, at: now, forwarded: true };
  // For screenshot messages: the SMS drawn into the image, uploaded once the row exists.
  let screenshot: string | null = null;
  let messages: Array<Record<string, unknown>>;

  switch (scenario) {
    case "duplicate": {
      const { data: earlier } = await admin
        .from("inbound_messages")
        .select("body, from_phone, from_name")
        .eq("processing_status", "processed")
        .eq("message_type", "text")
        .like("provider_message_id", `${SIM_MESSAGE_PREFIX}%`)
        .order("received_at", { ascending: false })
        .limit(5);
      const resend = earlier && earlier.length > 0 ? pick(earlier) : null;
      if (resend?.body) {
        from = resend.from_phone;
        name = resend.from_name ?? "Sample sender";
        messages = [waMessage({ ...sender, from, kind: "text", text: resend.body })];
      } else {
        scenario = "payment";
        messages = [
          waMessage({
            ...sender,
            kind: "text",
            text: paybillText(mpesaCode(), rent, account, now),
          }),
        ];
      }
      break;
    }
    case "unknown":
      from = `${SIM_UNKNOWN_PREFIX}${digits(5)}`;
      name = `Sample ${pick(firstNames)} ${pick(lastNames)}`;
      messages = [
        waMessage({
          ...sender,
          from,
          kind: "text",
          text: paybillText(
            mpesaCode(),
            pick(properties).rent,
            `${pick(["A", "B", "C"])}${digits(1)}`,
            now,
          ),
        }),
      ];
      break;
    case "payment":
      messages = [
        waMessage({ ...sender, kind: "text", text: paybillText(mpesaCode(), rent, account, now) }),
      ];
      break;
    case "partial":
      messages = [
        waMessage({
          ...sender,
          kind: "text",
          text: paybillText(mpesaCode(), Math.round(rent / 2), account, now),
        }),
      ];
      break;
    case "buy_goods":
      messages = [
        waMessage({
          ...sender,
          kind: "text",
          text: buyGoodsText(mpesaCode(), Math.round(rent / 2), now),
        }),
      ];
      break;
    case "broken_text":
      messages = [
        waMessage({ ...sender, kind: "text", text: brokenPaybillText(rent, account, now) }),
      ];
      break;
    case "broken_text_pair":
      // Two in one webhook POST, stored by one multi-row insert: the second must still
      // see the first as an earlier failure and be flagged instead of answered.
      messages = [
        waMessage({ ...sender, kind: "text", text: brokenPaybillText(rent, account, now) }),
        waMessage({ ...sender, kind: "text", text: brokenPaybillText(rent, account, now) }),
      ];
      break;
    case "several":
      messages = [
        waMessage({ ...sender, kind: "text", text: severalPaybillText(rent, account, now) }),
      ];
      break;
    case "chatter":
      messages = [
        waMessage({
          ...sender,
          forwarded: false,
          kind: "text",
          text: pick([
            "Hello, I will send the rest of the rent on Friday.",
            "Good morning, the gate remote for block B is not working.",
            "Received, thank you.",
          ]),
        }),
      ];
      break;
    case "gibberish":
      messages = [waMessage({ ...sender, forwarded: false, kind: "text", text: gibberishText() })];
      break;
    case "voice_note":
      messages = [waMessage({ ...sender, forwarded: false, kind: "audio" })];
      break;
    case "too_long":
      messages = [waMessage({ ...sender, kind: "text", text: overlongText(rent, account, now) })];
      break;
    case "image":
      screenshot =
        Math.random() < 0.7
          ? paybillText(mpesaCode(), rent, account, now)
          : buyGoodsText(mpesaCode(), rent, now);
      messages = [waMessage({ ...sender, kind: "image" })];
      break;
    case "unreadable_screenshot":
      // The top of the SMS is cropped away: no code, no amount.
      screenshot = paybillText(mpesaCode(), rent, account, now).replace(
        /^\S+ Confirmed\. Ksh[\d,.]+ /,
        "",
      );
      messages = [waMessage({ ...sender, kind: "image" })];
      break;
    case "document":
      messages = [waMessage({ ...sender, kind: "document" })];
      break;
  }

  const payload = metaEnvelope(from, name, messages);
  const { messages: extracted } = extractInboundMessages(JSON.parse(JSON.stringify(payload)));
  const storedIds = await storeWhatsAppMessages(admin, extracted);
  const [firstId] = storedIds;
  if (firstId && screenshot) {
    const bytes = await renderSmsScreenshot(screenshot, mpesaDateTime(now).time);
    await saveMessageMedia(admin, firstId, `inbound/${firstId}.png`, bytes, "image/png");
  }
  // In order, like the webhook's after() run.
  for (const id of storedIds) await processInboundMessage(admin, id);

  const { data: rows, error } = await admin
    .from("inbound_messages")
    .select("processing_status, escalated_at, failure_notice_sent_at")
    .in("id", storedIds);
  if (error) throw new Error(error.message);
  const outcomes = (rows ?? []).map((row): SimulatedOutcome => {
    if (row.escalated_at) return "flagged";
    if (row.failure_notice_sent_at) return "resend";
    return row.processing_status as SimulatedOutcome;
  });
  return { scenario, from, outcomes };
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
    // Resend replies to simulated messages would otherwise stay behind, unlinked.
    const { error: outboundError } = await admin
      .from("messages_outbound")
      .delete()
      .in("inbound_message_id", messageIds);
    if (outboundError) throw new Error(outboundError.message);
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
