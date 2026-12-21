const DEFAULT_COUNTRY_CODE = "254";

/**
 * Normalise a phone number to E.164 (`+254712345678`).
 * Accepts WhatsApp `wa_id` digits (`254712345678`), local Kenyan format
 * (`0712 345 678`), and already-international numbers. Returns null when the
 * result is not a plausible E.164 number.
 */
export function normalizePhone(
  input: string | null | undefined,
  defaultCountryCode = DEFAULT_COUNTRY_CODE,
): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  let digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;

  if (trimmed.startsWith("+")) {
    // Already international.
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    digits = `${defaultCountryCode}${digits.slice(1)}`;
  } else if (digits.length <= 9) {
    digits = `${defaultCountryCode}${digits}`;
  }

  return /^[1-9]\d{6,14}$/.test(digits) ? `+${digits}` : null;
}
