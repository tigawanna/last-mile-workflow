import { after } from "next/server";

import { processInboundMessage, storeWhatsAppMessages } from "@/lib/capture/process";
import { extractInboundMessages, verifyMetaSignature } from "@/lib/capture/whatsapp";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Subscription handshake: Meta echoes back our verify token and expects the challenge. */
export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (
    verifyToken &&
    params.get("hub.mode") === "subscribe" &&
    params.get("hub.verify_token") === verifyToken
  ) {
    return new Response(params.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

/**
 * Inbound messages. Order matters:
 * 1. Verify the signature over the raw body (before JSON parsing).
 * 2. Persist every message. Only then answer 200; a failure here returns 500 so Meta
 *    redelivers instead of the message being lost.
 * 3. Parse and create payments after the response is sent, so slow processing never
 *    makes Meta time out and retry.
 */
export async function POST(request: Request) {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) {
    console.error("WHATSAPP_APP_SECRET is not set; refusing webhook delivery.");
    return new Response("Webhook not configured", { status: 500 });
  }

  const rawBody = await request.text();
  if (!verifyMetaSignature(rawBody, request.headers.get("x-hub-signature-256"), appSecret)) {
    return new Response("Invalid signature", { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const { messages, skipped } = extractInboundMessages(payload);
  const expectedPhoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const ours = expectedPhoneNumberId
    ? messages.filter((message) => message.businessPhoneNumberId === expectedPhoneNumberId)
    : messages;
  if (skipped.length > 0) console.warn("Skipped malformed WhatsApp messages", skipped);

  const admin = getSupabaseAdminClient();
  let storedIds: string[];
  try {
    storedIds = await storeWhatsAppMessages(admin, ours);
  } catch (error) {
    console.error(error);
    return new Response("Storage failed", { status: 500 });
  }

  after(async () => {
    for (const id of storedIds) {
      try {
        await processInboundMessage(admin, id);
      } catch (error) {
        // The row stays `pending`; the capture log shows it and offers a retry.
        console.error(`Processing inbound message ${id} failed`, error);
      }
    }
  });

  return new Response("OK", { status: 200 });
}
