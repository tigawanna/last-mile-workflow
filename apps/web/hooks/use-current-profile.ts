"use client";

import { useQuery } from "@tanstack/react-query";
import type { Session, User } from "@supabase/supabase-js";

import { queryKeys } from "@/lib/query-keys";
import { getSupabaseBrowserClient, type AppProfile } from "@/lib/supabase";

export function useCurrentProfile(): {
  user: User | null;
  userId: string | null;
  profile: AppProfile | null;
  isAdmin: boolean;
  isLoading: boolean;
  error: Error | null;
} {
  const supabase = getSupabaseBrowserClient();

  const sessionQuery = useQuery({
    queryKey: queryKeys.session,
    queryFn: async (): Promise<Session | null> => {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw new Error(error.message);
      return data.session;
    },
    staleTime: Infinity,
  });

  const user = sessionQuery.data?.user ?? null;
  const userId = user?.id ?? null;

  const profileQuery = useQuery({
    queryKey: queryKeys.profile(userId),
    queryFn: async (): Promise<AppProfile | null> => {
      if (!userId) return null;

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

  const profile = profileQuery.data ?? null;

  return {
    user,
    userId,
    profile,
    isAdmin: profile?.role === "admin" && profile.is_active,
    isLoading: sessionQuery.isPending || (!!userId && profileQuery.isPending),
    error:
      sessionQuery.error instanceof Error
        ? sessionQuery.error
        : profileQuery.error instanceof Error
          ? profileQuery.error
          : null,
  };
}
