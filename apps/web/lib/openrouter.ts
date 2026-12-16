import "server-only";

import { z } from "zod";

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

/** Set in server env only. The settings screen reports whether it is present, never its value. */
export function openRouterApiKey(): string | null {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  return key ? key : null;
}

const openRouterModelSchema = z.object({
  id: z.string(),
  name: z.string(),
  context_length: z.number().nullable().optional(),
  architecture: z.object({
    input_modalities: z.array(z.string()).default([]),
    output_modalities: z.array(z.string()).default([]),
  }),
  pricing: z.object({ prompt: z.string(), completion: z.string() }),
  supported_parameters: z.array(z.string()).default([]),
});

export type ExtractionModel = {
  id: string;
  name: string;
  /** USD per million tokens. */
  promptPerMillion: number;
  completionPerMillion: number;
};

const MODELS_TTL_MS = 60 * 60 * 1000;
let cachedModels: { at: number; models: ExtractionModel[] } | null = null;

/**
 * Models that can read a screenshot and answer through a tool call, cheapest first.
 * OpenRouter's model list is public, so no key is needed to fetch it. Batch-only
 * variants are left out: they answer hours later, and a capture should not wait.
 */
export async function listExtractionModels(): Promise<ExtractionModel[]> {
  if (cachedModels && Date.now() - cachedModels.at < MODELS_TTL_MS) return cachedModels.models;

  const response = await fetch(`${OPENROUTER_BASE_URL}/models`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`OpenRouter model list failed (${response.status}).`);
  const body = z.object({ data: z.array(z.unknown()) }).parse(await response.json());

  const models: ExtractionModel[] = [];
  for (const entry of body.data) {
    const parsed = openRouterModelSchema.safeParse(entry);
    if (!parsed.success) continue;
    const model = parsed.data;
    const prompt = Number(model.pricing.prompt);
    const completion = Number(model.pricing.completion);
    if (
      model.id.endsWith(":batch") ||
      !model.architecture.input_modalities.includes("image") ||
      !model.architecture.output_modalities.includes("text") ||
      !model.supported_parameters.includes("tools") ||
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
      promptPerMillion: prompt * 1_000_000,
      completionPerMillion: completion * 1_000_000,
    });
  }

  models.sort(
    (a, b) =>
      a.promptPerMillion + a.completionPerMillion - (b.promptPerMillion + b.completionPerMillion),
  );
  cachedModels = { at: Date.now(), models };
  return models;
}

/** USD cost of one call from the model's listed prices, or null when the model is not listed. */
export async function estimateCostUsd(
  modelId: string,
  inputTokens: number | null,
  outputTokens: number | null,
): Promise<number | null> {
  if (inputTokens === null && outputTokens === null) return null;
  let models: ExtractionModel[];
  try {
    models = await listExtractionModels();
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
