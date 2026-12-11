import { z } from "zod";

import { ApiError, apiErrorResponse, requireStaff } from "@/lib/api-auth";
import { capturePaymentManually } from "@/lib/capture/process";
import { paymentMethodValues } from "@/lib/payment-form";

const manualPaymentSchema = z.object({
  amount: z.number().positive("Enter the amount paid."),
  transaction_reference: z.string().trim().max(300).nullable(),
  payment_date: z.iso.date("Enter the payment date."),
  payment_method: z.enum(paymentMethodValues),
});

/** Staff enter a payment by hand for a message the parser could not read. */
export async function POST(request: Request, context: RouteContext<"/api/inbound/[id]/payment">) {
  try {
    const { user, adminClient } = await requireStaff(request);
    const { id } = await context.params;
    const parsed = manualPaymentSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Check the payment details.");
    }
    const result = await capturePaymentManually(
      adminClient,
      id,
      {
        amount: parsed.data.amount,
        transactionReference: parsed.data.transaction_reference,
        paymentDate: parsed.data.payment_date,
        paymentMethod: parsed.data.payment_method,
      },
      user.id,
    );
    return Response.json(result, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
