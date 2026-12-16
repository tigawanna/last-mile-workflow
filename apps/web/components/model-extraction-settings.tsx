"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon, KeyRoundIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { queryKeys } from "@/src/data-access-layer/query-keys";
import {
  extractionModelsQueryOptions,
  modelUsageQueryOptions,
  updateModelSettingsMutationOptions,
  workspaceSettingsQueryOptions,
  type ExtractionModel,
  type ModelUsage,
} from "@/src/data-access-layer/settings/settings-query-options";

// Rough size of one call: the instructions plus a forwarded SMS, or a phone screenshot.
const TYPICAL_INPUT_TOKENS = 1_000;
const TYPICAL_OUTPUT_TOKENS = 150;

function usd(value: number): string {
  if (value === 0) return "$0";
  if (value < 0.01) return `$${value.toFixed(5)}`;
  return `$${value.toFixed(2)}`;
}

function typicalCallCost(model: ExtractionModel): number {
  return (
    (TYPICAL_INPUT_TOKENS * model.promptPerMillion +
      TYPICAL_OUTPUT_TOKENS * model.completionPerMillion) /
    1_000_000
  );
}

function priceLine(model: ExtractionModel): string {
  return `${usd(model.promptPerMillion)} in · ${usd(model.completionPerMillion)} out per million tokens`;
}

/** "gemini flash" finds "Google: Gemini 3 Flash": every word, in any order, name or id. */
function matchesEveryWord(model: ExtractionModel, query: string): boolean {
  const haystack = `${model.name} ${model.id}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

function modelDescription(
  selected: ExtractionModel | null,
  savedId: string | null,
  available: number,
): string {
  if (selected) {
    return `${priceLine(selected)}. About ${usd(typicalCallCost(selected))} per message (${TYPICAL_INPUT_TOKENS.toLocaleString()} tokens in, ${TYPICAL_OUTPUT_TOKENS} out).`;
  }
  if (savedId) {
    return `${savedId} is no longer in OpenRouter's list of models that read images. Pick another.`;
  }
  return `${available} models that read images and answer through a tool call, cheapest first.`;
}

function usageLine(usage: ModelUsage | undefined, error: Error | null): string {
  if (usage) {
    const calls = `${usage.runs.toLocaleString()} model ${usage.runs === 1 ? "call" : "calls"}`;
    return `This month: ${calls}, ${usage.failed} failed, ${usd(usage.costUsd)} at listed prices.`;
  }
  if (error) return `This month's usage could not be loaded: ${error.message}`;
  return "Loading this month's usage…";
}

/**
 * Admin switch for reading messages with a model when the paybill pattern cannot. Each
 * call costs money, so the card shows the price, a per-message estimate and this
 * month's actual spend next to the switch.
 */
export function ModelExtractionSettings({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery(workspaceSettingsQueryOptions);
  const catalogQuery = useQuery(extractionModelsQueryOptions);
  const usageQuery = useQuery(modelUsageQueryOptions);
  const update = useMutation({
    ...updateModelSettingsMutationOptions,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.workspaceSettings }),
    onError: (error) =>
      toast.add({ title: "Setting not saved", description: error.message, type: "error" }),
  });

  const settings = settingsQuery.data;
  const catalog = catalogQuery.data;
  const models = catalog?.models ?? [];
  const selected = models.find((model) => model.id === settings?.model_id) ?? null;
  const usage = usageQuery.data;

  function save(enabled: boolean, modelId: string | null) {
    if (!settings) return;
    update.mutate({ id: settings.id, userId, enabled, modelId });
  }

  let body: React.ReactNode;
  if (settingsQuery.isPending || catalogQuery.isPending) {
    body = <Skeleton className="h-28 w-full" />;
  } else if (settingsQuery.error || catalogQuery.error || !settings || !catalog) {
    body = (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertDescription>
          Model settings could not be loaded:{" "}
          {(settingsQuery.error ?? catalogQuery.error)?.message ?? "no settings row"}
        </AlertDescription>
      </Alert>
    );
  } else {
    const canEnable = catalog.keyConfigured && settings.model_id !== null;
    body = (
      <div className="flex flex-col gap-5">
        {catalog.keyConfigured ? null : (
          <Alert>
            <KeyRoundIcon />
            <AlertTitle>No OpenRouter key on the server</AlertTitle>
            <AlertDescription>
              Add <code className="font-mono">OPENROUTER_API_KEY</code> to{" "}
              <code className="font-mono">apps/web/.env</code> and restart the app. Set a spending
              limit on the key in OpenRouter (a few dollars is plenty) so a fault cannot run up a
              bill.
            </AlertDescription>
          </Alert>
        )}
        {catalog.catalogError ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>
              The model list could not be loaded: {catalog.catalogError}
            </AlertDescription>
          </Alert>
        ) : null}

        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="model-extraction-enabled">Read messages with a model</FieldLabel>
            <FieldDescription>
              Used only when the paybill pattern cannot read a message: screenshots, Buy Goods and
              Send Money texts. Every payment it reads goes to review.
            </FieldDescription>
          </FieldContent>
          <Switch
            id="model-extraction-enabled"
            checked={settings.model_extraction_enabled}
            disabled={!canEnable || update.isPending}
            onCheckedChange={(checked: boolean) => save(checked, settings.model_id)}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="model-extraction-model">Model</FieldLabel>
          <Combobox
            items={models}
            value={selected}
            itemToStringLabel={(model: ExtractionModel) => model.name}
            isItemEqualToValue={(a: ExtractionModel, b: ExtractionModel) => a.id === b.id}
            filter={matchesEveryWord}
            onValueChange={(model: ExtractionModel | null) => {
              if (model) save(settings.model_extraction_enabled, model.id);
            }}
            disabled={update.isPending}
          >
            <ComboboxInput
              id="model-extraction-model"
              placeholder={
                settings.model_id && !selected
                  ? settings.model_id
                  : "Search models that read images"
              }
            />
            <ComboboxContent>
              <ComboboxEmpty>No model matches.</ComboboxEmpty>
              <ComboboxList>
                {(model: ExtractionModel) => (
                  <ComboboxItem key={model.id} value={model}>
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate">{model.name}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {model.id} · {priceLine(model)}
                      </span>
                    </div>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          <FieldDescription>
            {modelDescription(selected, settings.model_id, models.length)}
          </FieldDescription>
        </Field>

        <p className="text-sm text-muted-foreground">{usageLine(usage, usageQuery.error)}</p>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Model reading</CardTitle>
        <CardDescription>
          Messages the paybill pattern cannot read are sent to a model through OpenRouter. Paid per
          call; off until you turn it on.
        </CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
