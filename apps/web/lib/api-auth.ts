import "server-only";

import type { User } from "@supabase/supabase-js";

import { getSupabaseAdminClient, type AdminClient } from "@/lib/supabase-admin";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function requireAdmin(request: Request): Promise<{
  user: User;
  adminClient: AdminClient;
}> {
  const authorization = request.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    throw new ApiError(401, "Authentication required.");
  }

  const accessToken = authorization.slice("Bearer ".length).trim();
  if (!accessToken) {
    throw new ApiError(401, "Authentication required.");
  }

  const adminClient = getSupabaseAdminClient();
  const { data, error } = await adminClient.auth.getUser(accessToken);

  if (error || !data.user) {
    throw new ApiError(401, "Invalid or expired session.");
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("role,is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError) {
    throw new ApiError(500, "Unable to verify permissions.");
  }

  if (profile?.role !== "admin" || !profile.is_active) {
    throw new ApiError(403, "Admin access required.");
  }

  return { user: data.user, adminClient };
}

export function apiErrorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json({ error: error.message }, { status: error.status });
  }

  const message =
    error instanceof Error ? error.message : "Unexpected server error.";
  return Response.json({ error: message }, { status: 500 });
}
