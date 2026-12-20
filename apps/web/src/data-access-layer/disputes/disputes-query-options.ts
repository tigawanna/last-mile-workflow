import { keepPreviousData, mutationOptions, queryOptions } from "@tanstack/react-query";

import { api } from "@/data-access-layer/api";
import { unwrap } from "@/lib/elysia/eden";
import { paymentSearchColumns } from "@/data-access-layer/payments/payments-query-options";
import { queryKeys } from "@/data-access-layer/query-keys";
import { clampPage, pageRange, type Page } from "@/lib/pagination";
import { ilikeAny } from "@/lib/supabase/search-filter";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export const disputeFilterValues = ["waiting", "notified", "all"] as const;
export type DisputeFilter = (typeof disputeFilterValues)[number];

export type DisputedPayment = {
  id: string;
  tenant_id: string | null;
  tenant_name: string;
  tenant_phone: string | null;
  unit: string | null;
  property_name: string | null;
  amount: number;
  currency: string;
  transaction_reference: string | null;
  payment_date: string;
  status: "disputed" | "insufficient";
  statement_amount: number | null;
  dispute_notified_at: string | null;
};

const columns =
  "id, tenant_id, tenant_name, tenant_phone, unit, property_name, amount, currency, transaction_reference, payment_date, status, statement_amount, dispute_notified_at";

type Filterable<T> = {
  in(column: "status", values: string[]): T;
  is(column: "dispute_notified_at", value: null): T;
  not(column: "dispute_notified_at", operator: "is", value: null): T;
};

function applyFilter<T extends Filterable<T>>(query: T, filter: DisputeFilter): T {
  if (filter === "waiting") return query.is("dispute_notified_at", null);
  if (filter === "notified") return query.not("dispute_notified_at", "is", null);
  return query;
}

export const disputesQueryOptions = (filter: DisputeFilter, search: string, page: number) =>
  queryOptions({
    queryKey: [...queryKeys.disputes, "list", filter, search, page],
    queryFn: async (): Promise<Page<DisputedPayment>> => {
      const { from, to } = pageRange(page);
      let query = getSupabaseBrowserClient()
        .from("payments")
        .select(columns, { count: "exact" })
        .in("status", ["disputed", "insufficient"]);
      query = applyFilter(query, filter);
      const term = ilikeAny(paymentSearchColumns, search);
      if (term) query = query.or(term);
      const { data, error, count } = await query
        .order("payment_date", { ascending: true })
        .range(from, to)
        // The query only returns these two statuses, which the generated type widens to string.
        .overrideTypes<DisputedPayment[], { merge: false }>();
      if (error) throw new Error(error.message);
      const total = count ?? 0;
      return { rows: data ?? [], total, page: clampPage(page, total) };
    },
    placeholderData: keepPreviousData,
  });

export const disputeCountsQueryOptions = queryOptions({
  queryKey: [...queryKeys.disputes, "counts"],
  queryFn: async (): Promise<Record<DisputeFilter, number>> => {
    const supabase = getSupabaseBrowserClient();
    const counts = await Promise.all(
      disputeFilterValues.map(async (filter) => {
        const base = supabase
          .from("payments")
          .select("id", { count: "exact", head: true })
          .in("status", ["disputed", "insufficient"]);
        const { count, error } = await applyFilter(base, filter);
        if (error) throw new Error(error.message);
        return [filter, count ?? 0] as const;
      }),
    );
    return Object.fromEntries(counts) as Record<DisputeFilter, number>;
  },
});

export type DisputeTemplates = {
  disputed: string;
  insufficient: string;
};

export const disputeTemplatesQueryOptions = queryOptions({
  queryKey: [...queryKeys.workspaceSettings, "dispute-templates"],
  queryFn: async (): Promise<DisputeTemplates> => {
    const { data, error } = await getSupabaseBrowserClient()
      .from("workspace_settings")
      .select("dispute_template, insufficient_template")
      .single();
    if (error) throw new Error(error.message);
    return { disputed: data.dispute_template, insufficient: data.insufficient_template };
  },
});

export type DisputeSendResult = {
  results: Array<{ paymentId: string; status: string; error: string | null }>;
};

export const sendDisputeNoticesMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.disputes, "send"],
  mutationFn: async (input: {
    paymentIds: string[];
    templates: DisputeTemplates;
    saveTemplates: boolean;
  }): Promise<DisputeSendResult> => unwrap(api().messages.dispute.post(input)),
});

export const outboundMessagesForPaymentQueryOptions = (paymentId: string | null) =>
  queryOptions({
    queryKey: [...queryKeys.outboundMessages, "payment", paymentId],
    enabled: paymentId !== null,
    queryFn: async () => {
      const { data, error } = await getSupabaseBrowserClient()
        .from("messages_outbound")
        .select("id, body, status, error, to_phone, created_at")
        .eq("payment_id", paymentId ?? "")
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw new Error(error.message);
      return data;
    },
  });

/** A tenant's own messages from the office (RLS limits them to their own rows). */
export const myOutboundMessagesQueryOptions = queryOptions({
  queryKey: [...queryKeys.outboundMessages, "mine"],
  queryFn: async () => {
    const { data, error } = await getSupabaseBrowserClient()
      .from("messages_outbound")
      .select("id, body, status, created_at, payment_id")
      .order("created_at", { ascending: false })
      .limit(10);
    if (error) throw new Error(error.message);
    return data;
  },
});
