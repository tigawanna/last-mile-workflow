import "server-only";

export type SendResult = {
  status: "simulated" | "sent" | "failed";
  providerMessageId: string | null;
  error: string | null;
};

/**
 * Sends a plain text WhatsApp message through the Cloud API. Without
 * WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID nothing leaves this machine and the
 * result is `simulated`, so the dispute flow can be shown locally.
 *
 * Meta only delivers free-form text inside the 24-hour window after the tenant's last
 * message. A dispute notice usually falls outside it, so a live setup must send it as
 * an approved template instead; that mapping is not built here.
 */
export async function sendWhatsAppText(toE164: string, body: string): Promise<SendResult> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId)
    return { status: "simulated", providerMessageId: null, error: null };

  const version = process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || "v23.0";
  try {
    const response = await fetch(
      `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: toE164.replace(/^\+/, ""),
          type: "text",
          text: { body },
        }),
      },
    );
    const result = (await response.json()) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };
    if (!response.ok) {
      return {
        status: "failed",
        providerMessageId: null,
        error: result.error?.message ?? `WhatsApp send failed (${response.status}).`,
      };
    }
    return { status: "sent", providerMessageId: result.messages?.[0]?.id ?? null, error: null };
  } catch (error) {
    return {
      status: "failed",
      providerMessageId: null,
      error: error instanceof Error ? error.message : "WhatsApp send failed.",
    };
  }
}
