import { keepPreviousData, mutationOptions, queryOptions } from "@tanstack/react-query";

import { queryKeys } from "@/data-access-layer/query-keys";
import { paymentViewStatuses } from "@/modules/payments/payment-views";
import { normalizePhone } from "@/utils/phone";
import { ilikeAny } from "@/lib/supabase/search-filter";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Payment, Tenant } from "@/types/database";
import { monthKey } from "@/modules/tenants/tenant-balance";

export type TenantWithMonth = Tenant & { verifiedThisMonth: number };

export type TenantFormValues = {
  full_name: string;
  phone: string;
  property_name: string;
  unit: string;
  monthly_rent: string;
  rent_start_date: string;
};

const tenantSearchColumns = [
  "full_name",
  "whatsapp_name",
  "phone_e164",
  "property_name",
  "unit",
] as const;

/**
 * Tenants matching `search` (searched in the database), each with what they have paid
 * and had verified for the current month.
 */
export function tenantListQueryOptions(search: string) {
  return queryOptions({
    queryKey: [...queryKeys.tenants, "list", search],
    placeholderData: keepPreviousData,
    queryFn: () => fetchTenants(search),
  });
}

/** Every tenant; for pickers that filter as you type. */
export const tenantsQueryOptions = tenantListQueryOptions("");

async function fetchTenants(search: string): Promise<TenantWithMonth[]> {
  const supabase = getSupabaseBrowserClient();
  let tenantsQuery = supabase
    .from("tenants")
    .select("*")
    .order("full_name", { ascending: true, nullsFirst: true });
  const searchFilter = ilikeAny(tenantSearchColumns, search);
  // A phone typed in any format (07…, 254…, +254…) also matches the stored number and
  // the tenant's alternate numbers.
  const phone = normalizePhone(search);
  if (searchFilter) {
    tenantsQuery = tenantsQuery.or(
      phone
        ? `${searchFilter},phone_e164.eq.${phone},alternate_phones.cs.{${phone}}`
        : searchFilter,
    );
  }
  const [tenants, payments] = await Promise.all([
    tenantsQuery,
    supabase
      .from("payments")
      .select("tenant_id, amount")
      .eq("rent_period", monthKey(new Date()))
      .in("status", paymentViewStatuses.verified)
      .not("tenant_id", "is", null),
  ]);
  if (tenants.error) throw new Error(tenants.error.message);
  if (payments.error) throw new Error(payments.error.message);

  const paid = new Map<string, number>();
  for (const row of payments.data ?? []) {
    if (row.tenant_id) paid.set(row.tenant_id, (paid.get(row.tenant_id) ?? 0) + row.amount);
  }
  return (tenants.data ?? []).map((tenant) => ({
    ...tenant,
    verifiedThisMonth: paid.get(tenant.id) ?? 0,
  }));
}

export function tenantDashboardQueryOptions(tenantId: string | null) {
  return queryOptions({
    queryKey: [...queryKeys.tenants, "dashboard", tenantId],
    queryFn: async (): Promise<{ tenant: Tenant; payments: Payment[] }> => {
      const supabase = getSupabaseBrowserClient();
      const [tenant, payments] = await Promise.all([
        supabase
          .from("tenants")
          .select("*")
          .eq("id", tenantId ?? "")
          .single(),
        supabase
          .from("payments")
          .select("*")
          .eq("tenant_id", tenantId ?? "")
          .order("payment_date", { ascending: false }),
      ]);
      if (tenant.error) throw new Error(tenant.error.message);
      if (payments.error) throw new Error(payments.error.message);
      return { tenant: tenant.data, payments: payments.data ?? [] };
    },
    enabled: !!tenantId,
  });
}

export function emptyTenantForm(phone = ""): TenantFormValues {
  return {
    full_name: "",
    phone,
    property_name: "",
    unit: "",
    monthly_rent: "",
    rent_start_date: "",
  };
}

export function tenantToForm(tenant: Tenant): TenantFormValues {
  return {
    full_name: tenant.full_name ?? tenant.whatsapp_name ?? "",
    phone: tenant.phone_e164,
    property_name: tenant.property_name ?? "",
    unit: tenant.unit ?? "",
    monthly_rent: tenant.monthly_rent === null ? "" : String(tenant.monthly_rent),
    rent_start_date: tenant.rent_start_date ?? "",
  };
}

export const saveTenantMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.tenants, "save"],
  mutationFn: async ({
    id,
    values,
  }: {
    id: string | null;
    values: TenantFormValues;
  }): Promise<Tenant> => {
    const phone = normalizePhone(values.phone);
    if (!phone) throw new Error("Enter a valid phone number, e.g. 0712 345 678.");
    const fullName = values.full_name.trim();
    if (!fullName) throw new Error("Enter the tenant's name.");
    const rent = values.monthly_rent.trim() ? Number(values.monthly_rent) : null;
    if (rent !== null && (!Number.isFinite(rent) || rent < 0)) {
      throw new Error("Monthly rent must be a positive number.");
    }

    const payload = {
      full_name: fullName,
      phone_e164: phone,
      property_name: values.property_name.trim() || null,
      unit: values.unit.trim() || null,
      monthly_rent: rent,
      rent_start_date: values.rent_start_date || null,
    };

    const supabase = getSupabaseBrowserClient();
    const query = id
      ? supabase.from("tenants").update(payload).eq("id", id)
      : supabase.from("tenants").insert({ ...payload, source: "manual" });
    const { data, error } = await query.select("*").single();
    if (error) {
      if (error.code === "23505") throw new Error(`Another tenant already uses ${phone}.`);
      throw new Error(error.message);
    }
    return data;
  },
});
