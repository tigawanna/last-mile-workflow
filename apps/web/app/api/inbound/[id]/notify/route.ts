import { ApiError, apiErrorResponse, requireStaff } from "@/lib/api-auth";
import { findOrCreateTenant } from "@/lib/capture/process";
import { sendUnreadableNotice } from "@/lib/capture/unreadable-reply";
import type { Tenant } from "@/lib/supabase";

/**
 * Staff action on a failed capture: ask the sender to resend the original M-Pesa SMS
 * with the code and amount. Uses the same template as the automatic first reply and is
 * logged with the staff member's name.
 */
export async function POST(request: Request, context: RouteContext<"/api/inbound/[id]/notify">) {
  try {
    const { user, adminClient } = await requireStaff(request);
    const { id } = await context.params;
    const { data: message, error } = await adminClient
      .from("inbound_messages")
      .select("*")
      .eq("id", id)
      .single();
    if (error || !message) throw new ApiError(404, "Message not found.");
    if (message.processing_status !== "failed" || message.payment_id) {
      throw new ApiError(409, "Only an unreadable message without a payment can be answered.");
    }

    let tenant: Tenant | null = null;
    if (message.tenant_id) {
      const { data } = await adminClient
        .from("tenants")
        .select("*")
        .eq("id", message.tenant_id)
        .maybeSingle();
      tenant = data ?? null;
    }
    if (!tenant) {
      const found = await findOrCreateTenant(adminClient, message.from_phone, message.from_name);
      const { data } = await adminClient
        .from("tenants")
        .select("*")
        .eq("id", found.id)
        .maybeSingle();
      tenant = data ?? null;
    }

    const result = await sendUnreadableNotice(adminClient, message, tenant, user.id);
    return Response.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
