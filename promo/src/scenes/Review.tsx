import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Background, BrowserFrame, Caption, KeyCap, Pill } from "../components";
import { clamp, colors, ease } from "../theme";

// Positions inside the 1440x900 screenshot of the review dialog.
const shot = { w: 1440, h: 900 };
const acceptButton = { x: 946, y: 646, w: 98, h: 34 };
const pressAt = 118;

const pct = (value: number, total: number) => `${(value / total) * 100}%`;

const AcceptRing: React.FC = () => {
  const frame = useCurrentFrame();
  const ring = interpolate(frame, [pressAt - 20, pressAt - 8], [0, 1], {
    ...clamp,
    easing: ease.out,
  });
  const pulse = interpolate(frame, [pressAt, pressAt + 24], [0, 1], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: pct(acceptButton.x - acceptButton.w / 2, shot.w),
        top: pct(acceptButton.y - acceptButton.h / 2, shot.h),
        width: pct(acceptButton.w, shot.w),
        height: pct(acceptButton.h, shot.h),
        borderRadius: 10,
        outline: `3px solid ${colors.primary}`,
        outlineOffset: 4 + pulse * 18,
        opacity: ring * (1 - pulse * 0.9),
        backgroundColor: `oklch(0.72 0.12 156 / ${interpolate(frame, [pressAt, pressAt + 4, pressAt + 20], [0, 0.45, 0], clamp)})`,
      }}
    />
  );
};

export const Review: React.FC = () => {
  const frame = useCurrentFrame();
  const zoom = interpolate(frame, [6, 84], [0.86, 1.25], { ...clamp, easing: ease.inOut });
  const frameIn = interpolate(frame, [0, 18], [0, 1], { ...clamp, easing: ease.out });
  const approved = interpolate(frame, [pressAt + 6, pressAt + 22], [0, 1], {
    ...clamp,
    easing: ease.out,
  });
  const keysIn = interpolate(frame, [70, 90], [0, 1], { ...clamp, easing: ease.out });

  return (
    <Background>
      <div
        style={{
          position: "absolute",
          left: 120,
          top: 69,
          scale: String(zoom),
          transformOrigin: "840px 571px",
          opacity: frameIn,
        }}
      >
        <BrowserFrame src="review-dialog" width={1680} path="/review">
          <AcceptRing />
        </BrowserFrame>
      </div>

      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, oklch(0.115 0.008 156 / 97%) 0%, oklch(0.115 0.008 156 / 88%) 20%, transparent 30%)",
        }}
      />

      <div style={{ position: "absolute", left: 120, top: 64 }}>
        <Caption
          title="Next morning, a property agent checks it."
          sub="Accept with one key, or amend what a screenshot misread. Accepted counts as paid until the bank confirms it."
          delay={20}
          width={1100}
          size={52}
        />
      </div>

      <div
        style={{
          position: "absolute",
          right: 120,
          top: 72,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 22,
          opacity: keysIn,
          translate: `0 ${(1 - keysIn) * 20}px`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            fontSize: 26,
            color: colors.muted,
          }}
        >
          <KeyCap label="Enter" pressedAt={pressAt} /> accept
          <KeyCap label="N" /> reject
          <KeyCap label="→" /> skip
        </div>
        <div style={{ height: 52, opacity: approved, scale: String(0.85 + approved * 0.15) }}>
          <Pill tone="success" size={24}>
            QV5UB8ACN4 · paid, awaiting the bank
          </Pill>
        </div>
      </div>
    </Background>
  );
};
