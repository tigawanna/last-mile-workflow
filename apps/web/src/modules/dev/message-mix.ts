import { MAX_MESSAGE_CHARS } from "@/modules/capture/mpesa";

/**
 * What the demo tools' "Send messages" mixes in besides clean paybill confirmations.
 * Shared by the panel (labels) and the simulator (which scenarios each turns on). With
 * every option off, only clean payments are sent.
 */
export const messageMixOptions = [
  {
    key: "messy",
    label: "Messy payments",
    description: "Unknown numbers, half payments, Buy Goods messages and resent codes.",
  },
  {
    key: "broken",
    label: "Broken M-Pesa texts",
    description:
      "Code cut short or amounts deleted. One resend reply; the same tenant's next broken text is flagged.",
  },
  {
    key: "several",
    label: "Several payments in one message",
    description: "Two to four confirmations pasted together. Each becomes its own payment.",
  },
  {
    key: "chatter",
    label: "Chatter and gibberish",
    description: "Everyday messages, keyboard mash and voice notes. Ignored.",
  },
  {
    key: "too_long",
    label: "Overlong messages",
    description: `Pasted chat logs over ${MAX_MESSAGE_CHARS.toLocaleString("en-KE")} characters. Flagged without being read.`,
  },
  {
    key: "screenshots",
    label: "Screenshots",
    description: "Readable M-Pesa screenshots. Needs model reading turned on in Settings.",
  },
  {
    key: "unreadable_files",
    label: "Unreadable attachments",
    description: "Cropped screenshots and PDFs. Flagged for staff straight away, never answered.",
  },
] as const;

export type MessageMixKey = (typeof messageMixOptions)[number]["key"];

export const messageMixKeys = messageMixOptions.map((option) => option.key) as [
  MessageMixKey,
  ...MessageMixKey[],
];
