"use client";

import Link from "next/link";
import { CreditCardIcon, SettingsIcon, UsersIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";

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
import { queryKeys } from "@/lib/query-keys";
import { getSupabaseBrowserClient, type Payment } from "@/lib/supabase";

type DashboardData = {
  paymentsReceived: number;
  needsReview: number;
  approved: number;
  recentPayments: Payment[];
  isAdmin: boolean;
};

type PaymentDashboard = Omit<DashboardData, "isAdmin">;

export default function Home() {
  return (
    <AppShell title="Dashboard" description="Rent-payment intake and review">
      <Dashboard />
    </AppShell>
  );
}

function Dashboard() {
  const supabase = getSupabaseBrowserClient();
  const dashboardQuery = useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: () => loadDashboard(),
  });

  async function loadDashboard(): Promise<DashboardData> {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;

    const [paymentDashboardQuery, profileQuery] = await Promise.all([
      supabase.rpc("get_payment_dashboard"),
      userId
        ? supabase
            .from("profiles")
            .select("role")
            .eq("id", userId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (paymentDashboardQuery.error)
      throw new Error(paymentDashboardQuery.error.message);
    if (profileQuery.error) throw new Error(profileQuery.error.message);

    const paymentDashboard =
      paymentDashboardQuery.data as PaymentDashboard | null;

    return {
      paymentsReceived: paymentDashboard?.paymentsReceived ?? 0,
      needsReview: paymentDashboard?.needsReview ?? 0,
      approved: paymentDashboard?.approved ?? 0,
      recentPayments: paymentDashboard?.recentPayments ?? [],
      isAdmin: profileQuery.data?.role === "admin",
    };
  }

  const data = dashboardQuery.data;
  const loading = dashboardQuery.isPending;
  const error =
    dashboardQuery.error instanceof Error ? dashboardQuery.error.message : null;

  return (
    <div className="space-y-6">
      <section className="grid gap-4 md:grid-cols-3">
        <MetricCard
          title="Payments received"
          value={data?.paymentsReceived ?? null}
          description="All payment records received"
          icon={CreditCardIcon}
          href="/payments"
          loading={loading}
        />
        <MetricCard
          title="Needs review"
          value={data?.needsReview ?? null}
          description="Payments awaiting verification"
          icon={CreditCardIcon}
          href="/payments"
          loading={loading}
        />
        <MetricCard
          title="Approved"
          value={data?.approved ?? null}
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
          adminOnly={!data?.isAdmin}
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
          ) : !data?.recentPayments.length ? (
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
                {data.recentPayments.map((payment) => (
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
