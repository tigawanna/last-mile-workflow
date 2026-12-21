import { treaty, type Treaty } from "@elysiajs/eden";

import type { app } from "@/modules/api/app";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type ApiClient = Treaty.Create<typeof app>["api"];

function createClient(): ApiClient {
  // The client sends the signed-in user's browser session, so it has no meaning on the
  // server. Server code calls the modules and the data access layer directly.
  if (typeof window === "undefined") {
    throw new Error("api() runs in the browser only. Call the module directly on the server.");
  }
  return treaty<typeof app>(window.location.origin, {
    // Keep dates as the strings the routes' types promise. Eden would otherwise turn any
    // date-like string ("2026-12-01", a payment_date) into a Date and break string code.
    parseDate: false,
    headers: async () => {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase.auth.getSession();
      if (error) throw new Error(error.message);
      const accessToken = data.session?.access_token;
      return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
    },
    onResponse: async (response) => {
      if (response.headers.get("content-disposition")?.startsWith("attachment")) {
        return await response.blob();
      }
    },
  }).api;
}

let client: ApiClient | null = null;

/** The typed Eden Treaty client for this app's own API. Browser only. */
export function api(): ApiClient {
  client ??= createClient();
  return client;
}
