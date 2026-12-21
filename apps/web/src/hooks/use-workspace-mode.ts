"use client";

import { useQuery } from "@tanstack/react-query";

import { useCurrentProfile } from "@/hooks/use-current-profile";
import { queryKeys } from "@/data-access-layer/query-keys";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type WorkspaceMode =
  | { kind: "loading" }
  | { kind: "staff"; isAdmin: boolean }
  | { kind: "tenant"; tenantId: string | null; name: string | null };

/** Staff see the review workspace; tenants see their own dashboard. */
export function useWorkspaceMode(): WorkspaceMode {
  const { profile, userId, isAdmin, isLoading } = useCurrentProfile();
  const isTenant = profile?.role === "tenant";

  const ownTenantQuery = useQuery({
    queryKey: [...queryKeys.tenants, "own", userId],
    queryFn: async () => {
      const { data, error } = await getSupabaseBrowserClient()
        .from("tenants")
        .select("id, full_name")
        .eq("auth_user_id", userId ?? "")
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
    enabled: isTenant && !!userId,
  });

  if (isLoading || (isTenant && ownTenantQuery.isPending)) return { kind: "loading" };
  if (isTenant) {
    return {
      kind: "tenant",
      tenantId: ownTenantQuery.data?.id ?? null,
      name: ownTenantQuery.data?.full_name ?? null,
    };
  }
  return { kind: "staff", isAdmin };
}
