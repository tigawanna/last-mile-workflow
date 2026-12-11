import { mutationOptions, queryOptions } from "@tanstack/react-query";

import { getSupabaseBrowserClient, type InboundMessage } from "@/lib/supabase";
import { postJson } from "@/src/data-access-layer/api";
import { queryKeys } from "@/src/data-access-layer/query-keys";

export const inboundStatusValues = [
  "all",
  "failed",
  "pending",
  "processed",
  "duplicate",
  "ignored",
] as const;
export type InboundStatusFilter = (typeof inboundStatusValues)[number];

/** A `pending` row older than this was never picked up: the post-response job died. */
export const STUCK_AFTER_MINUTES = 5;

export type ProcessingResult = {
  messageId: string;
  status: "pending" | "processed" | "duplicate" | "ignored" | "failed";
  paymentId: string | null;
  error: string | null;
};

export type ManualCaptureInput = {
  from_phone: string;
  from_name: string;
  body: string;
  received_at: string;
};

export type CaptureHealth = {
  failed: number;
  stuck: number;
  receivedToday: number;
};

export function inboundMessagesQueryOptions(status: InboundStatusFilter) {
  return queryOptions({
    queryKey: [...queryKeys.inbound, "list", status],
    queryFn: async (): Promise<InboundMessage[]> => {
      const supabase = getSupabaseBrowserClient();
      let query = supabase
        .from("inbound_messages")
        .select("*")
        .order("received_at", { ascending: false })
        .limit(200);
      if (status !== "all") query = query.eq("processing_status", status);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}

export const captureHealthQueryOptions = queryOptions({
  queryKey: [...queryKeys.inbound, "health"],
  queryFn: async (): Promise<CaptureHealth> => {
    const supabase = getSupabaseBrowserClient();
    const stuckBefore = new Date(Date.now() - STUCK_AFTER_MINUTES * 60_000).toISOString();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const count = () =>
      supabase.from("inbound_messages").select("id", { count: "exact", head: true });
    const [failed, stuck, today] = await Promise.all([
      count().eq("processing_status", "failed"),
      count().eq("processing_status", "pending").lt("created_at", stuckBefore),
      count().gte("received_at", startOfToday.toISOString()),
    ]);
    const firstError = failed.error ?? stuck.error ?? today.error;
    if (firstError) throw new Error(firstError.message);

    return { failed: failed.count ?? 0, stuck: stuck.count ?? 0, receivedToday: today.count ?? 0 };
  },
  refetchInterval: 60_000,
});

export const manualCaptureMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.inbound, "manual-capture"],
  mutationFn: (input: ManualCaptureInput) => postJson<ProcessingResult>("/api/inbound", input),
});

export const retryInboundMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.inbound, "retry"],
  mutationFn: (messageId: string) =>
    postJson<ProcessingResult>(`/api/inbound/${encodeURIComponent(messageId)}/retry`),
});
