"use client";

import { useQuery } from "@tanstack/react-query";
import { UserRoundIcon } from "lucide-react";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Skeleton } from "@/components/ui/skeleton";
import type { Tenant } from "@/lib/supabase";
import { tenantsQueryOptions } from "@/src/data-access-layer/tenants/tenants-query-options";

export function tenantLabel(tenant: Pick<Tenant, "full_name" | "whatsapp_name" | "phone_e164">) {
  return tenant.full_name ?? tenant.whatsapp_name ?? tenant.phone_e164;
}

/** Searchable tenant list (name, phone, unit). Unnamed auto-created rows are hidden unless asked. */
export function TenantSearchList({
  onSelect,
  selectedId,
  includeUnnamed = false,
  emptyAction,
  autoFocus,
}: {
  onSelect: (tenant: Tenant) => void;
  selectedId?: string | null;
  includeUnnamed?: boolean;
  emptyAction?: React.ReactNode;
  autoFocus?: boolean;
}) {
  const tenantsQuery = useQuery(tenantsQueryOptions);
  const tenants = (tenantsQuery.data ?? []).filter(
    (tenant) => includeUnnamed || tenant.full_name !== null,
  );

  return (
    <Command className="h-auto rounded-lg border">
      <CommandInput placeholder="Search name, phone or unit" autoFocus={autoFocus} />
      <CommandList className="max-h-80">
        {tenantsQuery.isPending ? (
          <div className="flex flex-col gap-2 p-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : null}
        {tenantsQuery.error ? (
          <p className="p-3 text-sm text-destructive">{tenantsQuery.error.message}</p>
        ) : null}
        <CommandEmpty>
          <div className="flex flex-col items-center gap-2">
            <span>No tenant matches.</span>
            {emptyAction}
          </div>
        </CommandEmpty>
        <CommandGroup>
          {tenants.map((tenant) => (
            <CommandItem
              key={tenant.id}
              value={`${tenantLabel(tenant)} ${tenant.phone_e164} ${tenant.alternate_phones.join(" ")} ${tenant.property_name ?? ""} ${tenant.unit ?? ""}`}
              onSelect={() => onSelect(tenant)}
              data-checked={tenant.id === selectedId || undefined}
            >
              <UserRoundIcon className="text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{tenantLabel(tenant)}</div>
                <div className="truncate text-xs text-muted-foreground tabular-nums">
                  {tenant.phone_e164}
                  {tenant.unit
                    ? ` · ${[tenant.property_name, tenant.unit].filter(Boolean).join(" ")}`
                    : ""}
                </div>
              </div>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
