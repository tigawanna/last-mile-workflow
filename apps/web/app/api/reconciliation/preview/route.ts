import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/api-auth";
import { statementKind } from "@/lib/reconciliation/statement";
import { periodStart, previewStatement, STATEMENTS_BUCKET } from "@/lib/reconciliation/run";

const contentTypes = {
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

/**
 * Upload a bank statement and see what applying it would change. The file is kept in
 * Storage so the apply step (and later, anyone auditing the run) reads the same bytes.
 */
export async function POST(request: Request) {
  try {
    const { user, adminClient } = await requireAdmin(request);
    const form = await request.formData();
    const period = periodStart(form.get("period"));
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new ApiError(400, "Choose the statement file.");
    }
    const kind = statementKind(file.name);
    if (!kind) throw new ApiError(400, "Upload the statement as .xlsx or .csv.");
    if (file.size > 10 * 1024 * 1024) throw new ApiError(400, "Statements over 10 MB are refused.");

    const safeName = file.name.replace(/[^A-Za-z0-9._-]+/g, "-");
    const filePath = `${period.slice(0, 7)}/${Date.now()}-${user.id.slice(0, 8)}-${safeName}`;
    const { error: uploadError } = await adminClient.storage
      .from(STATEMENTS_BUCKET)
      .upload(filePath, Buffer.from(await file.arrayBuffer()), { contentType: contentTypes[kind] });
    if (uploadError)
      throw new ApiError(500, `Could not store the statement: ${uploadError.message}`);

    return Response.json(await previewStatement(request, adminClient, period, filePath, file.name));
  } catch (error) {
    return apiErrorResponse(error);
  }
}
