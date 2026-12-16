import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

export function accountingSecret(): string | null {
  const secret = process.env.ACCOUNTING_WEBHOOK_SECRET?.trim();
  return secret ? secret : null;
}

/** `sha256=<hex>` over the exact body bytes, the same scheme Meta uses for its webhooks. */
export function signBody(body: string, secret: string): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

export function signatureMatches(body: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const expected = Buffer.from(signBody(body, secret));
  const received = Buffer.from(header);
  return received.length === expected.length && timingSafeEqual(received, expected);
}
