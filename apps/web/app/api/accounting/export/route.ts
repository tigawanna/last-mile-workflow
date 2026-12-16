import { z } from "zod";

import { exportToAccounting } from "@/lib/accounting/export";
import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/api-auth";

const bodySchema = z.object({ paymentIds: z.array(z.uuid()).min(1).max(500).nullable() });

/** Admin: send verified payments to the accounting webhook. `paymentIds: null` sends all ready. */
export async function POST(request: Request) {
  try {
    const { user, adminClient } = await requireAdmin(request);
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) throw new ApiError(400, "Choose payments to send.");
    return Response.json(await exportToAccounting(adminClient, user.id, parsed.data.paymentIds));
  } catch (error) {
    return apiErrorResponse(error);
  }
}
