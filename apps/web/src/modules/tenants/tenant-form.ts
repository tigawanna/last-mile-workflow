import { z } from "zod";

import { normalizePhone } from "@/utils/phone";

export const tenantFormSchema = z.object({
  full_name: z.string().trim().min(1, "Enter the tenant's name.").max(200),
  phone: z
    .string()
    .trim()
    .refine(
      (value) => normalizePhone(value) !== null,
      "Enter a valid phone number, e.g. 0712 345 678.",
    ),
  property_name: z.string().trim().max(200),
  unit: z.string().trim().max(100),
  monthly_rent: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || (Number.isFinite(Number(value)) && Number(value) >= 0),
      "Monthly rent must be a positive number.",
    ),
  rent_start_date: z.string(),
});
