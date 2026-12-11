import { describe, expect, it } from "vite-plus/test";

import { looksLikeMpesa, parseMpesaPaybill } from "./mpesa";

// Synthetic sample from PLAN.md; not a real transaction.
const sample =
  "TST1234567 Confirmed. Ksh500.00 sent to FAKE BANK for account 1234567890 on 8/12/26 at 10:03 AM New M-PESA balance is Ksh119.50. Transaction cost, Ksh5.00.Amount you can transact within the day is 499,445.00. See all your balances now https://example.invalid/redacted\n\n0700 000000";

describe("parseMpesaPaybill", () => {
  it("extracts every field from the paybill confirmation", () => {
    expect(parseMpesaPaybill(sample)).toEqual({
      transactionCode: "TST1234567",
      amount: 500,
      recipient: "FAKE BANK",
      account: "1234567890",
      paymentDate: "2026-12-08",
      paymentTime: "10:03",
      newBalance: 119.5,
      transactionCost: 5,
    });
  });

  it("handles thousands separators, PM times and line breaks from forwarding", () => {
    const parsed = parseMpesaPaybill(
      "TST1234568 Confirmed.\nKsh7,500.00 sent to FAKE BANK for account A-12 on 1/1/27 at 9:15 PM New M-PESA balance is Ksh1,019.50.",
    );
    expect(parsed?.amount).toBe(7500);
    expect(parsed?.account).toBe("A-12");
    expect(parsed?.paymentDate).toBe("2027-01-01");
    expect(parsed?.paymentTime).toBe("21:15");
    expect(parsed?.newBalance).toBe(1019.5);
    expect(parsed?.transactionCost).toBeNull();
  });

  it("treats 12 AM as midnight and 12 PM as noon", () => {
    expect(parseMpesaPaybill(sample.replace("10:03 AM", "12:05 AM"))?.paymentTime).toBe("00:05");
    expect(parseMpesaPaybill(sample.replace("10:03 AM", "12:05 PM"))?.paymentTime).toBe("12:05");
  });

  it("rejects impossible dates and zero amounts", () => {
    expect(parseMpesaPaybill(sample.replace("8/12/26", "31/2/26"))).toBeNull();
    expect(parseMpesaPaybill(sample.replace("Ksh500.00", "Ksh0.00"))).toBeNull();
  });

  it("returns null for other M-Pesa formats and chatter", () => {
    expect(
      parseMpesaPaybill(
        "TST1234569 Confirmed. Ksh100.00 paid to SAMPLE SHOP. on 8/12/26 at 1:00 PM",
      ),
    ).toBeNull();
    expect(parseMpesaPaybill("Hello, I have paid rent")).toBeNull();
  });
});

describe("looksLikeMpesa", () => {
  it("flags M-Pesa-like text so a human sees it when parsing fails", () => {
    expect(looksLikeMpesa("TST1234569 Confirmed. Ksh100.00 paid to SAMPLE SHOP.")).toBe(true);
    expect(looksLikeMpesa("my mpesa failed")).toBe(true);
    expect(looksLikeMpesa("Hello, is the water back?")).toBe(false);
  });
});
