import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";
import type { InboundMessage } from "@/types/database";

export async function getInboundMessage(
  admin: AdminClient,
  messageId: string,
): Promise<InboundMessage | null> {
  const { data, error } = await admin
    .from("inbound_messages")
    .select("*")
    .eq("id", messageId)
    .maybeSingle();
  if (error) throw new Error(`Could not load inbound message: ${error.message}`);
  return data;
}

/**
 * Malformed WhatsApp texts from this tenant before `message` and after their last
 * message that produced a payment (or was a duplicate). `created_at` is distinct per row
 * (clock_timestamp() default), so a message from the same webhook batch counts as earlier.
 */
export async function countFailedTextsSinceLastSuccess(
  admin: AdminClient,
  tenantId: string,
  message: Pick<InboundMessage, "id" | "created_at">,
): Promise<number> {
  const { data: lastSuccess, error: lastError } = await admin
    .from("inbound_messages")
    .select("created_at")
    .eq("tenant_id", tenantId)
    .in("processing_status", ["processed", "duplicate"])
    .lt("created_at", message.created_at)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastError) throw new Error(lastError.message);

  let query = admin
    .from("inbound_messages")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("channel", "whatsapp")
    .eq("message_type", "text")
    .eq("processing_status", "failed")
    .neq("id", message.id)
    .lt("created_at", message.created_at);
  if (lastSuccess?.created_at) query = query.gt("created_at", lastSuccess.created_at);
  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return count ?? 0;
}
