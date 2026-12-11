import { describe, expect, it } from "vite-plus/test";

import { extractInboundMessages, signMetaPayload, verifyMetaSignature } from "./whatsapp";

const secret = "test-app-secret";

function payload(messages: unknown[], extra: Record<string, unknown> = {}) {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "WABA_ID",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { display_phone_number: "254700000000", phone_number_id: "PHONE_ID" },
              contacts: [{ wa_id: "254700000001", profile: { name: "Sample Tenant" } }],
              messages,
              ...extra,
            },
          },
        ],
      },
    ],
  };
}

describe("verifyMetaSignature", () => {
  it("accepts the exact body and rejects tampering or a missing header", () => {
    const body = JSON.stringify(payload([]));
    const signature = signMetaPayload(body, secret);
    expect(verifyMetaSignature(body, signature, secret)).toBe(true);
    expect(verifyMetaSignature(`${body} `, signature, secret)).toBe(false);
    expect(verifyMetaSignature(body, signature, "other-secret")).toBe(false);
    expect(verifyMetaSignature(body, null, secret)).toBe(false);
    expect(verifyMetaSignature(body, "sha256=abc", secret)).toBe(false);
  });
});

describe("extractInboundMessages", () => {
  it("flattens text, forwarded flag, contact name and timestamp", () => {
    const result = extractInboundMessages(
      payload([
        {
          from: "254700000001",
          id: "wamid.ONE",
          timestamp: "1765440000",
          type: "text",
          text: { body: "TST1234567 Confirmed." },
          context: { forwarded: true },
        },
      ]),
    );
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0]).toMatchObject({
      providerMessageId: "wamid.ONE",
      businessPhoneNumberId: "PHONE_ID",
      fromPhone: "+254700000001",
      fromName: "Sample Tenant",
      messageType: "text",
      body: "TST1234567 Confirmed.",
      isForwarded: true,
      receivedAt: new Date(1765440000 * 1000).toISOString(),
    });
  });

  it("keeps image captions and media ids, counts statuses, skips malformed rows", () => {
    const result = extractInboundMessages(
      payload(
        [
          {
            from: "254700000001",
            id: "wamid.IMG",
            timestamp: "1765440000",
            type: "image",
            image: { id: "MEDIA_ID", caption: "rent", mime_type: "image/jpeg" },
          },
          { id: "wamid.NOFROM", type: "text", text: { body: "x" } },
        ],
        { statuses: [{ id: "wamid.OUT", status: "delivered" }] },
      ),
    );
    expect(
      result.messages.map((message) => [message.messageType, message.mediaId, message.body]),
    ).toEqual([["image", "MEDIA_ID", "rent"]]);
    expect(result.statusCount).toBe(1);
    expect(result.skipped).toEqual([
      { id: "wamid.NOFROM", reason: "missing message id or sender" },
    ]);
  });

  it("ignores payloads for other Meta products", () => {
    expect(extractInboundMessages({ object: "page", entry: [] }).messages).toEqual([]);
  });
});
