import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/api-auth";
import { requireDevTools } from "@/lib/dev/demo-data";
import { buildSampleStatement, statementCsv, statementXlsx } from "@/lib/dev/sample-statement";

/** Demo tools: a synthetic bank statement for `?period=YYYY-MM`, as `?format=xlsx|csv`. */
export async function GET(request: Request) {
  try {
    requireDevTools();
    const { adminClient } = await requireAdmin(request);
    const params = new URL(request.url).searchParams;
    const period = params.get("period") ?? "";
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new ApiError(400, "period must be YYYY-MM.");
    const format = params.get("format") === "csv" ? "csv" : "xlsx";

    const { rows } = await buildSampleStatement(adminClient, period);
    const fileName = `sample-statement-${period}.${format}`;
    const headers = { "Content-Disposition": `attachment; filename="${fileName}"` };
    if (format === "csv") {
      return new Response(statementCsv(rows), {
        headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" },
      });
    }
    return new Response(new Uint8Array(await statementXlsx(rows)), {
      headers: {
        ...headers,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
