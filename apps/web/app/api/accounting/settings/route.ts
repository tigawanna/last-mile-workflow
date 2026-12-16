import { apiErrorResponse, requireAdmin } from "@/lib/api-auth";
import { accountingSecret } from "@/lib/accounting/signature";

/** Whether the signing secret is set. Its value never leaves the server. */
export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    return Response.json({ secretConfigured: accountingSecret() !== null });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
