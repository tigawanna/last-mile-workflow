import { keepPreviousData, mutationOptions, queryOptions } from "@tanstack/react-query";

import { api } from "@/data-access-layer/api";
import { unwrap } from "@/lib/elysia/eden";
import { queryKeys } from "@/data-access-layer/query-keys";
import { clampPage, pageRange, type Page } from "@/lib/pagination";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type ReadyPayment = {
  id: string;
  tenant_name: string;
  unit: string | null;
  amount: number;
  currency: string;
  transaction_reference: string | null;
  payment_date: string;
  status: string;
};

export const readyToExportQueryOptions = (page: number) =>
  queryOptions({
    queryKey: [...queryKeys.accountingExports, "ready", page],
    queryFn: async (): Promise<Page<ReadyPayment>> => {
      const { from, to } = pageRange(page);
      const { data, error, count } = await getSupabaseBrowserClient()
        .from("payments")
        .select(
          "id, tenant_name, unit, amount, currency, transaction_reference, payment_date, status",
          { count: "exact" },
        )
        .in("status", ["approved", "reconciled"])
        .is("accounting_export_id", null)
        .order("payment_date")
        .range(from, to);
      if (error) throw new Error(error.message);
      const total = count ?? 0;
      return { rows: data ?? [], total, page: clampPage(page, total) };
    },
    placeholderData: keepPreviousData,
  });

export const accountingExportsQueryOptions = queryOptions({
  queryKey: [...queryKeys.accountingExports, "history"],
  queryFn: async () => {
    const { data, error } = await getSupabaseBrowserClient()
      .from("accounting_exports")
      .select("*")
      .order("sent_at", { ascending: false })
      .limit(12);
    if (error) throw new Error(error.message);
    return data;
  },
});

export const accountingDestinationQueryOptions = queryOptions({
  queryKey: [...queryKeys.workspaceSettings, "accounting"],
  queryFn: async () => {
    const [settings, server] = await Promise.all([
      getSupabaseBrowserClient()
        .from("workspace_settings")
        .select("id, accounting_webhook_url")
        .single(),
      unwrap(api().accounting.settings.get()),
    ]);
    if (settings.error) throw new Error(settings.error.message);
    return { ...settings.data, secretConfigured: server.secretConfigured };
  },
});

export const saveAccountingUrlMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.workspaceSettings, "accounting-url"],
  mutationFn: async ({ id, url, userId }: { id: string; url: string | null; userId: string }) => {
    const { error } = await getSupabaseBrowserClient()
      .from("workspace_settings")
      .update({ accounting_webhook_url: url, updated_by: userId })
      .eq("id", id);
    if (error) throw new Error(error.message);
  },
});

export type ExportResult = {
  exportId: string;
  status: "delivered" | "failed";
  paymentCount: number;
  responseStatus: number | null;
  responseBody: string | null;
};

export const exportPaymentsMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.accountingExports, "send"],
  mutationFn: async (paymentIds: string[] | null): Promise<ExportResult> =>
    unwrap(api().accounting.export.post({ paymentIds })),
});

/** Count only, for the overview: verified payments the accounting system has not received. */
export const readyToExportCountQueryOptions = queryOptions({
  queryKey: [...queryKeys.accountingExports, "ready-count"],
  queryFn: async () => {
    const { count, error } = await getSupabaseBrowserClient()
      .from("payments")
      .select("id", { count: "exact", head: true })
      .in("status", ["approved", "reconciled"])
      .is("accounting_export_id", null);
    if (error) throw new Error(error.message);
    return count ?? 0;
  },
});
