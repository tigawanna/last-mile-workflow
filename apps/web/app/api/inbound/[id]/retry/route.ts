import { apiErrorResponse, requireStaff } from "@/lib/api-auth";
import { processInboundMessage } from "@/lib/capture/process";

export async function POST(request: Request, context: RouteContext<"/api/inbound/[id]/retry">) {
  try {
    const { adminClient } = await requireStaff(request);
    const { id } = await context.params;
    const result = await processInboundMessage(adminClient, id);
    return Response.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
