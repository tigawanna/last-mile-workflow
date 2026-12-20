"use client";

import type { User } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";

import { sessionQueryOptions } from "@/data-access-layer/auth/auth-mutation-options";
import { profileQueryOptions } from "@/data-access-layer/profiles/profiles-query-options";
import type { AppProfile } from "@/types/database";

export function useCurrentProfile(): {
  user: User | null;
  userId: string | null;
  profile: AppProfile | null;
  isAdmin: boolean;
  isLoading: boolean;
  error: Error | null;
} {
  const sessionQuery = useQuery(sessionQueryOptions);
  const user = sessionQuery.data?.user ?? null;
  const userId = user?.id ?? null;
  const profileQuery = useQuery(profileQueryOptions(userId));
  const profile = profileQuery.data ?? null;

  let error: Error | null = null;
  if (sessionQuery.error instanceof Error) {
    error = sessionQuery.error;
  } else if (profileQuery.error instanceof Error) {
    error = profileQuery.error;
  }

  return {
    user,
    userId,
    profile,
    isAdmin: profile?.role === "admin" && profile.is_active,
    isLoading: sessionQuery.isPending || (!!userId && profileQuery.isPending),
    error,
  };
}
