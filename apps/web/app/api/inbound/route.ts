import { ApiError, apiErrorResponse, requireStaff } from "@/lib/api-auth";
import { processInboundMessage } from "@/lib/capture/process";
import { normalizePhone } from "@/lib/phone";

type ManualCaptureBody = {
  from_phone?: unknown;
  from_name?: unknown;
  body?: unknown;
  received_at?: unknown;
};

/**
 * Manual capture: staff paste a message that never reached the webhook (Meta delivery
 * failed, or the tenant sent it somewhere else). It goes through the same processor.
 */
export async function POST(request: Request) {
  try {
    const { user, adminClient } = await requireStaff(request);
    const input = (await request.json()) as ManualCaptureBody;

    const fromPhone = normalizePhone(
      typeof input.from_phone === "string" ? input.from_phone : null,
    );
    if (!fromPhone) throw new ApiError(400, "Enter the sender's phone number.");
    if (typeof input.body !== "string" || input.body.trim().length === 0) {
      throw new ApiError(400, "Paste the message text.");
    }
    const receivedAt =
      typeof input.received_at === "string" && !Number.isNaN(Date.parse(input.received_at))
        ? new Date(input.received_at).toISOString()
        : new Date().toISOString();
    const fromName =
      typeof input.from_name === "string" && input.from_name.trim() ? input.from_name.trim() : null;

    const { data: message, error } = await adminClient
      .from("inbound_messages")
      .insert({
        channel: "manual",
        from_phone: fromPhone,
        from_name: fromName,
        message_type: "text",
        body: input.body.trim(),
        received_at: receivedAt,
        captured_by: user.id,
        raw: { captured_manually: true },
      })
      .select("id")
      .single();
    if (error) throw new ApiError(500, error.message);

    const result = await processInboundMessage(adminClient, message.id);
    return Response.json(result, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
