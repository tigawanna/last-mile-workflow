import "server-only";

import { createClient, type User } from "@supabase/supabase-js";

import type { Database } from "@/lib/database.types";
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

type StaffRole = "admin" | "employee";

function bearerToken(request: Request): string | null {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  return authorization.slice("Bearer ".length).trim() || null;
}

/**
 * A Supabase client that acts as the caller, so RLS and `auth.uid()` apply. Use it for
 * database functions that check who is calling (`reconcile_payments`); the service-role
 * client would bypass those checks.
 */
export function callerClient(request: Request) {
  const token = bearerToken(request);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!token) throw new ApiError(401, "Authentication required.");
  if (!url || !key) throw new Error("Supabase URL + publishable key are not configured.");
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

async function requireRole(
  request: Request,
  allowed: readonly StaffRole[],
  deniedMessage: string,
): Promise<{ user: User; adminClient: AdminClient; role: StaffRole }> {
  const accessToken = bearerToken(request);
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

  const role = profile?.role;
  if (!profile?.is_active || (role !== "admin" && role !== "employee") || !allowed.includes(role)) {
    throw new ApiError(403, deniedMessage);
  }

  return { user: data.user, adminClient, role };
}

export function requireAdmin(request: Request) {
  return requireRole(request, ["admin"], "Admin access required.");
}

export function requireStaff(request: Request) {
  return requireRole(request, ["admin", "employee"], "Staff access required.");
}

export function apiErrorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json({ error: error.message }, { status: error.status });
  }

  const message = error instanceof Error ? error.message : "Unexpected server error.";
  return Response.json({ error: message }, { status: 500 });
}
