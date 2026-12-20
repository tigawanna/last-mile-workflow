import { Elysia } from "elysia";

import { adminGuard } from "@/modules/auth/api-auth";
import { ai, type AiModel } from "@/lib/ai";

/** Models an admin can pick for message reading, and whether the server has a key to call them. */
export const settingsRoutes = new Elysia({ prefix: "/settings" })
  .use(adminGuard)
  .get("/models", async () => {
    let models: AiModel[] = [];
    let catalogError: string | null = null;
    try {
      // Message reading sends screenshots and needs a tool call for the answer.
      models = await ai.listModels({ input: ["image"], tools: true });
    } catch (error) {
      catalogError = error instanceof Error ? error.message : "OpenRouter model list failed.";
    }
    return { keyConfigured: ai.isConfigured(), models, catalogError };
  });
