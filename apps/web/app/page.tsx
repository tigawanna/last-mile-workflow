"use client";

import Link from "next/link";
import { CreditCardIcon, SettingsIcon, UsersIcon } from "lucide-react";
import { useEffect, useState } from "react";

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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getSupabaseBrowserClient, type Payment } from "@/lib/supabase";

export default function Home() {
  return (
    <AppShell title="Dashboard" description="Rent-payment intake and review">
      <Dashboard />
    </AppShell>
  );
}

function Dashboard() {
  const [paymentsReceived, setPaymentsReceived] = useState<number | null>(null);
  const [needsReview, setNeedsReview] = useState<number | null>(null);
  const [approved, setApproved] = useState<number | null>(null);
  const [recentPayments, setRecentPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function loadDashboard() {
      const supabase = getSupabaseBrowserClient();

      try {
        const { data: userData } = await supabase.auth.getUser();
        const userId = userData.user?.id;

        const [
          receivedQuery,
          reviewQuery,
          approvedQuery,
          recentQuery,
          profileQuery,
        ] = await Promise.all([
          supabase.from("payments").select("*", { count: "exact", head: true }),
          supabase
            .from("payments")
            .select("*", { count: "exact", head: true })
            .eq("status", "needs_review"),
          supabase
            .from("payments")
            .select("*", { count: "exact", head: true })
            .eq("status", "approved"),
          supabase
            .from("payments")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(5),
          userId
            ? supabase
                .from("profiles")
                .select("role")
                .eq("id", userId)
                .maybeSingle()
            : Promise.resolve({ data: null, error: null }),
        ]);

        const queryError =
          receivedQuery.error ??
          reviewQuery.error ??
          approvedQuery.error ??
          recentQuery.error;

        if (queryError) {
          throw new Error(queryError.message);
        }

        if (!mounted) return;

        setPaymentsReceived(receivedQuery.count ?? 0);
        setNeedsReview(reviewQuery.count ?? 0);
        setApproved(approvedQuery.count ?? 0);
        setRecentPayments(recentQuery.data ?? []);
        setIsAdmin(profileQuery.data?.role === "admin");
      } catch (loadError) {
        if (mounted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load dashboard.",
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void loadDashboard();

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <section className="grid gap-4 md:grid-cols-3">
        <MetricCard
          title="Payments received"
          value={paymentsReceived}
          description="All payment records received"
          icon={CreditCardIcon}
          href="/payments"
          loading={loading}
        />
        <MetricCard
          title="Needs review"
          value={needsReview}
          description="Payments awaiting verification"
          icon={CreditCardIcon}
          href="/payments"
          loading={loading}
        />
        <MetricCard
          title="Approved"
          value={approved}
          description="Confirmed payments"
          icon={CreditCardIcon}
          href="/payments"
          loading={loading}
        />
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <LinkCard
          href="/payments"
          title="Payments"
          description="View and manage all payments"
          icon={CreditCardIcon}
        />
        <LinkCard
          href="/users"
          title="Users"
          description="Admins and employees"
          icon={UsersIcon}
          adminOnly={!isAdmin}
        />
        <LinkCard
          href="/settings"
          title="Settings"
          description="Roles and account settings"
          icon={SettingsIcon}
        />
      </section>

      {error ? (
        <p
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Recent payments</CardTitle>
          <CardDescription>Latest records across the workspace</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : recentPayments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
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
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentPayments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell className="font-medium">
                      {payment.tenant_name}
                    </TableCell>
                    <TableCell>
                      {payment.property_name ?? payment.unit ?? "-"}
                    </TableCell>
                    <TableCell>
                      {payment.currency} {payment.amount.toFixed(2)}
                    </TableCell>
                    <TableCell>
                      {payment.payment_method.replaceAll("_", " ")}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {payment.status.replaceAll("_", " ")}
                      </Badge>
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

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  href,
  loading,
}: {
  title: string;
  value: number | null;
  description: string;
  icon: typeof CreditCardIcon;
  href: string;
  loading: boolean;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="size-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-16" />
        ) : (
          <p className="text-3xl font-bold">{value ?? 0}</p>
        )}
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        <Button
          className="mt-4 px-0"
          variant="link"
          render={<Link href={href} />}
          nativeButton={false}
        >
          View details
        </Button>
      </CardContent>
    </Card>
  );
}

function LinkCard({
  href,
  title,
  description,
  icon: Icon,
  adminOnly = false,
}: {
  href: string;
  title: string;
  description: string;
  icon: typeof CreditCardIcon;
  adminOnly?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="size-4" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button
          variant="outline"
          render={<Link href={href} />}
          nativeButton={false}
        >
          Open
        </Button>
        {adminOnly ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Admin access required
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
