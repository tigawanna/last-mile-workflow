"use client";

import { useSyncExternalStore } from "react";

import { getSupabaseBrowserClient } from "@/lib/supabase";
import { postJson } from "@/src/data-access-layer/api";

type StoredImpersonation = {
  /** The admin's own session, restored by "Back to admin". */
  original: { access_token: string; refresh_token: string; name: string };
  /** Who the browser is signed in as now. */
  as: string;
};

const storageKey = "last-mile-workflow.impersonation";
const changeEvent = "last-mile-workflow:impersonation";

function read(): StoredImpersonation | null {
  try {
    const stored = window.localStorage.getItem(storageKey);
    return stored ? (JSON.parse(stored) as StoredImpersonation) : null;
  } catch {
    return null;
  }
}

function write(value: StoredImpersonation | null) {
  if (value) window.localStorage.setItem(storageKey, JSON.stringify(value));
  else window.localStorage.removeItem(storageKey);
  window.dispatchEvent(new Event(changeEvent));
}

let cachedRaw: string | null = null;
let cachedValue: StoredImpersonation | null = null;

function snapshot(): StoredImpersonation | null {
  const raw = window.localStorage.getItem(storageKey);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedValue = read();
  }
  return cachedValue;
}

function subscribe(onChange: () => void) {
  window.addEventListener(changeEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(changeEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useImpersonation(): StoredImpersonation | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/**
 * Sign this browser in as another user (or a tenant, creating their login if needed).
 * The page reloads afterwards so no cached data from the previous user survives.
 */
export async function impersonate(
  target: { userId: string } | { tenantId: string },
  adminName: string,
): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  let current = read();

  // Already someone else: become the admin again first, because only admins may switch.
  if (current) {
    const { data, error } = await supabase.auth.setSession(current.original);
    if (error || !data.session) {
      throw new Error(`Could not restore the admin session: ${error?.message ?? "expired"}`);
    }
    // Restoring may refresh the session, which rotates the refresh token.
    current = {
      ...current,
      original: {
        ...current.original,
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      },
    };
  } else {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new Error("Sign in first.");
    current = {
      original: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        name: adminName,
      },
      as: adminName,
    };
  }

  const { tokenHash, name } = await postJson<{ tokenHash: string; name: string }>(
    "/api/dev/impersonate",
    target,
  );
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (error) throw new Error(error.message);

  write({ original: current.original, as: name });
  window.location.assign("/");
}

export async function stopImpersonating(): Promise<void> {
  const current = read();
  if (!current) return;
  const { error } = await getSupabaseBrowserClient().auth.setSession(current.original);
  write(null);
  if (error) {
    // The saved admin session expired; sign in again.
    await getSupabaseBrowserClient().auth.signOut({ scope: "local" });
  }
  window.location.assign("/");
}
