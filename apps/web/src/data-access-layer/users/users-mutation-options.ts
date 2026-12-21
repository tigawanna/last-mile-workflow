import { mutationOptions } from "@tanstack/react-query";

import { api } from "@/data-access-layer/api";
import { unwrap } from "@/lib/elysia/eden";
import { queryKeys } from "@/data-access-layer/query-keys";
import type { AppRole } from "@/types/database";

export type CreateUserInput = {
  email: string;
  password: string;
  full_name: string;
  role: Exclude<AppRole, "tenant">;
};

export const createUserMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.profiles, "create-user"],
  mutationFn: async (values: CreateUserInput): Promise<void> => {
    await unwrap(api().users.post(values));
  },
});

export const deleteUserMutationOptions = mutationOptions({
  mutationKey: [...queryKeys.profiles, "delete-user"],
  mutationFn: async (id: string): Promise<void> => {
    await unwrap(api().users({ id }).delete());
  },
});
