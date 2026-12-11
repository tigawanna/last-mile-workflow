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

type StaffRole = "admin" | "employee";

async function requireRole(
  request: Request,
  allowed: readonly StaffRole[],
  deniedMessage: string,
): Promise<{ user: User; adminClient: AdminClient; role: StaffRole }> {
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
