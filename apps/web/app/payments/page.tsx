"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { AppShell } from "@/components/app-shell";
import { PaymentForm } from "@/components/payment-form";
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
import { queryKeys } from "@/lib/query-keys";
import {
  getSupabaseBrowserClient,
  type Payment,
  type PaymentInsert,
  type PaymentUpdate,
} from "@/lib/supabase";

export default function PaymentsPage() {
  return (
    <AppShell
      title="Payments"
      description="Payment records, corrections, and review status"
    >
      <Payments />
    </AppShell>
  );
}

function Payments() {
  const queryClient = useQueryClient();
  const supabase = getSupabaseBrowserClient();
  const { userId, isAdmin } = useCurrentProfile();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const paymentsQuery = useQuery({
    queryKey: queryKeys.payments,
    queryFn: async (): Promise<Payment[]> => {
      const { data, error } = await supabase
        .from("payments")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const invalidatePaymentQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.payments }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
    ]);
  };

  const savePayment = useMutation({
    mutationFn: async ({
      id,
      values,
    }: {
      id: string | null;
      values: PaymentFormValues;
    }) => {
      const payload = toPaymentPayload(values);

      if (id) {
        const { error } = await supabase
          .from("payments")
          .update(payload satisfies PaymentUpdate)
          .eq("id", id);
        if (error) throw new Error(error.message);
        return;
      }

      if (!userId) throw new Error("You must be signed in.");

      const insertPayload: PaymentInsert = { ...payload, created_by: userId };
      const { error } = await supabase.from("payments").insert(insertPayload);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setFormOpen(false);
      setEditingId(null);
      await invalidatePaymentQueries();
    },
  });

  const deletePayment = useMutation({
    mutationFn: async (paymentId: string) => {
      const { error } = await supabase
        .from("payments")
        .delete()
        .eq("id", paymentId);
      if (error) throw new Error(error.message);
    },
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
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold">Payment records</h2>
          <p className="text-sm text-muted-foreground">
            {payments.length} record{payments.length === 1 ? "" : "s"} received
          </p>
        </div>
        <Button onClick={formOpen ? cancelForm : startCreate}>
          {formOpen ? null : <PlusIcon />}
          {formOpen ? "Close" : "New payment"}
        </Button>
      </div>

      {errorMessage ? <ErrorMessage message={errorMessage} /> : null}

      {formOpen ? (
        <Card>
          <CardContent className="pt-6">
            <PaymentForm
              key={editingId ?? "create"}
              title={editingId ? "Edit payment" : "Create payment"}
              submitLabel={editingId ? "Save changes" : "Create payment"}
              initialValues={
                editingPayment ? paymentToFormValues(editingPayment) : undefined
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
  );
}

function toPaymentPayload(values: PaymentFormValues) {
  return {
    tenant_name: values.tenant_name.trim(),
    tenant_phone: nullable(values.tenant_phone),
    property_name: nullable(values.property_name),
    unit: nullable(values.unit),
    amount: values.amount,
    currency: values.currency.trim().toUpperCase(),
    payment_method: values.payment_method,
    transaction_reference: nullable(values.transaction_reference),
    payment_date: values.payment_date,
    rent_period: nullable(values.rent_period),
    notes: nullable(values.notes),
    status: values.status,
  };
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

function nullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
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
