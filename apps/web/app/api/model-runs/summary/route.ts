import { ApiError, apiErrorResponse, requireStaff } from "@/lib/api-auth";

/** This calendar month's model calls: how many, how many failed, and what they cost. */
export async function GET(request: Request) {
  try {
    const { adminClient } = await requireStaff(request);
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    // Summed on the server: one month of runs is small, and only the totals leave.
    const { data, error } = await adminClient
      .from("model_runs")
      .select("outcome, cost_usd")
      .gte("created_at", monthStart.toISOString());
    if (error) throw new ApiError(500, `Could not load model runs: ${error.message}`);

    const runs = data ?? [];
    return Response.json({
      since: monthStart.toISOString(),
      runs: runs.length,
      failed: runs.filter((run) => run.outcome === "error" || run.outcome === "invalid").length,
      costUsd: runs.reduce((sum, run) => sum + Number(run.cost_usd ?? 0), 0),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
