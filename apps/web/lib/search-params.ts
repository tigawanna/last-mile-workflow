import { parseAsString, parseAsStringLiteral } from "nuqs";

import { paymentMethodValues } from "./payment-form";
import { paymentViewValues, periodValues } from "./payment-views";

export const paymentMethodFilterValues = ["all", ...paymentMethodValues] as const;

export const periodParam = parseAsStringLiteral(periodValues);
export const paymentViewParam = parseAsStringLiteral(paymentViewValues).withDefault("all");
export const paymentMethodParam =
  parseAsStringLiteral(paymentMethodFilterValues).withDefault("all");
export const searchParam = parseAsString.withDefault("");
export const tenantPhoneParam = parseAsString;

export const tenantFilterValues = ["all", "unpaid", "paid", "unidentified"] as const;
export type TenantFilter = (typeof tenantFilterValues)[number];
export const tenantFilterParam = parseAsStringLiteral(tenantFilterValues).withDefault("all");
