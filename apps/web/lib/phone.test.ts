import { describe, expect, it } from "vite-plus/test";

import { normalizePhone } from "./phone";

describe("normalizePhone", () => {
  it("normalises WhatsApp wa_id digits, local and international formats", () => {
    expect(normalizePhone("254712345678")).toBe("+254712345678");
    expect(normalizePhone("0712 345 678")).toBe("+254712345678");
    expect(normalizePhone("+254 712-345-678")).toBe("+254712345678");
    expect(normalizePhone("00254712345678")).toBe("+254712345678");
    expect(normalizePhone("712345678")).toBe("+254712345678");
  });

  it("rejects empty and implausible input", () => {
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone("abc")).toBeNull();
    expect(normalizePhone("+0123")).toBeNull();
  });
});
