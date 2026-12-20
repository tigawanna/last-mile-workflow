import { createHmac, timingSafeEqual } from "node:crypto";

import { normalizePhone } from "@/utils/phone";

/** JSON as it came out of `JSON.parse`; matches Supabase's `Json` column type. */
export type JsonValue = string | number | boolean | null | JsonObject | JsonValue[];
export type JsonObject = { [key: string]: JsonValue | undefined };

/**
 * Meta signs each webhook POST with HMAC-SHA256 of the raw body, keyed by the app secret,
 * in `X-Hub-Signature-256: sha256=<hex>`. Verify against the exact bytes received:
 * re-serialised JSON produces a different digest.
 */
export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string,
): boolean {
  if (!signatureHeader?.startsWith("sha256=")) return false;
  const received = Buffer.from(signatureHeader.slice("sha256=".length), "hex");
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function signMetaPayload(rawBody: string, appSecret: string): string {
  return `sha256=${createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex")}`;
}

export type InboundWhatsAppMessage = {
  providerMessageId: string;
  businessPhoneNumberId: string | null;
  fromPhone: string;
  fromName: string | null;
  messageType: string;
  body: string | null;
  mediaId: string | null;
  isForwarded: boolean;
  receivedAt: string;
  raw: JsonObject;
};

type Obj = Record<string, unknown>;

function isRecord(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function records(value: unknown): Obj[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function field(value: unknown, key: string): unknown {
  return isRecord(value) ? value[key] : undefined;
}

function messageBody(message: Obj, type: string): string | null {
  switch (type) {
    case "text":
      return text(field(message.text, "body"));
    case "image":
    case "document":
    case "video":
      return text(field(message[type], "caption"));
    case "button":
      return text(field(message.button, "text"));
    case "interactive":
      return (
        text(field(field(message.interactive, "button_reply"), "title")) ??
        text(field(field(message.interactive, "list_reply"), "title"))
      );
    default:
      return null;
  }
}

/**
 * Flatten a WhatsApp Cloud API webhook payload into the messages we store.
 * One POST can carry several entries, changes and messages. Delivery-status
 * callbacks (`value.statuses`) are counted but not stored.
 */
export function extractInboundMessages(payload: unknown): {
  messages: InboundWhatsAppMessage[];
  statusCount: number;
  skipped: Array<{ id: string | null; reason: string }>;
} {
  const messages: InboundWhatsAppMessage[] = [];
  const skipped: Array<{ id: string | null; reason: string }> = [];
  let statusCount = 0;

  if (field(payload, "object") !== "whatsapp_business_account") {
    return { messages, statusCount, skipped };
  }

  for (const entry of records(field(payload, "entry"))) {
    for (const change of records(entry.changes)) {
      if (change.field !== "messages") continue;
      const value = change.value;
      const businessPhoneNumberId = text(field(field(value, "metadata"), "phone_number_id"));
      const contacts = records(field(value, "contacts"));
      statusCount += records(field(value, "statuses")).length;

      for (const message of records(field(value, "messages"))) {
        const id = text(message.id);
        const fromPhone = normalizePhone(text(message.from));
        const type = text(message.type) ?? "unknown";
        const timestamp = Number(text(message.timestamp));

        if (!id || !fromPhone) {
          skipped.push({ id, reason: "missing message id or sender" });
          continue;
        }

        const contact = contacts.find((candidate) => candidate.wa_id === message.from);
        const media = isRecord(message[type]) ? (message[type] as Obj) : null;

        messages.push({
          providerMessageId: id,
          businessPhoneNumberId,
          fromPhone,
          fromName: text(field(contact?.profile, "name")),
          messageType: type,
          body: messageBody(message, type),
          mediaId: text(media?.id),
          isForwarded: field(message.context, "forwarded") === true,
          receivedAt: Number.isFinite(timestamp)
            ? new Date(timestamp * 1000).toISOString()
            : new Date().toISOString(),
          // Came out of JSON.parse, so it is JSON-safe by construction.
          raw: message as JsonObject,
        });
      }
    }
  }

  return { messages, statusCount, skipped };
}
