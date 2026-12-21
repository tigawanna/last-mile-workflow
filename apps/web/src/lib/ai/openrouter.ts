import "server-only";

import { z } from "zod";

/*
 * OpenRouter specifics: where it lives, the key, and its public model catalogue.
 * Internal to `lib/ai`; the rest of the app calls `ai` from `@/lib/ai`.
 */

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

/** Set in server env only. Settings reports whether it is present, never its value. */
export function openRouterApiKey(): string | null {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  return key ? key : null;
}

const catalogEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  architecture: z.object({
    input_modalities: z.array(z.string()).default([]),
    output_modalities: z.array(z.string()).default([]),
  }),
  pricing: z.object({ prompt: z.string(), completion: z.string() }),
  supported_parameters: z.array(z.string()).default([]),
});

export type CatalogModel = {
  id: string;
  name: string;
  inputModalities: string[];
  outputModalities: string[];
  supportsTools: boolean;
  /** USD per million tokens. */
  promptPerMillion: number;
  completionPerMillion: number;
};

const CATALOG_TTL_MS = 60 * 60 * 1000;
let cachedCatalog: { at: number; models: CatalogModel[] } | null = null;

/**
 * Every model OpenRouter lists with usable prices, cached for an hour. The list is
 * public, so no key is needed. Batch-only variants are left out: they answer hours
 * later.
 */
export async function modelCatalog(): Promise<CatalogModel[]> {
  if (cachedCatalog && Date.now() - cachedCatalog.at < CATALOG_TTL_MS) return cachedCatalog.models;

  const response = await fetch(`${OPENROUTER_BASE_URL}/models`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`OpenRouter model list failed (${response.status}).`);
  const body = z.object({ data: z.array(z.unknown()) }).parse(await response.json());

  const models: CatalogModel[] = [];
  for (const entry of body.data) {
    const parsed = catalogEntrySchema.safeParse(entry);
    if (!parsed.success) continue;
    const model = parsed.data;
    const prompt = Number(model.pricing.prompt);
    const completion = Number(model.pricing.completion);
    if (
      model.id.endsWith(":batch") ||
      !Number.isFinite(prompt) ||
      !Number.isFinite(completion) ||
      prompt < 0 ||
      completion < 0
    ) {
      continue;
    }
    models.push({
      id: model.id,
      name: model.name,
      inputModalities: model.architecture.input_modalities,
      outputModalities: model.architecture.output_modalities,
      supportsTools: model.supported_parameters.includes("tools"),
      promptPerMillion: prompt * 1_000_000,
      completionPerMillion: completion * 1_000_000,
    });
  }

  cachedCatalog = { at: Date.now(), models };
  return models;
}

/** USD cost of one call from the model's listed prices, or null when it is not listed. */
export async function estimateCostUsd(
  modelId: string,
  inputTokens: number | null,
  outputTokens: number | null,
): Promise<number | null> {
  if (inputTokens === null && outputTokens === null) return null;
  let models: CatalogModel[];
  try {
    models = await modelCatalog();
  } catch {
    return null;
  }
  const model = models.find((candidate) => candidate.id === modelId);
  if (!model) return null;
  return (
    ((inputTokens ?? 0) * model.promptPerMillion +
      (outputTokens ?? 0) * model.completionPerMillion) /
    1_000_000
  );
}
