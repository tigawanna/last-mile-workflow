"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { AppShell } from "@/components/app-shell";
import { PaymentForm } from "@/components/payment-form";
import { PaymentMedia } from "@/components/payment-media";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCurrentProfile } from "@/hooks/use-current-profile";
import type { PaymentFormValues } from "@/lib/payment-form";
import { paymentMethodValues, paymentStatusValues } from "@/lib/payment-form";
import { queryKeys } from "@/src/data-access-layer/query-keys";
import {
  deletePaymentMutationOptions,
  paymentsQueryOptions,
  savePaymentMutationOptions,
} from "@/src/data-access-layer/payments/payments-query-options";
import type { Payment } from "@/lib/supabase";

export default function PaymentsPage() {
  return <Payments />;
}

function Payments() {
  const queryClient = useQueryClient();
  const { isAdmin } = useCurrentProfile();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const paymentsQuery = useQuery(paymentsQueryOptions);

  const invalidatePaymentQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.payments }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
    ]);
  };

  const savePayment = useMutation({
    ...savePaymentMutationOptions,
    onSuccess: async () => {
      setFormOpen(false);
      setEditingId(null);
      await invalidatePaymentQueries();
    },
  });

  const deletePayment = useMutation({
    ...deletePaymentMutationOptions,
    onSuccess: invalidatePaymentQueries,
  });

  const payments = paymentsQuery.data ?? [];
  const editingPayment = editingId
    ? payments.find((payment) => payment.id === editingId)
    : undefined;
  const errorMessage =
    paymentsQuery.error instanceof Error
      ? paymentsQuery.error.message
      : deletePayment.error instanceof Error
        ? deletePayment.error.message
        : null;

  function startCreate() {
    savePayment.reset();
    setEditingId(null);
    setFormOpen(true);
  }

  function startEdit(payment: Payment) {
    savePayment.reset();
    setEditingId(payment.id);
    setFormOpen(true);
  }

  function cancelForm() {
    savePayment.reset();
    setFormOpen(false);
    setEditingId(null);
  }

  async function submitPayment(values: PaymentFormValues) {
    try {
      await savePayment.mutateAsync({ id: editingId, values });
    } catch {
      // `savePayment.error` renders the Supabase error below.
    }
  }

  async function removePayment(payment: Payment) {
    const confirmed = window.confirm(
      `Delete payment for ${payment.tenant_name}?`,
    );
    if (!confirmed) return;
    try {
      await deletePayment.mutateAsync(payment.id);
    } catch {
      // `deletePayment.error` renders below.
    }
  }

  return (
    <AppShell
      title="Payments"
      description="Payment records, corrections, and review status"
      actions={
        <Button onClick={formOpen ? cancelForm : startCreate}>
          {formOpen ? null : <PlusIcon />}
          {formOpen ? "Close" : "New payment"}
        </Button>
      }
    >
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">
          {payments.length} record{payments.length === 1 ? "" : "s"} received
        </p>

        {errorMessage ? <ErrorMessage message={errorMessage} /> : null}

        {formOpen ? (
          <Card>
            <CardContent className="pt-6">
              <PaymentForm
                key={editingId ?? "create"}
                title={editingId ? "Edit payment" : "Create payment"}
                submitLabel={editingId ? "Save changes" : "Create payment"}
                initialValues={
                  editingPayment
                    ? paymentToFormValues(editingPayment)
                    : undefined
                }
                onSubmit={submitPayment}
                onCancel={cancelForm}
              />
              {savePayment.error instanceof Error ? (
                <ErrorMessage message={savePayment.error.message} />
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardContent className="p-0">
            {paymentsQuery.isPending ? (
              <p className="p-6 text-sm text-muted-foreground">
                Loading payments…
              </p>
            ) : payments.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">
                No payments received yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Proof</TableHead>
                    <TableHead>Payment ID</TableHead>
                    <TableHead>Tenant</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell>
                        <PaymentMedia
                          path={payment.original_media_path}
                          label={payment.tenant_name}
                        />
                      </TableCell>
                      <TableCell>
                        <code
                          className="block max-w-[12rem] break-all text-xs text-muted-foreground"
                          title={payment.id}
                        >
                          {payment.id}
                        </code>
                      </TableCell>
                      <TableCell className="font-medium">
                        {payment.tenant_name}
                      </TableCell>
                      <TableCell>
                        {[payment.property_name, payment.unit]
                          .filter(Boolean)
                          .join(" / ") || "-"}
                      </TableCell>
                      <TableCell>
                        {payment.currency} {payment.amount.toFixed(2)}
                      </TableCell>
                      <TableCell>
                        {payment.payment_method.replaceAll("_", " ")}
                      </TableCell>
                      <TableCell>
                        {payment.transaction_reference ?? "-"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {payment.status.replaceAll("_", " ")}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => startEdit(payment)}
                          >
                            <PencilIcon />
                            Edit
                          </Button>
                          {isAdmin ? (
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => void removePayment(payment)}
                            >
                              <Trash2Icon />
                              Delete
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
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
    payment_method: normalizePaymentMethod(payment.payment_method),
    transaction_reference: payment.transaction_reference ?? "",
    payment_date: payment.payment_date,
    rent_period: payment.rent_period ?? "",
    original_media_path: payment.original_media_path ?? "",
    notes: payment.notes ?? "",
    status: normalizePaymentStatus(payment.status),
  };
}

function normalizePaymentMethod(
  value: string,
): PaymentFormValues["payment_method"] {
  return paymentMethodValues.includes(
    value as PaymentFormValues["payment_method"],
  )
    ? (value as PaymentFormValues["payment_method"])
    : "other";
}

function normalizePaymentStatus(value: string): PaymentFormValues["status"] {
  return paymentStatusValues.includes(value as PaymentFormValues["status"])
    ? (value as PaymentFormValues["status"])
    : "received";
}

function ErrorMessage({ message }: { message: string }) {
  return (
    <p
      className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
      role="alert"
    >
      {message}
    </p>
  );
}
