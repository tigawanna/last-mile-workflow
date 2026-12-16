import { describe, expect, it } from "vite-plus/test";

import {
  buildSamplePayments,
  createSampleProofPdf,
  SAMPLE_PROOF_PATH,
  shouldSeedPayments,
  type SamplePaymentMethod,
  type SamplePaymentStatus,
  UNKNOWN_SENDER_INDEX,
} from "./sample-payments.ts";

const paymentMethods = [
  "m_pesa_paybill",
  "direct_bank_transfer",
  "bank_in_person",
  "bank_receipt",
  "transfer_receipt",
  "m_pesa_confirmation",
  "other",
] as const satisfies readonly SamplePaymentMethod[];

const paymentStatuses = [
  "received",
  "needs_review",
  "approved",
  "rejected",
  "reconciled",
  "disputed",
  "failed",
] as const satisfies readonly SamplePaymentStatus[];

describe("sample payments", () => {
  it("covers dashboard payment fields, methods, statuses, dates, proof, and review metadata", () => {
    const payments = buildSamplePayments(
      "00000000-0000-4000-8000-000000000999",
      new Date("2026-12-10T12:00:00.000Z"),
    );

    expect(payments.length).toBeGreaterThan(0);
    expect(new Set(payments.map((payment) => payment.id)).size).toBe(payments.length);
    expect(new Set(payments.map((payment) => payment.transaction_reference)).size).toBe(
      payments.length,
    );

    const methods = new Set(payments.map((payment) => payment.payment_method));
    const statuses = new Set(payments.map((payment) => payment.status));
    for (const method of paymentMethods) expect(methods.has(method)).toBe(true);
    for (const status of paymentStatuses) expect(statuses.has(status)).toBe(true);

    for (const [index, payment] of payments.entries()) {
      expect(payment.tenant_name.startsWith("Sample ")).toBe(true);
      expect(payment.tenant_phone).toBeTruthy();
      if (index === UNKNOWN_SENDER_INDEX) {
        // An unknown WhatsApp sender: no property or unit until staff identify them.
        expect(payment.property_name).toBeNull();
        expect(payment.status).toBe("needs_review");
      } else {
        expect(payment.property_name?.startsWith("Sample ")).toBe(true);
        expect(payment.unit).toBeTruthy();
      }
      expect(payment.amount).toBeGreaterThan(0);
      expect(payment.currency).toBe("KES");
      if (payment.payment_method.startsWith("m_pesa")) {
        // Shaped like a real M-Pesa code so reconciliation can find it on a statement.
        expect(payment.transaction_reference).toMatch(/^TST[A-Z0-9]{7}$/);
      } else {
        expect(payment.transaction_reference?.startsWith("SAMPLE-")).toBe(true);
      }
      expect(payment.payment_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(payment.rent_period).toBe("2026-12-01");
      expect(payment.notes).toContain("Sample data");
      expect(payment.created_by).toBe("00000000-0000-4000-8000-000000000999");
      expect(payment.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(payment.updated_at).toBe(payment.created_at);
    }

    expect(payments.some((payment) => payment.original_media_path === SAMPLE_PROOF_PATH)).toBe(
      true,
    );
    expect(payments.some((payment) => payment.original_media_path === null)).toBe(true);
    expect(payments.some((payment) => payment.reviewed_by && payment.reviewed_at)).toBe(true);
    expect(payments.some((payment) => !payment.reviewed_by && !payment.reviewed_at)).toBe(true);
  });
});

describe("createSampleProofPdf", () => {
  it("creates a clearly marked PDF document", () => {
    const pdf = Buffer.from(
      createSampleProofPdf([
        "Sample payment proof",
        "This document is clearly illustrative sample data.",
        "No real customer, payment, or transaction is represented.",
      ]),
    ).toString("ascii");

    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("Sample payment proof");
    expect(pdf).toContain("This document is clearly illustrative sample data.");
    expect(pdf).toContain("No real customer, payment, or transaction is represented.");
    expect(pdf).toContain("xref");
    expect(pdf).toContain("trailer");
  });
});

describe("shouldSeedPayments", () => {
  it("seeds empty and under-100 databases unless the requested insert count already exists", () => {
    expect(shouldSeedPayments(0, 12)).toBe(true);
    expect(shouldSeedPayments(1, 12)).toBe(true);
    expect(shouldSeedPayments(99, 12)).toBe(true);
    expect(shouldSeedPayments(50, 1000)).toBe(true);
    expect(shouldSeedPayments(12, 12)).toBe(false);
  });

  it("stops at or above 100, at or above 1000, or when counts match", () => {
    expect(shouldSeedPayments(100, 12)).toBe(false);
    expect(shouldSeedPayments(500, 1000)).toBe(false);
    expect(shouldSeedPayments(999, 12)).toBe(false);
    expect(shouldSeedPayments(999, 1000)).toBe(false);
    expect(shouldSeedPayments(1000, 1000)).toBe(false);
    expect(shouldSeedPayments(1000, 12)).toBe(false);
    expect(shouldSeedPayments(1001, 12)).toBe(false);
  });
});
