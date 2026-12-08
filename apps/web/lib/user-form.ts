import { z } from "zod";

import type { AppRole } from "@/lib/supabase";

export const appRoles = [
  "admin",
  "employee",
] as const satisfies readonly AppRole[];

export const createUserFormSchema = z.object({
  email: z.email("Enter a valid email.").trim(),
  password: z
    .string()
    .min(8, "Temporary password must be at least 8 characters."),
  full_name: z.string().trim().max(200),
  role: z.enum(appRoles),
});

export type CreateUserFormValues = z.infer<typeof createUserFormSchema>;

export function emptyCreateUserForm(): CreateUserFormValues {
  return {
    email: "",
    password: "",
    full_name: "",
    role: "employee",
  };
}
