"use server";

import { z } from "zod";

import { getSupabaseAdminClient } from "@/lib/supabase/admin";

const createAccountSchema = z.object({
  email: z.email("Enter a valid email address.").trim().toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters."),
  full_name: z.string().trim(),
});

export type CreateAccountInput = z.input<typeof createAccountSchema>;
export type CreateAccountResult =
  | { ok: true; user: { id: string; email: string } }
  | { ok: false; error: string };

// Returns errors instead of throwing: Next.js replaces a thrown error's message with a
// generic one in production builds, and the signup form needs to show the real reason.
export async function createAccount(input: CreateAccountInput): Promise<CreateAccountResult> {
  const parsed = createAccountSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const { email, password, full_name: fullName } = parsed.data;
  const adminClient = getSupabaseAdminClient();

  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "employee" },
    user_metadata: { full_name: fullName },
  });

  if (createError || !created.user) {
    return { ok: false, error: createError?.message ?? "Unable to create account." };
  }

  const { error: profileError } = await adminClient.from("profiles").insert({
    id: created.user.id,
    email: created.user.email ?? email,
    full_name: fullName || null,
    role: "employee",
    // Self-service sign-ups get no access until an admin activates them: an active
    // employee can read every payment.
    is_active: false,
  });

  if (profileError) {
    await adminClient.auth.admin.deleteUser(created.user.id);
    return { ok: false, error: profileError.message };
  }

  return { ok: true, user: { id: created.user.id, email } };
}
