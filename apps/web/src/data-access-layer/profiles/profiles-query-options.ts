import { mutationOptions, queryOptions } from "@tanstack/react-query";

import { queryKeys } from "@/data-access-layer/query-keys";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AppProfile } from "@/types/database";

export type ProfileUpdates = Partial<Pick<AppProfile, "full_name" | "role" | "is_active">>;

export function profileQueryOptions(userId: string | null | undefined) {
  return queryOptions({
    queryKey: queryKeys.profile(userId),
    queryFn: async (): Promise<AppProfile | null> => {
      if (!userId) return null;

      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (error) throw new Error(error.message);
      return data;
    },
    enabled: !!userId,
  });
}

export function profilesQueryOptions(enabled = true) {
  return queryOptions({
    queryKey: queryKeys.profiles,
    queryFn: async (): Promise<AppProfile[]> => {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .neq("role", "tenant")
        .order("created_at", { ascending: true });

      if (error) throw new Error(error.message);
      return data ?? [];
    },
    enabled,
  });
}

export const updateProfileMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.profiles, "update"],
  mutationFn: async ({
    userId,
    updates,
  }: {
    userId: string;
    updates: ProfileUpdates;
  }): Promise<void> => {
    const supabase = getSupabaseBrowserClient();
    const { error } = await supabase.from("profiles").update(updates).eq("id", userId);
    if (error) throw new Error(error.message);
  },
});
