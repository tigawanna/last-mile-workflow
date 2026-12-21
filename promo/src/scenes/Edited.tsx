import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Background, Caption, SampleNote } from "../components";
import { short } from "../data";
import { clamp, colors, ease, fonts } from "../theme";

// The SMS as M-Pesa sent it said Ksh2,400.00; the forwarded text says Ksh4,000.00.
const before = `${short.code} Confirmed. Ksh`;
const after = ` sent to SAMPLE PROPERTIES LTD for account D4 on 17/12/26 at 7:12 PM. Transaction cost, Ksh0.00.`;
const original = short.received;
const edited = short.claimed;

const selectAt = 40;
const typeAt = 62;
const typeFrames = 3;
const bankAt = 110;
const verdictAt = 140;

export const Edited: React.FC = () => {
  const frame = useCurrentFrame();
  const bubbleIn = interpolate(frame, [10, 28], [0, 1], { ...clamp, easing: ease.out });
  const selected = frame >= selectAt && frame < typeAt;
  const typed = Math.max(0, Math.min(edited.length, Math.floor((frame - typeAt) / typeFrames)));
  const amount = frame < typeAt ? original : edited.slice(0, typed);
  const caretOn = frame >= typeAt && frame < typeAt + edited.length * typeFrames + 20;
  const caretBlink = Math.floor(frame / 8) % 2 === 0;
  const bankIn = interpolate(frame, [bankAt, bankAt + 18], [0, 1], { ...clamp, easing: ease.out });
  const verdict = interpolate(frame, [verdictAt, verdictAt + 16], [0, 1], {
    ...clamp,
    easing: ease.out,
  });

  return (
    <Background>
      <div style={{ position: "absolute", left: 120, top: 90 }}>
        <Caption
          title="And a forwarded SMS is just text."
          sub="Anyone can change a figure before sending it on. By hand, that shows up weeks later, if someone checks."
          width={1600}
          size={68}
        />
      </div>

      <div
        style={{
          position: "absolute",
          left: 120,
          top: 420,
          width: 820,
          opacity: bubbleIn,
          translate: `${(1 - bubbleIn) * -50}px 0`,
        }}
      >
        <div style={{ fontSize: 22, color: colors.muted, marginBottom: 14 }}>
          Forwarded by {short.sender} · {short.phone}
        </div>
        <div
          style={{
            padding: "28px 32px",
            borderRadius: 26,
            borderTopLeftRadius: 8,
            backgroundColor: colors.chatIn,
            fontSize: 34,
            lineHeight: 1.5,
            boxShadow: "0 24px 60px oklch(0 0 0 / 40%)",
          }}
        >
          {before}
          <span
            style={{
              borderRadius: 6,
              padding: "0 4px",
              margin: "0 -4px",
              backgroundColor: selected ? "oklch(0.55 0.12 250 / 60%)" : "transparent",
              color: frame >= typeAt ? colors.warning : colors.foreground,
              fontWeight: frame >= typeAt ? 650 : 400,
            }}
          >
            {amount}
            {caretOn ? (
              <span
                style={{
                  display: "inline-block",
                  width: 3,
                  height: "1em",
                  marginLeft: 2,
                  translate: "0 0.15em",
                  backgroundColor: colors.foreground,
                  opacity: caretBlink ? 1 : 0,
                }}
              />
            ) : null}
          </span>
          {after}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 1040,
          top: 420,
          width: 760,
          opacity: bankIn,
          translate: `${(1 - bankIn) * 50}px 0`,
        }}
      >
        <div style={{ fontSize: 22, color: colors.muted, marginBottom: 14 }}>
          Bank statement · December 2026
        </div>
        <div
          style={{
            height: 84,
            padding: "0 28px",
            borderRadius: 16,
            display: "flex",
            alignItems: "center",
            gap: 24,
            fontSize: 32,
            backgroundColor: colors.card,
            border: `1px solid ${colors.border}`,
          }}
        >
          <span style={{ fontFamily: fonts.mono, fontWeight: 500 }}>{short.code}</span>
          <span style={{ marginLeft: "auto", fontWeight: 600 }}>Ksh {short.received}</span>
        </div>
        <div
          style={{
            marginTop: 28,
            opacity: verdict,
            scale: String(0.9 + verdict * 0.1),
            transformOrigin: "left center",
          }}
        >
          <div
            style={{
              padding: "18px 24px",
              borderRadius: 16,
              backgroundColor: colors.warningSoft,
              border: `1px solid ${colors.warning}`,
              color: colors.warning,
              fontSize: 28,
              fontWeight: 600,
              lineHeight: 1.4,
            }}
          >
            The SMS says Ksh {short.claimed}.
            <br />
            The bank received Ksh {short.received}.
          </div>
        </div>
      </div>
      <SampleNote />
    </Background>
  );
};
