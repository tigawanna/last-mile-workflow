import { mutationOptions, queryOptions } from "@tanstack/react-query";

import { api } from "@/data-access-layer/api";
import { unwrap } from "@/lib/elysia/eden";
import { queryKeys } from "@/data-access-layer/query-keys";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type ExtractionModel = {
  id: string;
  name: string;
  promptPerMillion: number;
  completionPerMillion: number;
};

export type ExtractionModelCatalog = {
  keyConfigured: boolean;
  models: ExtractionModel[];
  catalogError: string | null;
};

export type ModelUsage = { since: string; runs: number; failed: number; costUsd: number };

export const workspaceSettingsQueryOptions = queryOptions({
  queryKey: queryKeys.workspaceSettings,
  queryFn: async () => {
    const { data, error } = await getSupabaseBrowserClient()
      .from("workspace_settings")
      .select(
        "id, model_extraction_enabled, model_id, unreadable_reply_enabled, unreadable_reply_template, receipt_reply_enabled, receipt_reply_template, updated_at",
      )
      .single();
    if (error) throw new Error(error.message);
    return data;
  },
});

export const extractionModelsQueryOptions = queryOptions({
  queryKey: queryKeys.extractionModels,
  queryFn: (): Promise<ExtractionModelCatalog> => unwrap(api().settings.models.get()),
  // OpenRouter's list changes rarely; the server caches it for an hour too.
  staleTime: 10 * 60 * 1000,
});

export const modelUsageQueryOptions = queryOptions({
  queryKey: queryKeys.modelUsage,
  queryFn: (): Promise<ModelUsage> => unwrap(api()["model-runs"].summary.get()),
});

export type ModelSettingsInput = {
  id: string;
  userId: string;
  enabled: boolean;
  modelId: string | null;
};

export const updateModelSettingsMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.workspaceSettings, "update"],
  mutationFn: async ({ id, userId, enabled, modelId }: ModelSettingsInput) => {
    const { error } = await getSupabaseBrowserClient()
      .from("workspace_settings")
      .update({ model_extraction_enabled: enabled, model_id: modelId, updated_by: userId })
      .eq("id", id);
    if (error) throw new Error(error.message);
  },
});

export type UnreadableReplySettingsInput = {
  id: string;
  userId: string;
  enabled?: boolean;
  template?: string;
};

export const updateUnreadableReplySettingsMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.workspaceSettings, "unreadable-reply"],
  mutationFn: async ({ id, userId, enabled, template }: UnreadableReplySettingsInput) => {
    const update: {
      updated_by: string;
      unreadable_reply_enabled?: boolean;
      unreadable_reply_template?: string;
    } = { updated_by: userId };
    if (enabled !== undefined) update.unreadable_reply_enabled = enabled;
    if (template !== undefined) update.unreadable_reply_template = template;
    const { error } = await getSupabaseBrowserClient()
      .from("workspace_settings")
      .update(update)
      .eq("id", id);
    if (error) throw new Error(error.message);
  },
});

export type ReceiptReplySettingsInput = {
  id: string;
  userId: string;
  enabled?: boolean;
  template?: string;
};

export const updateReceiptReplySettingsMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.workspaceSettings, "receipt-reply"],
  mutationFn: async ({ id, userId, enabled, template }: ReceiptReplySettingsInput) => {
    const update: {
      updated_by: string;
      receipt_reply_enabled?: boolean;
      receipt_reply_template?: string;
    } = { updated_by: userId };
    if (enabled !== undefined) update.receipt_reply_enabled = enabled;
    if (template !== undefined) update.receipt_reply_template = template;
    const { error } = await getSupabaseBrowserClient()
      .from("workspace_settings")
      .update(update)
      .eq("id", id);
    if (error) throw new Error(error.message);
  },
});
