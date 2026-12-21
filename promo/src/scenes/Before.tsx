import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Background, Caption } from "../components";
import { hero } from "../data";
import { clamp, colors, ease, fonts } from "../theme";

// The manual flow the app replaces, as property agents described it.
const steps = [
  { title: "Tenant pays", detail: "The bank's Paybill, on M-Pesa" },
  { title: "M-Pesa SMS", detail: "Code, amount and date", chip: `${hero.code} · Ksh5,000` },
  { title: "Forwarded", detail: "To the property agent's phone" },
  { title: "Who sent it?", detail: "The agent searches their contacts" },
  { title: "Typed in", detail: "Into the accounting software, by hand" },
] as const;

const left = 120;
const cardW = 300;
const gap = 44;
const cardTop = 330;
const cardH = 250;
const stepAt = (i: number) => 26 + i * 20;
const barTop = 700;
const barAt = 136;
const statementX = left + 3 * (cardW + gap);
const statementAt = 214;

export const Before: React.FC = () => {
  const frame = useCurrentFrame();
  const bar = interpolate(frame, [barAt, barAt + 90], [0, 1], { ...clamp, easing: ease.inOut });
  const barIn = interpolate(frame, [barAt - 10, barAt + 8], [0, 1], clamp);
  const statementIn = interpolate(frame, [statementAt, statementAt + 18], [0, 1], {
    ...clamp,
    easing: ease.out,
  });
  // Stripes crawl along the bar while it waits.
  const crawl = (frame * 1.6) % 40;

  return (
    <Background>
      <div style={{ position: "absolute", left, top: 90 }}>
        <Caption
          title="Before: every rent payment was typed in by hand."
          sub="Five manual steps for each SMS, then a wait for the bank statement."
          width={1600}
          size={68}
        />
      </div>

      {steps.map((step, i) => {
        const p = interpolate(frame, [stepAt(i), stepAt(i) + 16], [0, 1], {
          ...clamp,
          easing: ease.out,
        });
        const arrow = interpolate(frame, [stepAt(i) + 8, stepAt(i) + 22], [0, 1], clamp);
        const x = left + i * (cardW + gap);
        return (
          <div key={step.title}>
            <div
              style={{
                position: "absolute",
                left: x,
                top: cardTop,
                width: cardW,
                height: cardH,
                padding: "24px 26px",
                borderRadius: 20,
                backgroundColor: colors.card,
                border: `1px solid ${colors.border}`,
                opacity: p,
                translate: `0 ${(1 - p) * 30}px`,
              }}
            >
              <div style={{ fontFamily: fonts.mono, fontSize: 22, color: colors.subtle }}>
                0{i + 1}
              </div>
              <div style={{ marginTop: 10, fontSize: 34, fontWeight: 650 }}>{step.title}</div>
              <div style={{ marginTop: 8, fontSize: 24, lineHeight: 1.35, color: colors.muted }}>
                {step.detail}
              </div>
              {"chip" in step ? (
                <div
                  style={{
                    marginTop: 14,
                    display: "inline-block",
                    padding: "4px 10px",
                    borderRadius: 8,
                    backgroundColor: colors.chatIn,
                    fontFamily: fonts.mono,
                    fontSize: 18,
                    whiteSpace: "nowrap",
                  }}
                >
                  {step.chip}
                </div>
              ) : null}
            </div>
            {i < steps.length - 1 ? (
              <div
                style={{
                  position: "absolute",
                  left: x + cardW + 8,
                  top: cardTop + cardH / 2 - 16,
                  width: gap - 16,
                  fontSize: 30,
                  color: colors.subtle,
                  opacity: arrow,
                  textAlign: "center",
                }}
              >
                →
              </div>
            ) : null}
          </div>
        );
      })}

      <div
        style={{
          position: "absolute",
          left,
          top: barTop,
          width: statementX - left - gap,
          opacity: barIn,
        }}
      >
        <div style={{ fontSize: 26, color: colors.muted, marginBottom: 14 }}>
          Recorded, but not confirmed. It stays pending until month end.
        </div>
        <div
          style={{
            height: 56,
            borderRadius: 14,
            border: `1px solid ${colors.borderStrong}`,
            overflow: "hidden",
            backgroundColor: colors.card,
          }}
        >
          <div
            style={{
              width: `${bar * 100}%`,
              height: "100%",
              backgroundColor: colors.warningSoft,
              backgroundImage: `repeating-linear-gradient(135deg, transparent 0 14px, oklch(0.78 0.14 75 / 22%) 14px 20px)`,
              backgroundPosition: `${crawl}px 0`,
              display: "flex",
              alignItems: "center",
              paddingLeft: 22,
              fontSize: 24,
              fontWeight: 600,
              color: colors.warning,
              whiteSpace: "nowrap",
            }}
          >
            Pending · days to weeks
          </div>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: statementX,
          top: barTop - 10,
          width: 2 * cardW + gap,
          padding: "24px 28px",
          borderRadius: 20,
          backgroundColor: colors.card,
          border: `1px solid ${colors.borderStrong}`,
          opacity: statementIn,
          translate: `${(1 - statementIn) * 40}px 0`,
        }}
      >
        <div style={{ fontSize: 30, fontWeight: 650 }}>The bank statement arrives</div>
        {["Did the payment happen at all?", "Is the amount the one in the SMS?"].map(
          (question, i) => {
            const q = interpolate(
              frame,
              [statementAt + 20 + i * 16, statementAt + 34 + i * 16],
              [0, 1],
              {
                ...clamp,
                easing: ease.out,
              },
            );
            return (
              <div
                key={question}
                style={{
                  marginTop: 14,
                  fontSize: 26,
                  color: colors.muted,
                  opacity: q,
                  translate: `${(1 - q) * 20}px 0`,
                }}
              >
                <span style={{ color: colors.warning, fontWeight: 700, marginRight: 12 }}>?</span>
                {question}
              </div>
            );
          },
        )}
      </div>
    </Background>
  );
};
