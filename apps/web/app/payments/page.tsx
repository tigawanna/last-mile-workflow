"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getSupabaseBrowserClient,
  paymentMethods,
  paymentStatuses,
  type Payment,
  type PaymentInsert,
  type PaymentMethod,
  type PaymentStatus,
} from "@/lib/supabase";

type PaymentFormState = {
  tenant_name: string;
  tenant_phone: string;
  property_name: string;
  unit: string;
  amount: string;
  currency: string;
  payment_method: PaymentMethod;
  transaction_reference: string;
  payment_date: string;
  rent_period: string;
  notes: string;
  status: PaymentStatus;
};

const emptyForm: PaymentFormState = {
  tenant_name: "",
  tenant_phone: "",
  property_name: "",
  unit: "",
  amount: "",
  currency: "KES",
  payment_method: "m_pesa_paybill",
  transaction_reference: "",
  payment_date: new Date().toISOString().slice(0, 10),
  rent_period: "",
  notes: "",
  status: "received",
};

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
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<PaymentFormState>(emptyForm);
  const [isAdmin, setIsAdmin] = useState(false);

  const supabase = useMemo(() => getSupabaseBrowserClient(), []);

  const loadPayments = useCallback(async () => {
    setError(null);
    const { data, error: queryError } = await supabase
      .from("payments")
      .select("*")
      .order("created_at", { ascending: false });

    if (queryError) {
      setError(queryError.message);
    } else {
      setPayments(data ?? []);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;

      if (userId) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", userId)
          .maybeSingle();
        if (mounted) {
          setIsAdmin(profile?.role === "admin");
        }
      }

      await loadPayments();
    }

    void initialize();

    return () => {
      mounted = false;
    };
  }, [loadPayments, supabase]);

  function startCreate() {
    setEditingId(null);
    setForm({
      ...emptyForm,
      payment_date: new Date().toISOString().slice(0, 10),
    });
    setFormError(null);
    setFormOpen(true);
  }

  function startEdit(payment: Payment) {
    setEditingId(payment.id);
    setForm({
      tenant_name: payment.tenant_name,
      tenant_phone: payment.tenant_phone ?? "",
      property_name: payment.property_name ?? "",
      unit: payment.unit ?? "",
      amount: payment.amount.toString(),
      currency: payment.currency,
      payment_method: normalizePaymentMethod(payment.payment_method),
      transaction_reference: payment.transaction_reference ?? "",
      payment_date: payment.payment_date,
      rent_period: payment.rent_period ?? "",
      notes: payment.notes ?? "",
      status: normalizePaymentStatus(payment.status),
    });
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);

    const payload = {
      tenant_name: form.tenant_name.trim(),
      tenant_phone: nullable(form.tenant_phone),
      property_name: nullable(form.property_name),
      unit: nullable(form.unit),
      amount: Number(form.amount),
      currency: form.currency.trim().toUpperCase(),
      payment_method: form.payment_method,
      transaction_reference: nullable(form.transaction_reference),
      payment_date: form.payment_date,
      rent_period: nullable(form.rent_period),
      notes: nullable(form.notes),
      status: form.status,
    } satisfies Omit<PaymentInsert, "created_by" | "id">;

    if (!payload.tenant_name) {
      setFormError("Tenant name is required.");
      setSaving(false);
      return;
    }

    if (!Number.isFinite(payload.amount) || payload.amount < 0) {
      setFormError("Enter a valid non-negative amount.");
      setSaving(false);
      return;
    }

    if (payload.currency.length !== 3) {
      setFormError("Currency must be a three-letter code.");
      setSaving(false);
      return;
    }

    let resultError: string | null = null;

    if (editingId) {
      const { error: updateError } = await supabase
        .from("payments")
        .update(payload)
        .eq("id", editingId);
      resultError = updateError?.message ?? null;
    } else {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();
      const userId = userData.user?.id;

      if (userError || !userId) {
        resultError = userError?.message ?? "You must be signed in.";
      } else {
        const insertPayload: PaymentInsert = { ...payload, created_by: userId };
        const { error: insertError } = await supabase
          .from("payments")
          .insert(insertPayload);
        resultError = insertError?.message ?? null;
      }
    }

    if (resultError) {
      setFormError(resultError);
      setSaving(false);
      return;
    }

    setSaving(false);
    setFormOpen(false);
    setEditingId(null);
    setForm(emptyForm);
    await loadPayments();
  }

  async function deletePayment(payment: Payment) {
    const confirmed = window.confirm(
      `Delete payment for ${payment.tenant_name}?`,
    );
    if (!confirmed) return;

    setError(null);
    const { error: deleteError } = await supabase
      .from("payments")
      .delete()
      .eq("id", payment.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    await loadPayments();
  }

  function updateField<K extends keyof PaymentFormState>(
    key: K,
    value: PaymentFormState[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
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
        <Button onClick={formOpen ? () => setFormOpen(false) : startCreate}>
          {formOpen ? "Close form" : <PlusIcon />}
          {formOpen ? "Close" : "New payment"}
        </Button>
      </div>

      {error ? (
        <p
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {formOpen ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {editingId ? "Edit payment" : "Create payment"}
            </CardTitle>
            <CardDescription>
              Enter verified payment details. Original proof can be attached
              later.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Tenant name" htmlFor="tenant_name" required>
                  <Input
                    id="tenant_name"
                    required
                    value={form.tenant_name}
                    onChange={(event) =>
                      updateField("tenant_name", event.target.value)
                    }
                  />
                </Field>
                <Field label="Tenant phone" htmlFor="tenant_phone">
                  <Input
                    id="tenant_phone"
                    value={form.tenant_phone}
                    onChange={(event) =>
                      updateField("tenant_phone", event.target.value)
                    }
                  />
                </Field>
                <Field label="Property" htmlFor="property_name">
                  <Input
                    id="property_name"
                    value={form.property_name}
                    onChange={(event) =>
                      updateField("property_name", event.target.value)
                    }
                  />
                </Field>
                <Field label="Unit" htmlFor="unit">
                  <Input
                    id="unit"
                    value={form.unit}
                    onChange={(event) =>
                      updateField("unit", event.target.value)
                    }
                  />
                </Field>
                <Field label="Amount" htmlFor="amount" required>
                  <Input
                    id="amount"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.amount}
                    onChange={(event) =>
                      updateField("amount", event.target.value)
                    }
                  />
                </Field>
                <Field label="Currency" htmlFor="currency" required>
                  <Input
                    id="currency"
                    required
                    maxLength={3}
                    minLength={3}
                    value={form.currency}
                    onChange={(event) =>
                      updateField("currency", event.target.value)
                    }
                  />
                </Field>
                <Field label="Payment method" htmlFor="payment_method" required>
                  <select
                    id="payment_method"
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={form.payment_method}
                    onChange={(event) =>
                      updateField(
                        "payment_method",
                        event.target.value as PaymentMethod,
                      )
                    }
                  >
                    {paymentMethods.map((method) => (
                      <option key={method.value} value={method.value}>
                        {method.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Status" htmlFor="status" required>
                  <select
                    id="status"
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={form.status}
                    onChange={(event) =>
                      updateField("status", event.target.value as PaymentStatus)
                    }
                  >
                    {paymentStatuses.map((status) => (
                      <option key={status.value} value={status.value}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="Transaction reference"
                  htmlFor="transaction_reference"
                >
                  <Input
                    id="transaction_reference"
                    value={form.transaction_reference}
                    onChange={(event) =>
                      updateField("transaction_reference", event.target.value)
                    }
                  />
                </Field>
                <Field label="Payment date" htmlFor="payment_date" required>
                  <Input
                    id="payment_date"
                    type="date"
                    required
                    value={form.payment_date}
                    onChange={(event) =>
                      updateField("payment_date", event.target.value)
                    }
                  />
                </Field>
                <Field label="Rent period" htmlFor="rent_period">
                  <Input
                    id="rent_period"
                    type="date"
                    value={form.rent_period}
                    onChange={(event) =>
                      updateField("rent_period", event.target.value)
                    }
                  />
                </Field>
              </div>
              <Field label="Notes" htmlFor="notes">
                <textarea
                  id="notes"
                  className="min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={form.notes}
                  onChange={(event) => updateField("notes", event.target.value)}
                />
              </Field>
              {formError ? (
                <p className="text-sm text-destructive" role="alert">
                  {formError}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving
                    ? "Saving…"
                    : editingId
                      ? "Save changes"
                      : "Create payment"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="p-0">
          {loading ? (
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
                            onClick={() => void deletePayment(payment)}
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

function Field({
  label,
  htmlFor,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </Label>
      {children}
    </div>
  );
}

function nullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function normalizePaymentMethod(value: string): PaymentMethod {
  return paymentMethods.some((method) => method.value === value)
    ? (value as PaymentMethod)
    : "other";
}

function normalizePaymentStatus(value: string): PaymentStatus {
  return paymentStatuses.some((status) => status.value === value)
    ? (value as PaymentStatus)
    : "received";
}
