import type React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, Caption, Pill, SampleNote } from "../components";
import { hero } from "../data";
import { clamp, colors, ease, fonts } from "../theme";

const message = hero;
const tokens = [message.code, `Ksh${message.amount}`, message.account, "17/12/26", "8:49 PM"];
const tokenStart = (i: number) => 58 + i * 16;

const fields = [
  { label: "M-Pesa code", value: message.code, mono: true },
  { label: "Amount", value: `KES ${message.amount}`, mono: false },
  { label: "Account", value: message.account, mono: true },
  { label: "Paid", value: "17 Dec, 8:49 PM", mono: false },
];

const HighlightedSms: React.FC = () => {
  const frame = useCurrentFrame();
  const text: string = message.text;

  const parts: React.ReactNode[] = [];
  let rest = text;
  tokens.forEach((token, i) => {
    const at = rest.indexOf(token);
    parts.push(rest.slice(0, at));
    const p = interpolate(frame, [tokenStart(i), tokenStart(i) + 10], [0, 1], {
      ...clamp,
      easing: ease.out,
    });
    parts.push(
      <span
        key={token}
        style={{
          color: p > 0.5 ? colors.primary : colors.foreground,
          fontWeight: p > 0.5 ? 600 : 400,
          backgroundImage: `linear-gradient(${colors.primarySoft}, ${colors.primarySoft})`,
          backgroundRepeat: "no-repeat",
          backgroundSize: `${p * 100}% 100%`,
          borderRadius: 6,
          padding: "0 4px",
          margin: "0 -4px",
        }}
      >
        {token}
      </span>,
    );
    rest = rest.slice(at + token.length);
  });
  parts.push(rest);
  return <>{parts}</>;
};

export const Capture: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const bubbleIn = spring({ frame: frame - 18, fps, config: { damping: 16 } });
  const scanY = interpolate(frame, [50, 136], [0, 100], { ...clamp, easing: ease.inOut });
  const scanOpacity = interpolate(frame, [48, 56, 128, 140], [0, 1, 1, 0], clamp);
  const tenantIn = interpolate(frame, [146, 166], [0, 1], { ...clamp, easing: ease.out });
  const statusIn = interpolate(frame, [176, 194], [0, 1], { ...clamp, easing: ease.out });

  return (
    <Background>
      <div style={{ position: "absolute", left: 120, top: 96 }}>
        <Caption
          title="A text SMS is read the moment it lands."
          sub="The code, amount, account and date come out, and the number that sent it finds the tenant."
          delay={0}
          width={1500}
          size={72}
        />
      </div>

      <div
        style={{
          position: "absolute",
          left: 120,
          top: 420,
          width: 760,
          opacity: bubbleIn,
          translate: `${(1 - bubbleIn) * -60}px 0`,
        }}
      >
        <div style={{ fontSize: 22, color: colors.muted, marginBottom: 14 }}>
          WhatsApp · from {message.phone}
        </div>
        <div
          style={{
            position: "relative",
            padding: "28px 32px 22px",
            borderRadius: 26,
            borderTopLeftRadius: 8,
            backgroundColor: colors.chatIn,
            boxShadow: "0 24px 60px oklch(0 0 0 / 40%)",
            overflow: "hidden",
          }}
        >
          <div style={{ fontSize: 34, lineHeight: 1.5 }}>
            <HighlightedSms />
          </div>
          <div style={{ marginTop: 10, fontSize: 20, color: colors.muted, textAlign: "right" }}>
            Forwarded · 8:52 PM
          </div>
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: `${scanY}%`,
              height: 3,
              backgroundColor: colors.primary,
              boxShadow: `0 0 24px 6px ${colors.primarySoft}`,
              opacity: scanOpacity,
            }}
          />
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 980,
          top: 420,
          width: 820,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          {fields.map((field, i) => {
            const p = interpolate(frame, [tokenStart(i) + 6, tokenStart(i) + 24], [0, 1], {
              ...clamp,
              easing: ease.out,
            });
            return (
              <div
                key={field.label}
                style={{
                  padding: "20px 24px",
                  borderRadius: 16,
                  backgroundColor: colors.card,
                  border: `1px solid ${colors.border}`,
                  opacity: p,
                  translate: `${(1 - p) * -50}px 0`,
                }}
              >
                <div style={{ fontSize: 20, color: colors.muted }}>{field.label}</div>
                <div
                  style={{
                    marginTop: 6,
                    fontSize: 36,
                    fontWeight: 600,
                    fontFamily: field.mono ? fonts.mono : fonts.sans,
                    letterSpacing: field.mono ? "0" : "-0.02em",
                  }}
                >
                  {field.value}
                </div>
              </div>
            );
          })}
        </div>
        <div
          style={{
            padding: "20px 24px",
            borderRadius: 16,
            backgroundColor: colors.card,
            border: `1px solid ${colors.border}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            opacity: tenantIn,
            translate: `${(1 - tenantIn) * -50}px 0`,
          }}
        >
          <div>
            <div style={{ fontSize: 20, color: colors.muted }}>Tenant, matched by sender phone</div>
            <div style={{ marginTop: 6, fontSize: 34, fontWeight: 600 }}>{message.sender}</div>
            <div style={{ fontSize: 22, color: colors.muted }}>{message.unit}</div>
          </div>
          <div style={{ opacity: statusIn, scale: String(0.8 + statusIn * 0.2) }}>
            <Pill tone="warning" size={26}>
              Waiting for review
            </Pill>
          </div>
        </div>
      </div>

      <SampleNote />
    </Background>
  );
};
