import type React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, Caption, SampleNote } from "../components";
import { short } from "../data";
import { clamp, colors, ease, fonts } from "../theme";

type Part = string | { readonly key: string; readonly value: string };

// The "amount short" notice from /disputes (default wording), filled for the payment
// the sample statement listed for less than the tenant's message said.
const template: readonly Part[] = [
  "Hello ",
  { key: "tenant_name", value: short.name },
  ", we received your payment message for ",
  { key: "code", value: short.code },
  " showing KES ",
  { key: "amount", value: "4,000" },
  ", but the bank statement shows only KES ",
  { key: "statement_amount", value: "2,400" },
  " for that payment on ",
  { key: "payment_date", value: short.date },
  ". Kindly check that you sent us the original M-Pesa message, or contact our office so we can sort this out.",
];

const noticeText = template.map((part) => (typeof part === "string" ? part : part.value)).join("");

const pressAt = 128;

const fillAt = (i: number) => 52 + i * 12;

const Placeholder: React.FC<{
  readonly name: string;
  readonly value: string;
  readonly at: number;
}> = ({ name, value, at }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [at, at + 12], [0, 1], { ...clamp, easing: ease.out });
  const filled = p > 0.5;
  return (
    <span
      style={{
        display: "inline-block",
        padding: "0 8px",
        margin: "2px 0",
        borderRadius: 8,
        fontFamily: filled ? fonts.sans : fonts.mono,
        fontSize: filled ? 34 : 28,
        fontWeight: filled ? 600 : 500,
        color: filled ? colors.primary : colors.warning,
        backgroundColor: filled ? colors.primarySoft : colors.warningSoft,
        rotate: `x ${filled ? (1 - p) * 90 : p * 90}deg`,
      }}
    >
      {filled ? value : `{${name}}`}
    </span>
  );
};

export const Notice: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cardIn = interpolate(frame, [10, 30], [0, 1], { ...clamp, easing: ease.out });
  const bubble = spring({ frame: frame - (pressAt + 14), fps, config: { damping: 16 } });
  const ticks = interpolate(frame, [pressAt + 40, pressAt + 50], [0, 1], clamp);
  const buttonIn = interpolate(frame, [pressAt - 30, pressAt - 14], [0, 1], clamp);
  const press = interpolate(frame, [pressAt, pressAt + 3, pressAt + 10], [0, 1, 0], clamp);
  let slot = 0;

  return (
    <Background>
      <div style={{ position: "absolute", left: 120, top: 96 }}>
        <Caption
          title="A different amount? One click asks the tenant."
          sub="The notice is written once with placeholders. Each tenant gets their own figures on WhatsApp."
          width={1600}
          size={72}
        />
      </div>

      <div
        style={{
          position: "absolute",
          left: 120,
          top: 380,
          width: 860,
          padding: "30px 36px",
          borderRadius: 22,
          backgroundColor: colors.card,
          border: `1px solid ${colors.border}`,
          opacity: cardIn,
          translate: `0 ${(1 - cardIn) * 30}px`,
        }}
      >
        <div style={{ fontSize: 22, color: colors.muted, marginBottom: 16 }}>
          Notice template · Amount short
        </div>
        <div style={{ fontSize: 30, lineHeight: 1.6 }}>
          {template.map((part) => {
            if (typeof part === "string") return <span key={part}>{part}</span>;
            const at = fillAt(slot);
            slot += 1;
            return <Placeholder key={part.key} name={part.key} value={part.value} at={at} />;
          })}
        </div>
        <div
          style={{
            marginTop: 24,
            display: "flex",
            justifyContent: "flex-end",
            opacity: buttonIn,
          }}
        >
          <div
            style={{
              padding: "14px 26px",
              borderRadius: 12,
              fontSize: 26,
              fontWeight: 650,
              color: colors.primaryForeground,
              backgroundColor: colors.primary,
              scale: String(1 - press * 0.06),
              boxShadow: `0 0 0 ${press * 10}px oklch(0.72 0.12 156 / 30%)`,
            }}
          >
            Send to 1 tenant
          </div>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 1080,
          top: 440,
          width: 720,
          opacity: bubble,
          translate: `${(1 - bubble) * 80}px 0`,
        }}
      >
        <div style={{ fontSize: 22, color: colors.muted, marginBottom: 14, textAlign: "right" }}>
          WhatsApp · to {short.phone}
        </div>
        <div
          style={{
            padding: "24px 28px 16px",
            borderRadius: 26,
            borderTopRightRadius: 8,
            backgroundColor: colors.chatOut,
            fontSize: 28,
            lineHeight: 1.45,
            boxShadow: "0 24px 60px oklch(0 0 0 / 40%)",
          }}
        >
          {noticeText}
          <div
            style={{
              marginTop: 8,
              fontSize: 20,
              color: "oklch(0.85 0.03 165)",
              textAlign: "right",
            }}
          >
            Sent <span style={{ color: "oklch(0.8 0.12 230)", opacity: ticks }}>✓✓</span>
          </div>
        </div>
        <div
          style={{
            marginTop: 20,
            fontSize: 24,
            color: colors.muted,
            textAlign: "right",
            opacity: interpolate(frame, [pressAt + 50, pressAt + 66], [0, 1], clamp),
          }}
        >
          Logged on the payment. Missing codes get their own notice the same way.
        </div>
      </div>
      <SampleNote />
    </Background>
  );
};
