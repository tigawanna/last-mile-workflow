import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";
import type { Tenant } from "@/types/database";

export async function getTenant(admin: AdminClient, tenantId: string): Promise<Tenant | null> {
  const { data, error } = await admin.from("tenants").select("*").eq("id", tenantId).maybeSingle();
  if (error) throw new Error(`Could not load tenant: ${error.message}`);
  return data;
}

const matchColumns = "id, full_name, property_name, unit";
export type TenantMatch = Pick<Tenant, "id" | "full_name" | "property_name" | "unit">;

/** Tenants whose own number or an alternate number is `phone`. */
export async function findTenantsByPhone(
  admin: AdminClient,
  phone: string,
): Promise<TenantMatch[]> {
  const { data, error } = await admin
    .from("tenants")
    .select(matchColumns)
    .or(`phone_e164.eq.${phone},alternate_phones.cs.{${phone}}`);
  if (error) throw new Error(`Tenant lookup failed: ${error.message}`);
  return data ?? [];
}

/** The tenant whose own number is `phone`; fails when there is none. */
export async function getTenantByOwnPhone(admin: AdminClient, phone: string): Promise<TenantMatch> {
  const { data, error } = await admin
    .from("tenants")
    .select(matchColumns)
    .eq("phone_e164", phone)
    .single();
  if (error) throw new Error(`Could not load tenant: ${error.message}`);
  return data;
}
