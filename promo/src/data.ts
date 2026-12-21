// Values from the demo seed and from the local app while the screens were captured
// (capture/capture.mjs), so every figure in the video exists there.

export type SmsMessage = {
  readonly sender: string;
  readonly phone: string;
  readonly code: string;
  readonly amount: string;
  readonly account: string;
  readonly date: string;
  readonly time: string;
};

export const smsText = (m: SmsMessage) =>
  `${m.code} Confirmed. Ksh${m.amount} sent to SAMPLE PROPERTIES LTD for account ${m.account} on ${m.date} at ${m.time} New M-PESA balance is Ksh1,250.00. Transaction cost, Ksh0.00.`;

export const inbound: readonly SmsMessage[] = [
  {
    sender: "Sample Amina Njoroge",
    phone: "+254700000001",
    code: "TSTPB00001",
    amount: "2,450.50",
    account: "A1",
    date: "17/12/26",
    time: "9:10 AM",
  },
  {
    sender: "Sample Lydia Chepkoech",
    phone: "+254700000012",
    code: "RKL4S2SGWD",
    amount: "4,000.00",
    account: "C4",
    date: "17/12/26",
    time: "9:35 AM",
  },
  {
    sender: "Sample Brian Wekesa",
    phone: "+254700000013",
    code: "PBTM9SZUM6",
    amount: "5,000.00",
    account: "D2",
    date: "17/12/26",
    time: "9:41 AM",
  },
  {
    sender: "Sample Eunice Achieng",
    phone: "+254700000005",
    code: "VSY5PWWPTX",
    amount: "6,500.00",
    account: "D1",
    date: "17/12/26",
    time: "10:02 AM",
  },
];

/** The payment the video follows, as it appears in the review dialog. */
export const hero = {
  sender: "Sample Joseph Mutiso",
  phone: "+254700000010",
  unit: "Sample Greenfield Court · B1",
  code: "QV5UB8ACN4",
  amount: "5,000.00",
  account: "B1",
  text: "QV5UB8ACN4 Confirmed. Ksh5,000.00 sent to SAMPLE PROPERTIES LTD for account B1 on 17/12/26 at 8:49 PM New M-PESA balance is Ksh10,067.00. Transaction cost, Ksh0.00.",
} as const;

/** The "payment received" message the app sent when the hero payment was accepted. */
export const receiptMessage =
  "Hello Joseph Mutiso, we have received your payment of KES 5,000 (M-Pesa code QV5UB8ACN4) for B1. It is recorded as paid and will be confirmed against our bank statement at the end of the month. Your new balance is KES 10,000. Thank you for being our tenant.";

/** A payment whose message claimed more than the bank received (sample statement). */
export const short = {
  sender: "Sample Irene Nyambura",
  name: "Irene Nyambura",
  phone: "+254700000009",
  code: "CMADBTSKA5",
  claimed: "4,000.00",
  received: "2,400.00",
  date: "17 Dec 2026",
} as const;

export const missingCode = "TSTPB00013";

export type Check = { readonly code: string; readonly amount: string };

export const verifiedCodes: readonly Check[] = [
  { code: hero.code, amount: hero.amount },
  { code: "XAQVKA7352", amount: "5,000.00" },
  { code: short.code, amount: short.claimed },
  { code: "YCK412NDSB", amount: "5,000.00" },
  { code: missingCode, amount: "2,450.00" },
  { code: "AG6424CH0C", amount: "2,500.00" },
];

// Bank statement rows, in the bank's order. TSTPB00013 is not on it, and
// CMADBTSKA5 arrived short.
export const statementRows: readonly Check[] = [
  { code: "AG6424CH0C", amount: "2,500.00" },
  { code: hero.code, amount: hero.amount },
  { code: "RKL4S2SGWD", amount: "4,000.00" },
  { code: short.code, amount: short.received },
  { code: "XAQVKA7352", amount: "5,000.00" },
  { code: "PBTM9SZUM6", amount: "5,000.00" },
  { code: "YCK412NDSB", amount: "5,000.00" },
];
