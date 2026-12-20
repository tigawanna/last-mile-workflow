import "server-only";

import type { AdminClient } from "@/lib/supabase/admin";

/** The role and active flag that decide what a user may do, or null for no profile. */
export async function getProfileAccess(admin: AdminClient, userId: string) {
  const { data, error } = await admin
    .from("profiles")
    .select("role,is_active")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  return data;
}

/** Active admins other than `userId`, to stop the last admin from being removed. */
export async function countOtherActiveAdmins(admin: AdminClient, userId: string): Promise<number> {
  const { count, error } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin")
    .eq("is_active", true)
    .neq("id", userId);
  if (error) throw new Error(`Could not count admins: ${error.message}`);
  return count ?? 0;
}
