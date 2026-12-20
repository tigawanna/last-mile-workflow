import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";

/** The single `workspace_settings` row: model choice, reply templates, accounting webhook. */
export async function getWorkspaceSettings(admin: AdminClient) {
  const { data, error } = await admin.from("workspace_settings").select("*").single();
  if (error) throw new Error(`Could not load workspace settings: ${error.message}`);
  return data;
}

export type ModelRunTotals = { runs: number; failed: number; costUsd: number };

/** Model calls since `since`: how many, how many failed, and what they cost. */
export async function modelRunTotalsSince(
  admin: AdminClient,
  since: Date,
): Promise<ModelRunTotals> {
  // Summed on the server: one month of runs is small, and only the totals leave.
  const { data, error } = await admin
    .from("model_runs")
    .select("outcome, cost_usd")
    .gte("created_at", since.toISOString());
  if (error) throw new Error(`Could not load model runs: ${error.message}`);
  const runs = data ?? [];
  return {
    runs: runs.length,
    failed: runs.filter((run) => run.outcome === "error" || run.outcome === "invalid").length,
    costUsd: runs.reduce((sum, run) => sum + Number(run.cost_usd ?? 0), 0),
  };
}
