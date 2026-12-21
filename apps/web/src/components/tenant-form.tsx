"use client";

import { Button } from "@/components/ui/button";
import type { TenantFormValues } from "@/data-access-layer/tenants/tenants-query-options";
import { useAppForm } from "@/lib/tanstack/form/form";
import { tenantFormSchema } from "@/modules/tenants/tenant-form";

export function TenantForm({
  initialValues,
  submitLabel,
  onSubmit,
  onCancel,
  phoneLocked = false,
}: {
  initialValues: TenantFormValues;
  submitLabel: string;
  onSubmit: (values: TenantFormValues) => Promise<void>;
  onCancel?: () => void;
  phoneLocked?: boolean;
}) {
  const form = useAppForm({
    defaultValues: initialValues,
    validators: { onChange: tenantFormSchema },
    onSubmit: async ({ value }) => {
      await onSubmit(value);
    },
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <form.AppField name="full_name">
        {(field) => <field.TextField label="Full name" required />}
      </form.AppField>
      <form.AppField name="phone">
        {(field) => (
          <field.TextField
            label="WhatsApp number"
            required
            description={
              phoneLocked
                ? "The number the payment came from."
                : "The number they send M-Pesa messages from."
            }
          />
        )}
      </form.AppField>
      <div className="grid gap-4 sm:grid-cols-2">
        <form.AppField name="property_name">
          {(field) => <field.TextField label="Property" />}
        </form.AppField>
        <form.AppField name="unit">{(field) => <field.TextField label="Unit" />}</form.AppField>
        <form.AppField name="monthly_rent">
          {(field) => <field.TextField label="Monthly rent (KES)" />}
        </form.AppField>
        <form.AppField name="rent_start_date">
          {(field) => (
            <field.TextField
              label="Rent start date"
              type="date"
              description="Used for the overall balance."
            />
          )}
        </form.AppField>
      </div>
      <form.AppForm>
        <div className="flex justify-end gap-2">
          {onCancel ? (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
          <form.SubscribeButton label={submitLabel} submittingLabel="Saving…" />
        </div>
      </form.AppForm>
    </form>
  );
}
