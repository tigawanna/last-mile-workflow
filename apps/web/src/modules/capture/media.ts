import "server-only";

import type { InboundMessage } from "@/types/database";
import type { AdminClient } from "@/lib/supabase/admin";

export const PROOF_BUCKET = "payment-proof";

const extensionByMime: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export type MessageMedia = { bytes: Buffer; mimeType: string; path: string };

function graphApiVersion(): string {
  return process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || "v23.0";
}

/**
 * WhatsApp media is fetched in two steps: the media id gives a short-lived URL, and that
 * URL needs the same token. Meta keeps media for a limited time, so the bytes are copied
 * into Storage on first use and read from there after.
 */
async function downloadFromMeta(mediaId: string): Promise<{ bytes: Buffer; mimeType: string }> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new Error("WHATSAPP_ACCESS_TOKEN is not set, so the image cannot be downloaded.");
  }
  const headers = { Authorization: `Bearer ${token}` };

  const lookup = await fetch(`https://graph.facebook.com/${graphApiVersion()}/${mediaId}`, {
    headers,
  });
  if (!lookup.ok) throw new Error(`WhatsApp media lookup failed (${lookup.status}).`);
  const { url, mime_type: mimeType } = (await lookup.json()) as {
    url?: string;
    mime_type?: string;
  };
  if (!url || !mimeType) throw new Error("WhatsApp media lookup returned no URL.");

  const download = await fetch(url, { headers });
  if (!download.ok) throw new Error(`WhatsApp media download failed (${download.status}).`);
  return { bytes: Buffer.from(await download.arrayBuffer()), mimeType };
}

/**
 * The image attached to a message, from Storage if it was saved before, otherwise from
 * Meta (then saved). Only images are supported; documents and audio return null.
 */
export async function loadMessageMedia(
  admin: AdminClient,
  message: Pick<InboundMessage, "id" | "media_id" | "media_path" | "media_mime_type">,
): Promise<MessageMedia | null> {
  if (message.media_path) {
    const { data, error } = await admin.storage.from(PROOF_BUCKET).download(message.media_path);
    if (error) throw new Error(`Could not read saved image: ${error.message}`);
    return {
      bytes: Buffer.from(await data.arrayBuffer()),
      mimeType: message.media_mime_type ?? data.type,
      path: message.media_path,
    };
  }
  if (!message.media_id) return null;

  const { bytes, mimeType } = await downloadFromMeta(message.media_id);
  const extension = extensionByMime[mimeType];
  if (!extension) return null;

  const path = `inbound/${message.id}.${extension}`;
  await saveMessageMedia(admin, message.id, path, bytes, mimeType);
  return { bytes, mimeType, path };
}

export async function saveMessageMedia(
  admin: AdminClient,
  messageId: string,
  path: string,
  bytes: Buffer,
  mimeType: string,
): Promise<void> {
  const { error: uploadError } = await admin.storage
    .from(PROOF_BUCKET)
    .upload(path, bytes, { contentType: mimeType, upsert: true });
  if (uploadError) throw new Error(`Could not save image: ${uploadError.message}`);

  const { error: updateError } = await admin
    .from("inbound_messages")
    .update({ media_path: path, media_mime_type: mimeType })
    .eq("id", messageId);
  if (updateError) throw new Error(`Could not record image path: ${updateError.message}`);
}
