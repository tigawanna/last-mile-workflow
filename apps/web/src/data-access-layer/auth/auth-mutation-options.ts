import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";

import { queryKeys } from "@/src/data-access-layer/query-keys";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export type OAuthProvider = "google" | "github";
export type SignInInput = { email: string; password: string };
export type CreateAccountInput = {
  email: string;
  password: string;
  full_name: string;
};
export type CreateAccountResult = { user: { id: string; email: string } };

export const sessionQueryOptions = queryOptions({
  queryKey: queryKeys.session,
  queryFn: async (): Promise<Session | null> => {
    const supabase = getSupabaseBrowserClient();
    const { data, error } = await supabase.auth.getSession();
    if (error) throw new Error(error.message);
    return data.session;
  },
  staleTime: Infinity,
});

export const signInMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.session, "sign-in"],
  mutationFn: async ({ email, password }: SignInInput): Promise<void> => {
    const supabase = getSupabaseBrowserClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw new Error(error.message);
  },
});

export const signInWithOAuthMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.session, "oauth"],
  mutationFn: async (provider: OAuthProvider): Promise<void> => {
    const supabase = getSupabaseBrowserClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw new Error(error.message);
  },
});

export const createAccountMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.session, "create-account"],
  mutationFn: async (
    input: CreateAccountInput,
  ): Promise<CreateAccountResult> => {
    const response = await fetch("/api/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });

    const result = (await response.json()) as {
      error?: string;
      user?: CreateAccountResult["user"];
    };
    if (!response.ok || !result.user)
      throw new Error(result.error ?? "Unable to create account.");
    return { user: result.user };
  },
});

export const signOutMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.session, "sign-out"],
  mutationFn: async (): Promise<void> => {
    const supabase = getSupabaseBrowserClient();
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
  },
});

export const exchangeOAuthCodeMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.session, "oauth-callback"],
  mutationFn: async (code: string): Promise<void> => {
    const supabase = getSupabaseBrowserClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw new Error(error.message);
  },
});
