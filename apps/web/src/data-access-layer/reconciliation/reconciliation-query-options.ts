import { mutationOptions, queryOptions } from "@tanstack/react-query";

import { getSupabaseBrowserClient } from "@/lib/supabase";
import { authHeaders, postJson } from "@/src/data-access-layer/api";
import { queryKeys } from "@/src/data-access-layer/query-keys";

export type PlanOutcome =
  | "reconcile"
  | "reconcile_unverified"
  | "clear_dispute"
  | "identify_first"
  | "dispute";

export type PreviewPayment = {
  id: string;
  tenant_name: string;
  tenant_phone: string | null;
  unit: string | null;
  amount: number;
  currency: string;
  transaction_reference: string | null;
  payment_date: string;
  status: string;
};

export type ReconciliationPreview = {
  period: string;
  filePath: string;
  fileName: string;
  rowCount: number;
  codeCount: number;
  groups: Record<PlanOutcome, PreviewPayment[]>;
  unclaimed: Array<{ code: string; line: string }>;
};

export const reconciliationRunsQueryOptions = queryOptions({
  queryKey: queryKeys.reconciliationRuns,
  queryFn: async () => {
    const { data, error } = await getSupabaseBrowserClient()
      .from("reconciliation_runs")
      .select("*")
      .order("run_at", { ascending: false })
      .limit(12);
    if (error) throw new Error(error.message);
    return data;
  },
});

export const previewStatementMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.reconciliationRuns, "preview"],
  mutationFn: async ({ file, period }: { file: File; period: string }) => {
    const form = new FormData();
    form.set("file", file);
    form.set("period", period);
    // Let the browser set the multipart boundary: drop the JSON content type.
    const { "Content-Type": _json, ...headers } = await authHeaders();
    const response = await fetch("/api/reconciliation/preview", {
      method: "POST",
      headers,
      body: form,
    });
    const result = (await response.json()) as ReconciliationPreview & { error?: string };
    if (!response.ok) throw new Error(result.error ?? `Preview failed (${response.status}).`);
    return result;
  },
});

export const applyStatementMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.reconciliationRuns, "apply"],
  mutationFn: (input: { period: string; filePath: string; fileName: string }) =>
    postJson<{ run: { id: string; matched_count: number; disputed_count: number } }>(
      "/api/reconciliation/apply",
      input,
    ),
});

/** Demo tools: download a synthetic statement for the month. */
export async function downloadSampleStatement(period: string, format: "xlsx" | "csv") {
  const response = await fetch(`/api/dev/statement?period=${period}&format=${format}`, {
    headers: await authHeaders(),
  });
  if (!response.ok) {
    const result = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(result.error ?? `Download failed (${response.status}).`);
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `sample-statement-${period}.${format}`;
  link.click();
  URL.revokeObjectURL(url);
}
