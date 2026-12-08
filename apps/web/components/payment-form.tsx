"use client";

import { Button } from "@/components/ui/button";
import { useAppForm } from "@/lib/form";
import {
  emptyPaymentForm,
  paymentFormSchema,
  type PaymentFormValues,
} from "@/lib/payment-form";
import { paymentMethods, paymentStatuses } from "@/lib/supabase";

export function PaymentForm({
  initialValues,
  onSubmit,
  onCancel,
  submitLabel = "Create payment",
  title = "Create payment",
}: {
  initialValues?: PaymentFormValues;
  onSubmit: (values: PaymentFormValues) => Promise<void>;
  onCancel: () => void;
  submitLabel?: string;
  title?: string;
}) {
  const form = useAppForm({
    defaultValues: initialValues ?? emptyPaymentForm(),
    validators: {
      onChange: paymentFormSchema,
    },
    onSubmit: async ({ value }) => {
      await onSubmit(value);
    },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">
          Enter verified payment details. Original proof can be attached later.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <form.AppField name="tenant_name">
          {(field) => <field.TextField label="Tenant name" required />}
        </form.AppField>
        <form.AppField name="tenant_phone">
          {(field) => (
            <field.TextField label="Tenant phone" autoComplete="tel" />
          )}
        </form.AppField>
        <form.AppField name="property_name">
          {(field) => <field.TextField label="Property" />}
        </form.AppField>
        <form.AppField name="unit">
          {(field) => <field.TextField label="Unit" />}
        </form.AppField>
        <form.AppField name="amount">
          {(field) => <field.NumberField label="Amount" required min={0} />}
        </form.AppField>
        <form.AppField name="currency">
          {(field) => (
            <field.TextField
              label="Currency"
              required
              maxLength={3}
              minLength={3}
            />
          )}
        </form.AppField>
        <form.AppField name="payment_method">
          {(field) => (
            <field.SelectField
              label="Payment method"
              required
              options={paymentMethods.map((method) => ({
                value: method.value,
                label: method.label,
              }))}
            />
          )}
        </form.AppField>
        <form.AppField name="status">
          {(field) => (
            <field.SelectField
              label="Status"
              required
              options={paymentStatuses.map((status) => ({
                value: status.value,
                label: status.label,
              }))}
            />
          )}
        </form.AppField>
        <form.AppField name="transaction_reference">
          {(field) => <field.TextField label="Transaction reference" />}
        </form.AppField>
        <form.AppField name="payment_date">
          {(field) => (
            <field.TextField label="Payment date" type="date" required />
          )}
        </form.AppField>
        <form.AppField name="rent_period">
          {(field) => <field.TextField label="Rent period" type="date" />}
        </form.AppField>
      </div>

      <form.AppField name="original_media_path">
        {(field) => (
          <field.TextField
            label="Original proof URL / storage path"
            description="Public URL, Supabase Storage object path, or uploaded proof reference."
            maxLength={2000}
          />
        )}
      </form.AppField>

      <form.AppField name="notes">
        {(field) => <field.TextAreaField label="Notes" />}
      </form.AppField>

      <form.AppForm>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <form.SubscribeButton label={submitLabel} submittingLabel="Saving…" />
        </div>
      </form.AppForm>
    </form>
  );
}
