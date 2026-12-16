import { z } from "zod";

import { accountingSecret, signatureMatches } from "@/lib/accounting/signature";
import { ApiError, apiErrorResponse } from "@/lib/api-auth";
import { requireDevTools } from "@/lib/dev/demo-data";

const batchSchema = z.object({
  export_id: z.string(),
  total_amount: z.number(),
  payments: z.array(z.object({ idempotency_key: z.string(), amount: z.number() })),
});

/**
 * Demo tools: stands in for the accounting system so an export can be shown without
 * one. Checks the signature the way a real receiver should, then answers with what it
 * booked. Stores nothing; the export's own record keeps this response.
 */
export async function POST(request: Request) {
  try {
    requireDevTools();
    const secret = accountingSecret();
    if (!secret) throw new ApiError(500, "Receiver has no ACCOUNTING_WEBHOOK_SECRET.");
    const body = await request.text();
    if (!signatureMatches(body, request.headers.get("x-signature-256"), secret)) {
      throw new ApiError(401, "Signature does not match.");
    }
    const batch = batchSchema.safeParse(JSON.parse(body));
    if (!batch.success) throw new ApiError(422, "Batch does not match the expected shape.");
    const sum = batch.data.payments.reduce((total, payment) => total + payment.amount, 0);
    if (Math.abs(sum - batch.data.total_amount) > 0.005) {
      throw new ApiError(422, "Payment amounts do not add up to total_amount.");
    }
    return Response.json({
      receiver: "demo accounting receiver",
      export_id: batch.data.export_id,
      booked: batch.data.payments.length,
      total_amount: batch.data.total_amount,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
