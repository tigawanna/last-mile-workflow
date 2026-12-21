import type React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, Caption, SampleNote } from "../components";
import { hero, receiptMessage } from "../data";
import { clamp, colors, ease } from "../theme";

const switchAt = 46;
const bubbleAt = 84;
const balance = "KES 10,000";

const Switch: React.FC<{ readonly on: number }> = ({ on }) => (
  <div
    style={{
      width: 76,
      height: 42,
      borderRadius: 21,
      padding: 4,
      flexShrink: 0,
      backgroundColor: on > 0.5 ? colors.primary : colors.cardRaised,
      border: `1px solid ${colors.borderStrong}`,
    }}
  >
    <div
      style={{
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: colors.foreground,
        translate: `${on * 34}px 0`,
      }}
    />
  </div>
);

export const Receipt: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cardIn = interpolate(frame, [12, 30], [0, 1], { ...clamp, easing: ease.out });
  const on = interpolate(frame, [switchAt, switchAt + 8], [0, 1], { ...clamp, easing: ease.out });
  const bubble = spring({ frame: frame - bubbleAt, fps, config: { damping: 16 } });
  const ticks = interpolate(frame, [bubbleAt + 30, bubbleAt + 40], [0, 1], clamp);
  const glow = interpolate(frame, [bubbleAt + 40, bubbleAt + 56], [0, 1], clamp);
  const [lead, tail] = receiptMessage.split(balance);

  return (
    <Background>
      <div style={{ position: "absolute", left: 120, top: 90 }}>
        <Caption
          title="The tenant hears back the same morning."
          sub="Switch it on once in Settings. Every accepted payment then gets a WhatsApp reply with the new balance."
          width={1600}
          size={68}
        />
      </div>

      <div
        style={{
          position: "absolute",
          left: 120,
          top: 430,
          width: 760,
          padding: "30px 34px",
          borderRadius: 22,
          backgroundColor: colors.card,
          border: `1px solid ${colors.border}`,
          opacity: cardIn,
          translate: `0 ${(1 - cardIn) * 30}px`,
        }}
      >
        <div style={{ fontSize: 22, color: colors.muted }}>Settings</div>
        <div style={{ marginTop: 6, fontSize: 34, fontWeight: 650 }}>Payment received message</div>
        <div
          style={{
            marginTop: 26,
            display: "flex",
            alignItems: "center",
            gap: 24,
            padding: "20px 22px",
            borderRadius: 16,
            backgroundColor: colors.background,
          }}
        >
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 27, fontWeight: 600 }}>
              Confirm accepted payments to the tenant
            </div>
            <div style={{ marginTop: 6, fontSize: 22, color: colors.muted }}>
              Off by default. Each message is billed by Meta.
            </div>
          </div>
          <Switch on={on} />
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 1000,
          top: 400,
          width: 800,
          opacity: bubble,
          translate: `${(1 - bubble) * 80}px 0`,
        }}
      >
        <div style={{ fontSize: 22, color: colors.muted, marginBottom: 14, textAlign: "right" }}>
          WhatsApp · to {hero.phone}
        </div>
        <div
          style={{
            padding: "24px 28px 16px",
            borderRadius: 26,
            borderTopRightRadius: 8,
            backgroundColor: colors.chatOut,
            fontSize: 29,
            lineHeight: 1.45,
            boxShadow: "0 24px 60px oklch(0 0 0 / 40%)",
          }}
        >
          {lead}
          <span
            style={{
              fontWeight: 700,
              borderRadius: 6,
              padding: "0 4px",
              backgroundColor: `oklch(0.72 0.12 156 / ${glow * 35}%)`,
            }}
          >
            {balance}
          </span>
          {tail}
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
      </div>
      <SampleNote />
    </Background>
  );
};
