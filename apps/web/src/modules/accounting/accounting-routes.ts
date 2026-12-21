import { Elysia, t } from "elysia";

import { exportToAccounting } from "@/modules/accounting/export";
import { accountingSecret } from "@/modules/accounting/signature";
import { adminGuard } from "@/modules/auth/api-auth";
import { nullable, uuid } from "@/lib/elysia/schemas";

const exportBody = t.Object(
  {
    paymentIds: nullable(t.Array(uuid(), { minItems: 1, maxItems: 500 }), {
      error: "Choose payments to send.",
    }),
  },
  { error: "Choose payments to send." },
);

/** Send verified payments to the accounting webhook. `paymentIds: null` sends all ready. */
export const accountingRoutes = new Elysia({ prefix: "/accounting" })
  .use(adminGuard)
  .post(
    "/export",
    async ({ body, user, adminClient }) => {
      return exportToAccounting(adminClient, user.id, body.paymentIds);
    },
    { body: exportBody },
  )
  .get("/settings", () => ({ secretConfigured: accountingSecret() !== null }));
