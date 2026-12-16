import { z } from "zod";

import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/api-auth";
import { applyStatement, periodStart } from "@/lib/reconciliation/run";

const bodySchema = z.object({
  period: z.string(),
  filePath: z.string().min(1),
  fileName: z.string().min(1),
});

/** Apply a previewed statement. Re-reads the stored file rather than trusting a client list. */
export async function POST(request: Request) {
  try {
    const { adminClient } = await requireAdmin(request);
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) throw new ApiError(400, "Preview the statement first.");
    const { period, filePath, fileName } = parsed.data;
    const run = await applyStatement(
      request,
      adminClient,
      periodStart(period.slice(0, 7)),
      filePath,
      fileName,
    );
    return Response.json({ run });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
