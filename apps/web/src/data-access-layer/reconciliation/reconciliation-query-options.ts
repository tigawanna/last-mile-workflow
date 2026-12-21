import { mutationOptions, queryOptions } from "@tanstack/react-query";

import { api } from "@/data-access-layer/api";
import { unwrap, unwrapBlob } from "@/lib/elysia/eden";
import { queryKeys } from "@/data-access-layer/query-keys";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type PlanOutcome =
  | "reconcile"
  | "reconcile_unverified"
  | "clear_dispute"
  | "amount_mismatch"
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
  /** What the bank statement shows for this code; null when the code is not on it. */
  statement_amount: number | null;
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
  mutationFn: async ({
    file,
    period,
  }: {
    file: File;
    period: string;
  }): Promise<ReconciliationPreview> => unwrap(api().reconciliation.preview.post({ file, period })),
});

export const applyStatementMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.reconciliationRuns, "apply"],
  mutationFn: async (input: {
    period: string;
    filePath: string;
    fileName: string;
  }): Promise<{
    run: { id: string; matched_count: number; disputed_count: number; insufficient_count: number };
  }> => unwrap(api().reconciliation.apply.post(input)),
});

/** Demo tools: download a synthetic statement for the month. */
export async function downloadSampleStatement(period: string, format: "xlsx" | "csv") {
  const blob = await unwrapBlob(api().dev.statement.get({ query: { period, format } }));
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `sample-statement-${period}.${format}`;
  link.click();
  URL.revokeObjectURL(url);
}
