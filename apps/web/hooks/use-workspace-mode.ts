"use client";

import { useQuery } from "@tanstack/react-query";

import { useViewAs } from "@/components/view-as";
import { useCurrentProfile } from "@/hooks/use-current-profile";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { queryKeys } from "@/src/data-access-layer/query-keys";

export type WorkspaceMode =
  | { kind: "loading" }
  | { kind: "staff"; isAdmin: boolean }
  | { kind: "tenant"; tenantId: string | null; preview: boolean; name: string | null };

/** Staff see the review workspace; tenants (or an admin previewing one) see their own dashboard. */
export function useWorkspaceMode(): WorkspaceMode {
  const { profile, userId, isAdmin, isLoading } = useCurrentProfile();
  const { tenant: previewTenant } = useViewAs();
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
      preview: false,
      name: ownTenantQuery.data?.full_name ?? null,
    };
  }
  if (previewTenant) {
    return { kind: "tenant", tenantId: previewTenant.id, preview: true, name: previewTenant.name };
  }
  return { kind: "staff", isAdmin };
}
