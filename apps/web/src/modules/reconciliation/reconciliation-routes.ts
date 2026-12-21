import { Elysia, t } from "elysia";

import { ApiError } from "@/lib/elysia/errors";
import { adminGuard } from "@/modules/auth/api-auth";
import {
  applyStatement,
  periodStart,
  previewStatement,
  STATEMENTS_BUCKET,
} from "@/modules/reconciliation/run";
import { statementKind } from "@/modules/reconciliation/statement";

const contentTypes = {
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

const MAX_STATEMENT_BYTES = 10 * 1024 * 1024;
/** Room for the multipart boundaries and the `period` field around the file. */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

const applyBody = t.Object(
  {
    period: t.String({ error: "Preview the statement first." }),
    filePath: t.String({ minLength: 1, error: "Preview the statement first." }),
    fileName: t.String({ minLength: 1, error: "Preview the statement first." }),
  },
  { error: "Preview the statement first." },
);

const previewBody = t.Object(
  {
    period: t.String({ error: "Choose the month the statement covers." }),
    file: t.File({ error: "Choose the statement file." }),
  },
  { error: "Choose the statement file." },
);

export const reconciliationRoutes = new Elysia({ prefix: "/reconciliation" })
  .use(adminGuard)
  // Runs after the guard's own parse check and before the body is read: an oversized
  // upload is refused from its Content-Length instead of being buffered first.
  // A chunked upload has no Content-Length; the handler checks its size after parsing.
  .onParse(async ({ request }) => {
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > MAX_STATEMENT_BYTES + MULTIPART_OVERHEAD_BYTES) {
      throw new ApiError(413, "Statements over 10 MB are refused.");
    }
  })
  .post(
    "/apply",
    async ({ request, body, adminClient }) => {
      const { period, filePath, fileName } = body;
      const run = await applyStatement(
        request,
        adminClient,
        periodStart(period.slice(0, 7)),
        filePath,
        fileName,
      );
      return { run };
    },
    { body: applyBody },
  )
  .post(
    "/preview",
    async ({ request, body, user, adminClient }) => {
      const period = periodStart(body.period);
      const file = body.file;
      if (!(file instanceof File) || file.size === 0) {
        throw new ApiError(400, "Choose the statement file.");
      }
      const kind = statementKind(file.name);
      if (!kind) throw new ApiError(400, "Upload the statement as .xlsx or .csv.");
      if (file.size > MAX_STATEMENT_BYTES) {
        throw new ApiError(400, "Statements over 10 MB are refused.");
      }

      const safeName = file.name.replace(/[^A-Za-z0-9._-]+/g, "-");
      const filePath = `${period.slice(0, 7)}/${Date.now()}-${user.id.slice(0, 8)}-${safeName}`;
      const { error: uploadError } = await adminClient.storage
        .from(STATEMENTS_BUCKET)
        .upload(filePath, Buffer.from(await file.arrayBuffer()), {
          contentType: contentTypes[kind],
        });
      if (uploadError) {
        throw new ApiError(500, `Could not store the statement: ${uploadError.message}`);
      }

      return previewStatement(request, adminClient, period, filePath, file.name);
    },
    { body: previewBody },
  );
