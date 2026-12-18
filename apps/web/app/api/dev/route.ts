import { z } from "zod";

import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/api-auth";
import {
  addPaymentHistory,
  addSampleTenants,
  clearSimulatedData,
  requireDevTools,
  simulateIncomingMessage,
} from "@/lib/dev/demo-data";
import { messageMixKeys } from "@/lib/dev/message-mix";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("simulate"), include: z.array(z.enum(messageMixKeys)) }),
  z.object({ action: z.literal("add-tenants"), count: z.number().int().min(1).max(200) }),
  z.object({ action: z.literal("add-history"), months: z.number().int().min(1).max(12) }),
  z.object({ action: z.literal("clear") }),
]);

/** Demo data actions for the dev tools sheet. Dev builds only, admins only. */
export async function POST(request: Request) {
  try {
    requireDevTools();
    const { user, adminClient } = await requireAdmin(request);
    const parsed = actionSchema.safeParse(await request.json());
    if (!parsed.success) throw new ApiError(400, "Unknown demo action.");
    const input = parsed.data;

    switch (input.action) {
      case "simulate":
        return Response.json(await simulateIncomingMessage(adminClient, input.include));
      case "add-tenants":
        return Response.json({ added: await addSampleTenants(adminClient, input.count) });
      case "add-history":
        return Response.json({
          added: await addPaymentHistory(adminClient, input.months, user.id),
        });
      case "clear":
        return Response.json(await clearSimulatedData(adminClient));
    }
  } catch (error) {
    return apiErrorResponse(error);
  }
}
