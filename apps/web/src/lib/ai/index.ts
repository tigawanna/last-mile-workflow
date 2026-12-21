import "server-only";

import { HumanMessage, SystemMessage, type AIMessage } from "@langchain/core/messages";
import { ChatOpenAI } from "@langchain/openai";
import type { z } from "zod";

import {
  estimateCostUsd,
  modelCatalog,
  OPENROUTER_BASE_URL,
  openRouterApiKey,
  type CatalogModel,
} from "./openrouter";

/*
 * The one way this app talks to a language model. Callers say which model, what to
 * read and what shape to answer in; LangChain, OpenRouter, keys, retries, token
 * counting and pricing stay in this folder.
 *
 *   const result = await ai.extract({ model, schema, name, system, text, images });
 *   if (result.status === "ok") use(result.data);
 */

export type AiModel = Pick<
  CatalogModel,
  "id" | "name" | "promptPerMillion" | "completionPerMillion"
>;

export type AiImage = { bytes: Uint8Array; mimeType: string };

export type ExtractRequest<Schema extends z.ZodType> = {
  /** Provider model id, e.g. `google/gemini-2.5-flash`. */
  model: string;
  /** The answer's shape. Field descriptions are sent to the model. */
  schema: Schema;
  /** Name of the tool call the model answers through, e.g. `record_mpesa_payment`. */
  name: string;
  /** Instructions. Keep untrusted content out of here and in `text` / `images`. */
  system: string;
  text: string;
  images?: readonly AiImage[];
  maxOutputTokens?: number;
  timeoutMs?: number;
  /** Shown as the app name in the provider's usage dashboard. */
  appTitle?: string;
};

export type AiUsage = {
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  /** From the model's listed prices; null when it is not listed. */
  costUsd: number | null;
  latencyMs: number;
};

export type ExtractResult<T> = AiUsage &
  (
    | { status: "ok"; data: T }
    /** No API key on the server. Nothing was sent. */
    | { status: "not_configured"; error: string }
    /** Network, timeout or provider error. */
    | { status: "call_failed"; error: string }
    /** The model answered, but not in the schema's shape. */
    | { status: "invalid_output"; error: string }
  );

function userMessage(text: string, images: readonly AiImage[]): HumanMessage {
  if (images.length === 0) return new HumanMessage(text);
  return new HumanMessage({
    content: [
      { type: "text", text },
      ...images.map((image) => ({
        type: "image_url" as const,
        image_url: {
          url: `data:${image.mimeType};base64,${Buffer.from(image.bytes).toString("base64")}`,
        },
      })),
    ],
  });
}

/**
 * Ask a model to fill `schema` from `text` (and `images`) through a tool call. Never
 * throws: every outcome, including a failed call, comes back with token use, cost and
 * latency so the caller can log it.
 */
async function extract<Schema extends z.ZodType>(
  request: ExtractRequest<Schema>,
): Promise<ExtractResult<z.infer<Schema>>> {
  const started = Date.now();
  const usage = async (inputTokens: number | null, outputTokens: number | null) => ({
    model: request.model,
    inputTokens,
    outputTokens,
    costUsd: await estimateCostUsd(request.model, inputTokens, outputTokens),
    latencyMs: Date.now() - started,
  });

  const apiKey = openRouterApiKey();
  if (!apiKey) {
    return {
      status: "not_configured",
      error: "OPENROUTER_API_KEY is not set on the server.",
      ...(await usage(null, null)),
    };
  }

  try {
    const model = new ChatOpenAI({
      model: request.model,
      apiKey,
      temperature: 0,
      maxTokens: request.maxOutputTokens ?? 400,
      timeout: request.timeoutMs ?? 30_000,
      maxRetries: 1,
      useResponsesApi: false,
      configuration: {
        baseURL: OPENROUTER_BASE_URL,
        defaultHeaders: request.appTitle ? { "X-Title": request.appTitle } : undefined,
      },
    });
    const chain = model.withStructuredOutput(request.schema, {
      name: request.name,
      method: "functionCalling",
      includeRaw: true,
    });
    const response = await chain.invoke([
      new SystemMessage(request.system),
      userMessage(request.text, request.images ?? []),
    ]);
    const raw = response.raw as AIMessage;
    const used = await usage(
      raw.usage_metadata?.input_tokens ?? null,
      raw.usage_metadata?.output_tokens ?? null,
    );
    const parsed = request.schema.safeParse(response.parsed);
    if (!parsed.success) {
      return {
        status: "invalid_output",
        error: "The model's answer did not match the schema.",
        ...used,
      };
    }
    return { status: "ok", data: parsed.data, ...used };
  } catch (error) {
    return {
      status: "call_failed",
      error: error instanceof Error ? error.message : "Model call failed.",
      ...(await usage(null, null)),
    };
  }
}

/**
 * Models that take every listed input kind and, with `tools`, can answer through a
 * tool call (which `extract` needs). Cheapest first.
 */
async function listModels(
  filter: { input?: readonly string[]; tools?: boolean } = {},
): Promise<AiModel[]> {
  const models = (await modelCatalog()).filter(
    (model) =>
      model.outputModalities.includes("text") &&
      (filter.input ?? []).every((kind) => model.inputModalities.includes(kind)) &&
      (!filter.tools || model.supportsTools),
  );
  return models
    .map(({ id, name, promptPerMillion, completionPerMillion }) => ({
      id,
      name,
      promptPerMillion,
      completionPerMillion,
    }))
    .sort(
      (a, b) =>
        a.promptPerMillion + a.completionPerMillion - (b.promptPerMillion + b.completionPerMillion),
    );
}

export const ai = {
  /** Whether the server has a provider key, so `extract` can run. */
  isConfigured: (): boolean => openRouterApiKey() !== null,
  listModels,
  extract,
};
