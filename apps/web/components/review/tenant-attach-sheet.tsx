"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon, UserPlusIcon } from "lucide-react";
import { useState } from "react";

import { TenantForm } from "@/components/tenant-form";
import { TenantSearchList } from "@/components/tenant-search-list";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Tenant } from "@/lib/supabase";
import { queryKeys } from "@/src/data-access-layer/query-keys";
import {
  attachTenantMutationOptions,
  type ReviewItem,
} from "@/src/data-access-layer/review/review-query-options";
import {
  emptyTenantForm,
  saveTenantMutationOptions,
  type TenantFormValues,
} from "@/src/data-access-layer/tenants/tenants-query-options";

/**
 * Identify who sent a payment: pick an existing tenant, or create one. When the sender
 * was auto-created as an unnamed placeholder, "create" names that row instead of
 * inserting a second tenant with the same number.
 */
export function TenantAttachSheet({
  item,
  open,
  onOpenChange,
  onAttached,
}: {
  item: ReviewItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAttached: (tenant: Tenant) => void;
}) {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [rememberPhone, setRememberPhone] = useState(true);
  const senderPhone = item.inbound_message?.from_phone ?? item.tenant_phone ?? "";
  const placeholder = item.tenant && item.tenant.full_name === null ? item.tenant : null;
  // Changing an already-named tenant is a correction: the number stays theirs.
  const senderIdentified = Boolean(item.tenant?.full_name);

  const attach = useMutation(attachTenantMutationOptions);
  const saveTenant = useMutation(saveTenantMutationOptions);
  const error = attach.error ?? saveTenant.error;

  async function finish(tenant: Tenant) {
    await attach.mutateAsync({
      paymentId: item.id,
      tenantId: tenant.id,
      rememberPhone: !senderIdentified && rememberPhone && tenant.phone_e164 !== senderPhone,
    });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.payments }),
      queryClient.invalidateQueries({ queryKey: queryKeys.tenants }),
    ]);
    onAttached(tenant);
    setCreating(false);
    onOpenChange(false);
  }

  async function createTenant(values: TenantFormValues) {
    try {
      const tenant = await saveTenant.mutateAsync({ id: placeholder?.id ?? null, values });
      await finish(tenant);
    } catch {
      // Rendered from saveTenant.error / attach.error.
    }
  }

  const initialValues: TenantFormValues = {
    ...emptyTenantForm(senderPhone),
    full_name: item.inbound_message?.from_name ?? placeholder?.whatsapp_name ?? "",
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setCreating(false);
          attach.reset();
          saveTenant.reset();
        }
        onOpenChange(next);
      }}
    >
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle>{creating ? "New tenant" : "Who sent this?"}</SheetTitle>
          <SheetDescription>
            Payment from{" "}
            <span className="font-medium tabular-nums">{senderPhone || "an unknown number"}</span>
            {item.inbound_message?.from_name
              ? ` (WhatsApp name “${item.inbound_message.from_name}”)`
              : ""}
            .
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
          {error ? (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{error.message}</AlertDescription>
            </Alert>
          ) : null}

          {creating ? (
            <TenantForm
              initialValues={initialValues}
              submitLabel={placeholder ? "Save and attach" : "Create and attach"}
              phoneLocked
              onSubmit={createTenant}
              onCancel={() => setCreating(false)}
            />
          ) : (
            <>
              <TenantSearchList
                autoFocus
                selectedId={item.tenant_id}
                onSelect={(tenant) => void finish(tenant).catch(() => undefined)}
                emptyAction={
                  <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
                    <UserPlusIcon data-icon="inline-start" />
                    Create tenant
                  </Button>
                }
              />
              {senderIdentified ? null : (
                <div className="flex items-start gap-2">
                  <Checkbox
                    id="remember-phone"
                    checked={rememberPhone}
                    onCheckedChange={(checked) => setRememberPhone(checked === true)}
                  />
                  <Label htmlFor="remember-phone" className="leading-snug font-normal">
                    If I pick someone with a different number, treat future messages from{" "}
                    {senderPhone || "this number"} as theirs (e.g. a relative paying for them).
                  </Label>
                </div>
              )}
              <Button variant="outline" onClick={() => setCreating(true)}>
                <UserPlusIcon data-icon="inline-start" />
                {placeholder ? "Not listed: add as a new tenant" : "Create a new tenant"}
              </Button>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
