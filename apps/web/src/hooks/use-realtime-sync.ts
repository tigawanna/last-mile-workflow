"use client";

import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { toast } from "@/components/ui/toast";
import { queryKeys } from "@/data-access-layer/query-keys";
import { formatAmount } from "@/modules/payments/payment-views";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Payment } from "@/types/database";

export type LiveStatus = "connecting" | "live" | "offline";

const affectedKeys: Record<string, QueryKey[]> = {
  payments: [
    queryKeys.payments,
    queryKeys.dashboard,
    queryKeys.tenants,
    queryKeys.inbound,
    queryKeys.disputes,
    queryKeys.accountingExports,
  ],
  payment_reviews: [queryKeys.payments],
  inbound_messages: [queryKeys.inbound, queryKeys.dashboard],
  tenants: [queryKeys.tenants, queryKeys.payments],
  workspace_settings: [queryKeys.workspaceSettings],
  model_runs: [queryKeys.modelUsage],
  reconciliation_runs: [queryKeys.reconciliationRuns],
  messages_outbound: [queryKeys.outboundMessages, queryKeys.disputes],
};

const FLUSH_AFTER_MS = 300;

/**
 * Keeps every open view current: row changes from Supabase Realtime invalidate the
 * matching TanStack queries. Changes are batched so a burst of 50 incoming payments
 * causes one refetch, not 50. RLS decides which rows each user hears about.
 */
export function useRealtimeSync(userId: string | null, announcePayments: boolean): LiveStatus {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<LiveStatus>("connecting");

  useEffect(() => {
    if (!userId) return;
    const supabase = getSupabaseBrowserClient();
    const pendingTables = new Set<string>();
    const newPayments: Payment[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;

    function flush() {
      timer = null;
      const keys = new Map<string, QueryKey>();
      for (const table of pendingTables) {
        for (const key of affectedKeys[table] ?? []) keys.set(JSON.stringify(key), key);
      }
      pendingTables.clear();
      for (const key of keys.values()) void queryClient.invalidateQueries({ queryKey: key });

      if (announcePayments && newPayments.length > 0) {
        const [first] = newPayments;
        if (newPayments.length === 1 && first) {
          toast.add({
            title: "New payment",
            description: `${first.tenant_name} · ${formatAmount(first.amount, first.currency)}`,
            type: "info",
          });
        } else {
          const total = newPayments.reduce((sum, payment) => sum + Number(payment.amount), 0);
          toast.add({
            title: `${newPayments.length} new payments`,
            description: `${formatAmount(total, "KES")} waiting for review`,
            type: "info",
          });
        }
        newPayments.length = 0;
      }
    }

    const channel = supabase.channel(`workspace-changes:${userId}`);
    for (const table of Object.keys(affectedKeys)) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, (change) => {
        pendingTables.add(table);
        if (table === "payments" && change.eventType === "INSERT") {
          newPayments.push(change.new as Payment);
        }
        timer ??= setTimeout(flush, FLUSH_AFTER_MS);
      });
    }
    channel.subscribe((state) => {
      if (state === "SUBSCRIBED") setStatus("live");
      else if (state === "CLOSED" || state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
        setStatus("offline");
      }
    });

    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
      setStatus("connecting");
    };
  }, [userId, announcePayments, queryClient]);

  return status;
}
