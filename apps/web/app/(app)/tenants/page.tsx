"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CircleAlertIcon,
  MoreHorizontalIcon,
  PencilIcon,
  ReceiptTextIcon,
  SearchIcon,
  UserPlusIcon,
  UserRoundIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { PageHeader } from "@/components/page-header";
import { TenantForm } from "@/components/tenant-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatAmount } from "@/lib/payment-views";
import { queryKeys } from "@/src/data-access-layer/query-keys";
import {
  emptyTenantForm,
  saveTenantMutationOptions,
  tenantToForm,
  tenantsQueryOptions,
  type TenantFormValues,
  type TenantWithMonth,
} from "@/src/data-access-layer/tenants/tenants-query-options";

function monthStatus(
  tenant: TenantWithMonth,
): { label: string; variant: "success-light" | "warning-light" | "outline" } | null {
  if (tenant.monthly_rent === null)
    return tenant.verifiedThisMonth > 0 ? { label: "Paid", variant: "success-light" } : null;
  if (tenant.verifiedThisMonth >= tenant.monthly_rent)
    return { label: "Paid", variant: "success-light" };
  if (tenant.verifiedThisMonth > 0) return { label: "Part paid", variant: "warning-light" };
  return { label: "Not yet", variant: "outline" };
}

export default function TenantsPage() {
  const queryClient = useQueryClient();
  const tenantsQuery = useQuery(tenantsQueryOptions);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<TenantWithMonth | null | undefined>(undefined);
  const saveTenant = useMutation({
    ...saveTenantMutationOptions,
    onSuccess: async () => {
      setEditing(undefined);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.tenants }),
        queryClient.invalidateQueries({ queryKey: queryKeys.payments }),
      ]);
    },
  });

  const tenants = tenantsQuery.data ?? [];
  const named = tenants.filter((tenant) => tenant.full_name && tenant.active);
  const paid = named.filter((tenant) => monthStatus(tenant)?.label === "Paid").length;
  const unnamed = tenants.length - tenants.filter((tenant) => tenant.full_name).length;
  const term = search.trim().toLowerCase();
  const visible = tenants.filter((tenant) =>
    [
      tenant.full_name,
      tenant.whatsapp_name,
      tenant.phone_e164,
      tenant.property_name,
      tenant.unit,
      ...tenant.alternate_phones,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(term),
  );

  async function submit(values: TenantFormValues) {
    try {
      await saveTenant.mutateAsync({ id: editing?.id ?? null, values });
    } catch {
      // saveTenant.error renders in the sheet.
    }
  }

  return (
    <>
      <PageHeader
        title="Tenants"
        description="Who is expected to pay, and the numbers they pay from."
        actions={
          <Button
            onClick={() => {
              saveTenant.reset();
              setEditing(null);
            }}
          >
            <UserPlusIcon data-icon="inline-start" />
            Add tenant
          </Button>
        }
      />

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription>Paid in full this month</CardDescription>
            <CardTitle className="flex items-baseline gap-1.5 text-3xl font-semibold tabular-nums">
              {tenantsQuery.isPending ? <Skeleton className="h-8 w-16" /> : paid}
              {tenantsQuery.isPending ? null : (
                <span className="text-base font-normal text-muted-foreground">
                  of {named.length} tenants
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Progress
              value={named.length ? (paid / named.length) * 100 : 0}
              aria-label="Tenants paid this month"
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Unidentified numbers</CardDescription>
            <CardTitle className="text-3xl font-semibold tabular-nums">
              {tenantsQuery.isPending ? <Skeleton className="h-8 w-16" /> : unnamed}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Created automatically when an unknown number sent a payment. Name them from the Review
              page.
            </p>
          </CardContent>
        </Card>
      </section>

      {tenantsQuery.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{tenantsQuery.error.message}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="gap-0 py-0">
        <div className="border-b p-4">
          <InputGroup className="sm:max-w-xs">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, phone, unit"
              aria-label="Search tenants"
            />
          </InputGroup>
        </div>
        <CardContent className="px-0">
          {tenantsQuery.isPending ? (
            <div className="flex flex-col gap-2 p-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : null}
          {!tenantsQuery.isPending && visible.length === 0 ? (
            <Empty className="min-h-64">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <UserRoundIcon />
                </EmptyMedia>
                <EmptyTitle>
                  {tenants.length === 0 ? "No tenants yet" : "No matching tenants"}
                </EmptyTitle>
                <EmptyDescription>
                  {tenants.length === 0
                    ? "Add tenants by hand, or they appear automatically when a new number sends a payment."
                    : "Try a different name, number or unit."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : null}
          {visible.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Tenant</TableHead>
                  <TableHead>Property</TableHead>
                  <TableHead className="text-right">Monthly rent</TableHead>
                  <TableHead className="text-right">Verified this month</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12 pr-4">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((tenant) => {
                  const status = monthStatus(tenant);
                  return (
                    <TableRow key={tenant.id}>
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-2 font-medium">
                          {tenant.full_name ?? tenant.whatsapp_name ?? "Unnamed"}
                          {tenant.full_name ? null : (
                            <Badge variant="warning-light">Unidentified</Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {tenant.phone_e164}
                          {tenant.alternate_phones.length > 0
                            ? ` +${tenant.alternate_phones.length} other number${tenant.alternate_phones.length === 1 ? "" : "s"}`
                            : ""}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {[tenant.property_name, tenant.unit].filter(Boolean).join(" · ") || "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {tenant.monthly_rent === null
                          ? "—"
                          : formatAmount(tenant.monthly_rent, "KES")}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatAmount(tenant.verifiedThisMonth, "KES")}
                      </TableCell>
                      <TableCell>
                        {status ? (
                          <Badge variant={status.variant}>{status.label}</Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Actions for ${tenant.full_name ?? tenant.phone_e164}`}
                              />
                            }
                          >
                            <MoreHorizontalIcon />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            <DropdownMenuItem
                              onClick={() => {
                                saveTenant.reset();
                                setEditing(tenant);
                              }}
                            >
                              <PencilIcon />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              render={
                                <Link
                                  href={`/payments?tenant=${encodeURIComponent(tenant.phone_e164)}`}
                                />
                              }
                            >
                              <ReceiptTextIcon />
                              Payments
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : null}
        </CardContent>
      </Card>

      <Sheet
        open={editing !== undefined}
        onOpenChange={(open) => (open ? undefined : setEditing(undefined))}
      >
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader className="border-b">
            <SheetTitle>{editing ? "Edit tenant" : "Add tenant"}</SheetTitle>
            <SheetDescription>
              Payments from this number are matched to the tenant automatically.
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
            {saveTenant.error ? (
              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertDescription>{saveTenant.error.message}</AlertDescription>
              </Alert>
            ) : null}
            {editing !== undefined ? (
              <TenantForm
                key={editing?.id ?? "new"}
                initialValues={editing ? tenantToForm(editing) : emptyTenantForm()}
                submitLabel={editing ? "Save changes" : "Add tenant"}
                onSubmit={submit}
                onCancel={() => setEditing(undefined)}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
