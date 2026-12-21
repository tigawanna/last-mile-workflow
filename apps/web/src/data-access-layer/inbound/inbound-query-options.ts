import { keepPreviousData, mutationOptions, queryOptions } from "@tanstack/react-query";

import { api } from "@/data-access-layer/api";
import { unwrap } from "@/lib/elysia/eden";
import { queryKeys } from "@/data-access-layer/query-keys";
import { clampPage, pageRange, type Page } from "@/lib/pagination";
import type { paymentMethodValues } from "@/modules/payments/payment-form";
import { ilikeAny } from "@/lib/supabase/search-filter";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { InboundMessage } from "@/types/database";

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
  escalated: number;
  stuck: number;
  receivedToday: number;
};

function searchOrFilter(search: string): string | null {
  return ilikeAny(["from_name", "from_phone", "body", "provider_message_id"], search);
}

/** Message counts for each status in the filter menu, under the current search. */
export function inboundStatusCountsQueryOptions(search: string) {
  const searchFilter = searchOrFilter(search);
  return queryOptions({
    queryKey: [...queryKeys.inbound, "status-counts", search],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Record<InboundStatusFilter, number>> => {
      const supabase = getSupabaseBrowserClient();
      const entries = await Promise.all(
        inboundStatusValues.map(async (status) => {
          let query = supabase
            .from("inbound_messages")
            .select("id", { count: "exact", head: true });
          if (status !== "all") query = query.eq("processing_status", status);
          if (searchFilter) query = query.or(searchFilter);
          const { count, error } = await query;
          if (error) throw new Error(error.message);
          return [status, count ?? 0] as const;
        }),
      );
      return Object.fromEntries(entries) as Record<InboundStatusFilter, number>;
    },
  });
}

/** One page of captured WhatsApp messages, newest first. */
export function inboundMessagesQueryOptions(
  status: InboundStatusFilter,
  search: string,
  page: number,
) {
  const searchFilter = searchOrFilter(search);

  return queryOptions({
    queryKey: [...queryKeys.inbound, "list", status, search, page],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Page<InboundMessage>> => {
      const supabase = getSupabaseBrowserClient();
      const fetchPage = (target: number) => {
        const { from, to } = pageRange(target);
        let query = supabase
          .from("inbound_messages")
          .select("*", { count: "exact" })
          .order("received_at", { ascending: false })
          .order("id", { ascending: false });
        if (status !== "all") query = query.eq("processing_status", status);
        if (searchFilter) query = query.or(searchFilter);
        return query.range(from, to);
      };

      let current = Math.max(1, page);
      let { data, count, error } = await fetchPage(current);
      // Past the last page (a stale link): PostgREST answers 416. Show the last page instead.
      if (error?.code === "PGRST103") {
        let head = supabase.from("inbound_messages").select("id", { count: "exact", head: true });
        if (status !== "all") head = head.eq("processing_status", status);
        if (searchFilter) head = head.or(searchFilter);
        current = clampPage(current, (await head).count ?? 0);
        ({ data, count, error } = await fetchPage(current));
      }
      if (error) throw new Error(error.message);
      return { rows: data ?? [], total: count ?? 0, page: current };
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
    const [failed, escalated, stuck, today] = await Promise.all([
      count().eq("processing_status", "failed"),
      count().eq("processing_status", "failed").not("escalated_at", "is", null),
      count().eq("processing_status", "pending").lt("created_at", stuckBefore),
      count().gte("received_at", startOfToday.toISOString()),
    ]);
    const firstError = failed.error ?? escalated.error ?? stuck.error ?? today.error;
    if (firstError) throw new Error(firstError.message);

    return {
      failed: failed.count ?? 0,
      escalated: escalated.count ?? 0,
      stuck: stuck.count ?? 0,
      receivedToday: today.count ?? 0,
    };
  },
  refetchInterval: 60_000,
});

export const manualCaptureMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.inbound, "manual-capture"],
  mutationFn: async (input: ManualCaptureInput): Promise<ProcessingResult> =>
    unwrap(api().inbound.post(input)),
});

export type ManualPaymentInput = {
  messageId: string;
  amount: number;
  transaction_reference: string | null;
  payment_date: string;
  payment_method: (typeof paymentMethodValues)[number];
};

/** Creates the payment by hand for a message the parser could not read. */
export const manualPaymentMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.inbound, "manual-payment"],
  mutationFn: async ({ messageId, ...input }: ManualPaymentInput): Promise<ProcessingResult> =>
    unwrap(api().inbound({ id: messageId }).payment.post(input)),
});

export const retryInboundMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.inbound, "retry"],
  mutationFn: async (messageId: string): Promise<ProcessingResult> =>
    unwrap(api().inbound({ id: messageId }).retry.post()),
});

export type UnreadableNoticeResult = {
  status: "simulated" | "sent" | "failed";
  body: string;
  error: string | null;
};

/** Staff action: send a failed sender the resend request again. */
export const notifyInboundMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.inbound, "notify"],
  mutationFn: async (messageId: string): Promise<UnreadableNoticeResult> =>
    unwrap(api().inbound({ id: messageId }).notify.post()),
});
