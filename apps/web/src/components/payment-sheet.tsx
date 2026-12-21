"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon } from "lucide-react";

import { PaymentForm } from "@/components/payment-form";
import { PaymentMedia } from "@/components/payment-media";
import { ReviewHistory } from "@/components/review/review-history";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { savePaymentMutationOptions } from "@/data-access-layer/payments/payments-query-options";
import { queryKeys } from "@/data-access-layer/query-keys";
import { paymentMethodValues, type PaymentFormValues } from "@/modules/payments/payment-form";
import type { Payment } from "@/types/database";

/** `payment` undefined = closed, null = create, a row = edit. */
export function PaymentSheet({
  payment,
  onClose,
}: {
  payment: Payment | null | undefined;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const savePayment = useMutation({
    ...savePaymentMutationOptions,
    onSuccess: async () => {
      onClose();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.payments }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]);
    },
  });

  const open = payment !== undefined;
  const editing = payment ?? null;

  async function submit(values: PaymentFormValues) {
    try {
      await savePayment.mutateAsync({ id: editing?.id ?? null, values });
    } catch {
      // savePayment.error renders above the form.
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          savePayment.reset();
          onClose();
        }
      }}
    >
      <SheetContent side="right" className="w-full gap-0 sm:max-w-xl">
        <SheetHeader className="border-b">
          <SheetTitle>{editing ? "Edit payment" : "New payment"}</SheetTitle>
          <SheetDescription>
            {editing
              ? `Captured ${new Date(editing.created_at).toLocaleString()}`
              : "Record a payment that arrived outside the WhatsApp channel."}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pt-4">
          {editing?.original_media_path ? (
            <div className="flex items-center gap-3 rounded-lg border p-3">
              <PaymentMedia path={editing.original_media_path} label={editing.tenant_name} />
              <div className="min-w-0 text-sm">
                <p className="font-medium">Original proof</p>
                <p className="truncate font-mono text-xs text-muted-foreground">
                  {editing.original_media_path}
                </p>
              </div>
            </div>
          ) : null}
          {editing ? (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Review history</h3>
              <ReviewHistory paymentId={editing.id} />
            </section>
          ) : null}
          {savePayment.error ? (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{savePayment.error.message}</AlertDescription>
            </Alert>
          ) : null}
          {open ? (
            <PaymentForm
              key={editing?.id ?? "create"}
              submitLabel={editing ? "Save changes" : "Create payment"}
              initialValues={editing ? paymentToFormValues(editing) : undefined}
              onSubmit={submit}
              onCancel={onClose}
            />
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function paymentToFormValues(payment: Payment): PaymentFormValues {
  return {
    tenant_name: payment.tenant_name,
    tenant_phone: payment.tenant_phone ?? "",
    property_name: payment.property_name ?? "",
    unit: payment.unit ?? "",
    amount: payment.amount,
    currency: payment.currency,
    payment_method: oneOf(paymentMethodValues, payment.payment_method, "other"),
    transaction_reference: payment.transaction_reference ?? "",
    payment_date: payment.payment_date,
    rent_period: payment.rent_period ?? "",
    original_media_path: payment.original_media_path ?? "",
    notes: payment.notes ?? "",
  };
}

function oneOf<T extends string>(values: readonly T[], value: string, fallback: T): T {
  return (values as readonly string[]).includes(value) ? (value as T) : fallback;
}
