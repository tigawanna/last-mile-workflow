import { apiErrorResponse, requireAdmin } from "@/lib/api-auth";
import { listExtractionModels, openRouterApiKey } from "@/lib/openrouter";

/** Models an admin can pick for message reading, and whether the server has a key to call them. */
export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    let models: Awaited<ReturnType<typeof listExtractionModels>> = [];
    let catalogError: string | null = null;
    try {
      models = await listExtractionModels();
    } catch (error) {
      catalogError = error instanceof Error ? error.message : "OpenRouter model list failed.";
    }
    return Response.json({ keyConfigured: openRouterApiKey() !== null, models, catalogError });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
