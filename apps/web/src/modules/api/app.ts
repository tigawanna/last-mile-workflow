import { Elysia } from "elysia";

import { errorHandler } from "@/lib/elysia/errors";
import { accountingRoutes } from "@/modules/accounting/accounting-routes";
import { devRoutes } from "@/modules/dev/dev-routes";
import { inboundRoutes } from "@/modules/capture/inbound-routes";
import { messageRoutes } from "@/modules/disputes/message-routes";
import { modelRunRoutes } from "@/modules/settings/model-run-routes";
import { reconciliationRoutes } from "@/modules/reconciliation/reconciliation-routes";
import { settingsRoutes } from "@/modules/settings/settings-routes";
import { userRoutes } from "@/modules/users/user-routes";
import { whatsappRoutes } from "@/modules/capture/whatsapp-routes";

/**
 * The whole HTTP API for the Next.js app, mounted by app/api/[[...slugs]]/route.ts.
 * Every route declares its input and return types here, and the browser calls it through
 * the Eden Treaty client in src/data-access-layer/api.ts.
 */
export const app = new Elysia({ prefix: "/api" })
  .use(errorHandler)
  .use(accountingRoutes)
  .use(devRoutes)
  .use(inboundRoutes)
  .use(messageRoutes)
  .use(modelRunRoutes)
  .use(reconciliationRoutes)
  .use(settingsRoutes)
  .use(userRoutes)
  .use(whatsappRoutes);
