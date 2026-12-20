import "server-only";

import { createClient, type User } from "@supabase/supabase-js";
import { Elysia } from "elysia";

import { ApiError } from "@/lib/elysia/errors";
import type { Database } from "@/lib/supabase/database.types";
import type { AppRole } from "@/types/database";
import { getSupabaseAdminClient, type AdminClient } from "@/lib/supabase/admin";
import { getProfileAccess } from "@/data-access-layer/profiles/profiles-server-queries";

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

type Caller = { user: User; adminClient: AdminClient; role: AppRole | null; isActive: boolean };

/**
 * One session and profile lookup per request. The guards check before the body is
 * parsed and again when they add the caller to the context; both read this entry.
 */
const callers = new WeakMap<Request, Promise<Caller>>();

function identifyCaller(request: Request): Promise<Caller> {
  let caller = callers.get(request);
  if (!caller) {
    caller = lookUpCaller(request);
    callers.set(request, caller);
  }
  return caller;
}

async function lookUpCaller(request: Request): Promise<Caller> {
  const accessToken = bearerToken(request);
  if (!accessToken) {
    throw new ApiError(401, "Authentication required.");
  }

  const adminClient = getSupabaseAdminClient();
  const { data, error } = await adminClient.auth.getUser(accessToken);

  if (error || !data.user) {
    throw new ApiError(401, "Invalid or expired session.");
  }

  const profile = await getProfileAccess(adminClient, data.user.id).catch(() => {
    throw new ApiError(500, "Unable to verify permissions.");
  });
  return {
    user: data.user,
    adminClient,
    role: profile?.role ?? null,
    isActive: profile?.is_active ?? false,
  };
}

async function requireRole(
  request: Request,
  allowed: readonly StaffRole[],
  deniedMessage: string,
): Promise<{ user: User; adminClient: AdminClient; role: StaffRole }> {
  const { user, adminClient, role, isActive } = await identifyCaller(request);
  if (!isActive || (role !== "admin" && role !== "employee") || !allowed.includes(role)) {
    throw new ApiError(403, deniedMessage);
  }
  return { user, adminClient, role };
}

export function requireAdmin(request: Request) {
  return requireRole(request, ["admin"], "Admin access required.");
}

export function requireStaff(request: Request) {
  return requireRole(request, ["admin", "employee"], "Staff access required.");
}

/*
 * Route guards. Each runs twice per request, reading one cached lookup:
 *
 * - `onParse`, before the body is read, so a caller without access is refused before
 *   an upload is streamed into memory. Returning nothing hands the body to Elysia's
 *   normal parser. Requests without a body (GET) skip this step.
 * - `derive`, which adds `user`, `adminClient` and `role` to the handler's context.
 *
 * Both callbacks are declared `async` on purpose: Elysia awaits a hook only when it
 * recognises the function as async, and for a plain arrow it guesses from the source
 * text. Bundlers rewrite `requireAdmin(request)` into a form the guess misses, and
 * Elysia then spreads an unawaited Promise into the context: no 401, and `user` /
 * `adminClient` are undefined in the handler. `as: "scoped"` applies the guard to
 * every route of the plugin that uses it, and to nothing outside that plugin.
 */

/** Admins only. Adds `user`, `adminClient` and `role` to the context. */
export const adminGuard = new Elysia()
  .onParse({ as: "scoped" }, async ({ request }) => {
    await requireAdmin(request);
  })
  .derive({ as: "scoped" }, async ({ request }) => await requireAdmin(request));

/** Admins and employees. Adds `user`, `adminClient` and `role` to the context. */
export const staffGuard = new Elysia()
  .onParse({ as: "scoped" }, async ({ request }) => {
    await requireStaff(request);
  })
  .derive({ as: "scoped" }, async ({ request }) => await requireStaff(request));
