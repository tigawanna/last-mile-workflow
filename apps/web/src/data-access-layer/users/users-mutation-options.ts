import { mutationOptions } from "@tanstack/react-query";

import { queryKeys } from "@/src/data-access-layer/query-keys";
import { getSupabaseBrowserClient, type AppRole } from "@/lib/supabase";

export type CreateUserInput = {
  email: string;
  password: string;
  full_name: string;
  role: AppRole;
};

export const createUserMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.profiles, "create-user"],
  mutationFn: async (values: CreateUserInput): Promise<void> => {
    const response = await fetch("/api/users", {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify(values),
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Unable to create user.");
  },
});

export const deleteUserMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.profiles, "delete-user"],
  mutationFn: async (id: string): Promise<void> => {
    const response = await fetch(`/api/users/${id}`, {
      method: "DELETE",
      headers: await authHeaders(),
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Unable to delete user.");
  },
});

async function authHeaders(): Promise<Record<string, string>> {
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(error.message);
  const accessToken = data.session?.access_token;

  return {
    "Content-Type": "application/json",
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };
}
