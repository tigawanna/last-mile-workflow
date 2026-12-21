"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import {
  BadgeCheckIcon,
  CircleAlertIcon,
  MoreHorizontalIcon,
  PencilIcon,
  ReceiptTextIcon,
  Trash2Icon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { PaymentDetailDialog } from "@/components/payment-detail-dialog";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { deletePaymentMutationOptions } from "@/data-access-layer/payments/payments-query-options";
import { queryKeys } from "@/data-access-layer/query-keys";
import { reviewPaymentMutationOptions } from "@/data-access-layer/review/review-query-options";
import {
  formatAmount,
  formatPaymentMethod,
  paymentViewForStatus,
} from "@/modules/payments/payment-views";
import type { Payment } from "@/types/database";

export function PaymentsTable({
  payments,
  loading,
  canDelete,
  onEdit,
  empty,
  rows = 5,
}: {
  payments: Payment[];
  loading: boolean;
  canDelete: boolean;
  onEdit: (payment: Payment) => void;
  empty: ReactNode;
  rows?: number;
}) {
  const queryClient = useQueryClient();
  const [pendingDelete, setPendingDelete] = useState<Payment | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  async function invalidatePayments() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.payments }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
    ]);
  }

  const setStatus = useMutation({
    ...reviewPaymentMutationOptions,
    onSuccess: invalidatePayments,
  });
  const deletePayment = useMutation({
    ...deletePaymentMutationOptions,
    onSuccess: async () => {
      setPendingDelete(null);
      await invalidatePayments();
    },
  });

  const error = setStatus.error ?? deletePayment.error;

  if (loading) {
    return (
      <div className="flex flex-col gap-2 p-4" aria-label="Loading payments">
        {Array.from({ length: rows }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (payments.length === 0) return empty;

  return (
    <>
      {error ? (
        <Alert variant="destructive" className="m-4 w-auto">
          <CircleAlertIcon />
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      ) : null}
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">Tenant</TableHead>
            <TableHead>Property</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Method</TableHead>
            <TableHead>Reference</TableHead>
            <TableHead>Captured</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-12 pr-4">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.map((payment) => (
            <PaymentRow
              key={payment.id}
              payment={payment}
              canDelete={canDelete}
              busy={
                (setStatus.isPending && setStatus.variables?.paymentId === payment.id) ||
                (deletePayment.isPending && deletePayment.variables === payment.id)
              }
              onOpen={() => setDetailId(payment.id)}
              onEdit={() => onEdit(payment)}
              onSetStatus={(decision) =>
                setStatus.mutate({
                  paymentId: payment.id,
                  decision,
                  expectedStatus: payment.status,
                })
              }
              onDelete={() => {
                deletePayment.reset();
                setPendingDelete(payment);
              }}
            />
          ))}
        </TableBody>
      </Table>

      <PaymentDetailDialog
        paymentId={detailId}
        onOpenChange={(open) => {
          if (!open) setDetailId(null);
        }}
        onEdit={(payment) => {
          setDetailId(null);
          onEdit(payment);
        }}
        canDelete={canDelete}
      />

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this payment?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete
                ? `${pendingDelete.tenant_name} · ${formatAmount(pendingDelete.amount, pendingDelete.currency)}. `
                : null}
              The record is removed from the review queue. The audit log keeps a copy.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deletePayment.isPending}
              onClick={() => {
                if (pendingDelete) deletePayment.mutate(pendingDelete.id);
              }}
            >
              {deletePayment.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function PaymentRow({
  payment,
  canDelete,
  busy,
  onOpen,
  onEdit,
  onSetStatus,
  onDelete,
}: {
  payment: Payment;
  canDelete: boolean;
  busy: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onSetStatus: (decision: "accept" | "reject" | "dispute") => void;
  onDelete: () => void;
}) {
  const view = paymentViewForStatus(payment.status);
  const location = [payment.property_name, payment.unit].filter(Boolean).join(" · ");

  return (
    <TableRow
      data-busy={busy || undefined}
      tabIndex={0}
      aria-label={`Open payment from ${payment.tenant_name}`}
      className="cursor-pointer data-busy:opacity-60"
      onClick={(event) => {
        // Links, buttons and menu items inside the row keep their own behaviour.
        if ((event.target as HTMLElement).closest("a, button, [role=menuitem]")) return;
        onOpen();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) onOpen();
      }}
    >
      <TableCell className="max-w-56 pl-4">
        <div className="truncate font-medium" title={payment.tenant_name}>
          {payment.tenant_name}
        </div>
        {payment.tenant_phone ? (
          <Link
            href={`/payments?tenant=${encodeURIComponent(payment.tenant_phone)}`}
            className="block truncate text-xs text-muted-foreground tabular-nums hover:text-foreground hover:underline"
            title="Show all payments from this number"
          >
            {payment.tenant_phone}
          </Link>
        ) : null}
      </TableCell>
      <TableCell className="max-w-56 truncate text-muted-foreground" title={location}>
        {location || "—"}
      </TableCell>
      <TableCell className="text-right font-medium tabular-nums">
        {formatAmount(payment.amount, payment.currency)}
      </TableCell>
      <TableCell className="text-muted-foreground">
        {formatPaymentMethod(payment.payment_method)}
      </TableCell>
      <TableCell>
        {payment.transaction_reference ? (
          <code className="font-mono text-xs">{payment.transaction_reference}</code>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell className="text-muted-foreground" title={payment.created_at}>
        {formatDistanceToNowStrict(new Date(payment.created_at), { addSuffix: true })}
      </TableCell>
      <TableCell>
        <PaymentStatusBadge status={payment.status} />
      </TableCell>
      <TableCell className="pr-4 text-right">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Actions for ${payment.tenant_name}`}
                disabled={busy}
              />
            }
          >
            <MoreHorizontalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={onOpen}>
                <ReceiptTextIcon />
                View details
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onEdit}>
                <PencilIcon />
                Edit details
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {view !== "verified" ? (
                <DropdownMenuItem onClick={() => onSetStatus("accept")}>
                  <BadgeCheckIcon />
                  Mark verified
                </DropdownMenuItem>
              ) : null}
              {view !== "disputed" ? (
                <DropdownMenuItem onClick={() => onSetStatus("dispute")}>
                  <CircleAlertIcon />
                  Mark disputed
                </DropdownMenuItem>
              ) : null}
              {view !== "rejected" ? (
                <DropdownMenuItem onClick={() => onSetStatus("reject")}>
                  <XCircleIcon />
                  Reject
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuGroup>
            {canDelete ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={onDelete}>
                  <Trash2Icon />
                  Delete
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}
