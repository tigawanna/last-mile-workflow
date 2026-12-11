import { z } from "zod";

import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/api-auth";
import { requireDevTools } from "@/lib/dev/demo-data";
import type { AdminClient } from "@/lib/supabase-admin";

const targetSchema = z.union([z.object({ userId: z.uuid() }), z.object({ tenantId: z.uuid() })]);

/**
 * Real impersonation for demos: returns a one-time magic-link token for the target
 * account, which the browser exchanges for that user's session. RLS then applies
 * exactly as it would for them. A tenant without a login gets one created on the fly.
 * Dev builds only, admins only.
 */
export async function POST(request: Request) {
  try {
    requireDevTools();
    const { user, adminClient } = await requireAdmin(request);
    const parsed = targetSchema.safeParse(await request.json());
    if (!parsed.success) throw new ApiError(400, "Pick a user or tenant.");

    const target =
      "tenantId" in parsed.data
        ? await loginForTenant(adminClient, parsed.data.tenantId)
        : await loginForUser(adminClient, parsed.data.userId);
    if (target.id === user.id) throw new ApiError(400, "You are already signed in as this user.");

    const { data, error } = await adminClient.auth.admin.generateLink({
      type: "magiclink",
      email: target.email,
    });
    if (error) throw new ApiError(500, error.message);

    return Response.json({ tokenHash: data.properties.hashed_token, name: target.name });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

async function loginForUser(admin: AdminClient, userId: string) {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user.email) throw new ApiError(404, "User not found.");
  const { data: profile } = await admin
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .maybeSingle();
  return { id: data.user.id, email: data.user.email, name: profile?.full_name ?? data.user.email };
}

async function loginForTenant(admin: AdminClient, tenantId: string) {
  const { data: tenant, error } = await admin
    .from("tenants")
    .select("id, full_name, whatsapp_name, phone_e164, auth_user_id")
    .eq("id", tenantId)
    .maybeSingle();
  if (error || !tenant) throw new ApiError(404, "Tenant not found.");
  const name = tenant.full_name ?? tenant.whatsapp_name ?? tenant.phone_e164;

  if (tenant.auth_user_id) {
    const existing = await loginForUser(admin, tenant.auth_user_id);
    return { ...existing, name };
  }

  const email = `tenant-${tenant.id.slice(0, 8)}@demo.invalid`;
  // Demo login: the password is the email, like the seeded accounts.
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password: email,
    email_confirm: true,
    app_metadata: { role: "tenant" },
    user_metadata: { full_name: name },
  });
  if (createError || !created.user) {
    throw new ApiError(500, createError?.message ?? "Could not create a login for this tenant.");
  }

  const { error: profileError } = await admin
    .from("profiles")
    .upsert(
      { id: created.user.id, email, full_name: name, role: "tenant", is_active: true },
      { onConflict: "id" },
    );
  if (profileError) throw new ApiError(500, profileError.message);

  const { error: linkError } = await admin
    .from("tenants")
    .update({ auth_user_id: created.user.id })
    .eq("id", tenant.id);
  if (linkError) throw new ApiError(500, linkError.message);

  return { id: created.user.id, email, name };
}
