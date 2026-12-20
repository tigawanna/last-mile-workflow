import { Elysia } from "elysia";

import { staffGuard } from "@/modules/auth/api-auth";
import { modelRunTotalsSince } from "@/data-access-layer/settings/settings-server-queries";

/** This calendar month's model calls: how many, how many failed, and what they cost. */
export const modelRunRoutes = new Elysia({ prefix: "/model-runs" })
  .use(staffGuard)
  .get("/summary", async ({ adminClient }) => {
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const totals = await modelRunTotalsSince(adminClient, monthStart);
    return { since: monthStart.toISOString(), ...totals };
  });
