"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon } from "lucide-react";
import { z } from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  manualPaymentMutationOptions,
  type ProcessingResult,
} from "@/data-access-layer/inbound/inbound-query-options";
import { queryKeys } from "@/data-access-layer/query-keys";
import { guessPaymentFields } from "@/modules/capture/mpesa";
import { useAppForm } from "@/lib/tanstack/form/form";
import { paymentMethodValues } from "@/modules/payments/payment-form";
import { formatPaymentMethod } from "@/modules/payments/payment-views";
import type { InboundMessage } from "@/types/database";

const manualPaymentFormSchema = z.object({
  amount: z.number().positive("Enter the amount paid."),
  transaction_reference: z.string().trim().max(300),
  payment_date: z.iso.date("Enter the payment date."),
  payment_method: z.enum(paymentMethodValues),
});

type ManualPaymentFormValues = z.infer<typeof manualPaymentFormSchema>;

const methodOptions = paymentMethodValues.map((value) => ({
  value,
  label: formatPaymentMethod(value),
}));

/**
 * The fallback when the system cannot read a message: a person types the payment in.
 * Prefilled with whatever looks like a code, an amount and a date in the text.
 */
export function ManualPaymentForm({
  message,
  onSaved,
  onCancel,
}: {
  message: InboundMessage;
  onSaved: (result: ProcessingResult) => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const save = useMutation({
    ...manualPaymentMutationOptions,
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.inbound }),
        queryClient.invalidateQueries({ queryKey: queryKeys.payments }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tenants }),
      ]);
      onSaved(result);
    },
  });

  const guess = guessPaymentFields(message.body);
  const defaultValues: ManualPaymentFormValues = {
    amount: guess.amount ?? 0,
    transaction_reference: guess.transactionCode ?? "",
    payment_date: guess.paymentDate ?? message.received_at.slice(0, 10),
    payment_method: "m_pesa_confirmation",
  };

  const form = useAppForm({
    defaultValues,
    validators: { onChange: manualPaymentFormSchema },
    onSubmit: async ({ value }) => {
      try {
        await save.mutateAsync({
          messageId: message.id,
          amount: value.amount,
          transaction_reference: value.transaction_reference.trim() || null,
          payment_date: value.payment_date,
          payment_method: value.payment_method,
        });
      } catch {
        // save.error renders below.
      }
    },
  });

  return (
    <form
      className="flex flex-col gap-4 rounded-lg border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">Enter the payment by hand</h3>
        <p className="text-sm text-muted-foreground">
          Copy the values from the message above. Anything that looked like a code, amount or date
          is filled in already; check each one. The payment goes to the review queue like any other.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <form.AppField name="amount">
          {(field) => <field.NumberField label="Amount (KES)" required min={0} />}
        </form.AppField>
        <form.AppField name="transaction_reference">
          {(field) => (
            <field.TextField
              label="M-Pesa or bank code"
              description="Leave empty if the message has none."
            />
          )}
        </form.AppField>
        <form.AppField name="payment_date">
          {(field) => <field.TextField label="Payment date" type="date" required />}
        </form.AppField>
        <form.AppField name="payment_method">
          {(field) => <field.SelectField label="Method" required options={methodOptions} />}
        </form.AppField>
      </div>
      {save.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{save.error.message}</AlertDescription>
        </Alert>
      ) : null}
      <form.AppForm>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <form.SubscribeButton label="Save payment" submittingLabel="Saving…" />
        </div>
      </form.AppForm>
    </form>
  );
}
