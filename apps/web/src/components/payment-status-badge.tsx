import { Badge } from "@/components/ui/badge";
import type { BadgeProps } from "@/components/ui/badge";

const statusMeta: Record<string, { label: string; variant: BadgeProps["variant"] }> = {
  received: { label: "Received", variant: "secondary" },
  needs_review: { label: "Needs review", variant: "warning-light" },
  approved: { label: "Approved", variant: "success-light" },
  reconciled: { label: "Reconciled", variant: "success" },
  disputed: { label: "Disputed", variant: "destructive" },
  // Amber, not red: the money arrived, just not the amount the message claimed.
  insufficient: { label: "Insufficient", variant: "warning" },
  rejected: { label: "Rejected", variant: "outline" },
  failed: { label: "Failed", variant: "destructive-light" },
};

export function PaymentStatusBadge({ status, label }: { status: string; label?: string }) {
  const meta = statusMeta[status] ?? {
    label: status.replaceAll("_", " "),
    variant: "secondary" as const,
  };

  return <Badge variant={meta.variant}>{label ?? meta.label}</Badge>;
}
