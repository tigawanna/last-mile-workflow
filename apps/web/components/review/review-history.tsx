"use client";

import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { profilesQueryOptions } from "@/src/data-access-layer/profiles/profiles-query-options";
import { paymentReviewsQueryOptions } from "@/src/data-access-layer/review/review-query-options";

const decisionLabels: Record<string, string> = {
  accepted: "Accepted as captured",
  amended: "Amended and accepted",
  rejected: "Rejected",
  disputed: "Marked disputed",
  insufficient: "Marked insufficient",
};

const fieldLabels: Record<string, string> = {
  amount: "Amount",
  transaction_reference: "M-Pesa code",
  payment_date: "Payment date",
  rent_period: "Rent month",
};

function display(value: unknown): string {
  if (value === null || value === undefined || value === "") return "empty";
  if (typeof value === "string" || typeof value === "number") return String(value);
  return JSON.stringify(value);
}

/** Who decided what, and exactly which captured values a person changed. */
export function ReviewHistory({ paymentId }: { paymentId: string }) {
  const reviewsQuery = useQuery(paymentReviewsQueryOptions(paymentId));
  const profilesQuery = useQuery(profilesQueryOptions());
  const names = new Map(
    (profilesQuery.data ?? []).map((profile) => [
      profile.id,
      profile.full_name ?? profile.email ?? "Staff",
    ]),
  );

  if (reviewsQuery.isPending) return <Skeleton className="h-12 w-full" />;
  if (reviewsQuery.error)
    return <p className="text-sm text-destructive">{reviewsQuery.error.message}</p>;
  const reviews = reviewsQuery.data ?? [];
  if (reviews.length === 0) {
    return <p className="text-sm text-muted-foreground">Not reviewed yet.</p>;
  }

  return (
    <ol className="flex flex-col gap-3">
      {reviews.map((review) => {
        const changes = Object.entries(
          review.changes as Record<string, { from: unknown; to: unknown }>,
        );
        return (
          <li key={review.id} className="rounded-lg border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">
                {decisionLabels[review.decision] ?? review.decision}
              </span>
              {review.decision === "amended" ? (
                <Badge variant="info-light">Human amended</Badge>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              {(review.reviewer_id && names.get(review.reviewer_id)) || "Unknown reviewer"} ·{" "}
              {format(new Date(review.created_at), "d MMM yyyy, HH:mm")}
            </p>
            {changes.length > 0 ? (
              <ul className="mt-2 flex flex-col gap-1 text-xs">
                {changes.map(([field, change]) => (
                  <li key={field}>
                    {fieldLabels[field] ?? field}:{" "}
                    <span className="font-mono text-muted-foreground line-through">
                      {display(change.from)}
                    </span>{" "}
                    → <span className="font-mono">{display(change.to)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {review.note ? <p className="mt-2 text-xs">“{review.note}”</p> : null}
          </li>
        );
      })}
    </ol>
  );
}
