import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Background, Caption, Pill, SampleNote } from "../components";
import { missingCode, short, statementRows, verifiedCodes } from "../data";
import { clamp, colors, ease, fonts } from "../theme";

const top = 400;
const rowH = 72;
const rowGap = 12;
const leftX = 120;
const leftW = 640;
const rightX = 1180;
const rightW = 620;
const rowY = (i: number) => top + i * (rowH + rowGap) + rowH / 2;
const lineStart = (i: number) => 56 + i * 15;
const disputeAt = 150;
const shortAt = 178;

const toneBackground = {
  danger: "oklch(0.25 0.04 25)",
  warning: "oklch(0.26 0.04 75)",
  none: colors.card,
};
const toneBorder = { danger: colors.destructive, warning: colors.warning, none: colors.border };

const Row: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly tone?: "danger" | "warning";
  readonly children: React.ReactNode;
  readonly appear: number;
  readonly shake?: number;
}> = ({ x, y, w, tone, children, appear, shake = 0 }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y - rowH / 2,
      width: w,
      height: rowH,
      padding: "0 22px",
      borderRadius: 14,
      display: "flex",
      alignItems: "center",
      gap: 18,
      backgroundColor: toneBackground[tone ?? "none"],
      border: `1px solid ${toneBorder[tone ?? "none"]}`,
      fontSize: 28,
      opacity: appear,
      translate: `${shake}px ${(1 - appear) * 24}px`,
    }}
  >
    {children}
  </div>
);

export const Reconcile: React.FC = () => {
  const frame = useCurrentFrame();
  const headIn = interpolate(frame, [14, 32], [0, 1], { ...clamp, easing: ease.out });
  const disputed = interpolate(frame, [disputeAt, disputeAt + 8], [0, 1], clamp);
  const shakeAt = (at: number) =>
    frame >= at && frame < at + 18
      ? Math.sin((frame - at) * 2.2) * 10 * (1 - (frame - at) / 18)
      : 0;
  const flagged = frame >= shortAt;
  let matchIndex = 0;

  return (
    <Background>
      <div style={{ position: "absolute", left: 120, top: 96 }}>
        <Caption
          title="Month end: every code and amount is checked."
          sub="A missing code turns red. A code the bank has, for a different amount, turns amber."
          width={1600}
          size={68}
        />
      </div>

      <div
        style={{
          position: "absolute",
          left: leftX,
          top: top - 64,
          fontSize: 24,
          color: colors.muted,
          opacity: headIn,
        }}
      >
        Verified in the app
      </div>
      <div
        style={{
          position: "absolute",
          left: rightX,
          top: top - 64,
          fontSize: 24,
          color: colors.muted,
          opacity: headIn,
        }}
      >
        Bank statement · December 2026
      </div>

      <svg
        width={1920}
        height={1080}
        style={{ position: "absolute", inset: 0, overflow: "visible" }}
      >
        {verifiedCodes.map((row, i) => {
          const target = statementRows.findIndex((s) => s.code === row.code);
          if (target === -1) {
            const search = interpolate(frame, [lineStart(i), disputeAt], [0, 1], clamp);
            return (
              <line
                key={row.code}
                x1={leftX + leftW}
                y1={rowY(i)}
                x2={leftX + leftW + (rightX - leftX - leftW) * search * 0.7}
                y2={rowY(i)}
                stroke={colors.destructive}
                strokeWidth={3}
                strokeDasharray="8 10"
                opacity={search > 0 ? 1 - disputed * 0.7 : 0}
              />
            );
          }
          const p = interpolate(frame, [lineStart(i), lineStart(i) + 16], [0, 1], {
            ...clamp,
            easing: ease.inOut,
          });
          const x1 = leftX + leftW;
          const x2 = rightX;
          const y1 = rowY(i);
          const y2 = rowY(target);
          const mid = (x1 + x2) / 2;
          return (
            <path
              key={row.code}
              d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`}
              fill="none"
              stroke={row.code === short.code ? colors.warning : colors.primary}
              strokeWidth={3}
              pathLength={1}
              strokeDasharray="1 1"
              strokeDashoffset={1 - p}
              opacity={0.9}
            />
          );
        })}
      </svg>

      {verifiedCodes.map((row, i) => {
        const appear = interpolate(frame, [18 + i * 3, 36 + i * 3], [0, 1], {
          ...clamp,
          easing: ease.out,
        });
        const isMissing = row.code === missingCode;
        const isShort = row.code === short.code;
        const isDisputed = isMissing && disputed > 0;
        const isFlagged = isShort && flagged;
        let status = "Approved";
        let tone: "danger" | "warning" | undefined;
        let pill: "danger" | "warning" | "success" = "success";
        if (isDisputed) {
          status = "Disputed";
          tone = "danger";
          pill = "danger";
        } else if (isFlagged) {
          status = "Insufficient";
          tone = "warning";
          pill = "warning";
        } else if (!isMissing && !isShort && frame >= lineStart(i) + 16) {
          status = "Reconciled";
        }
        return (
          <Row
            key={row.code}
            x={leftX}
            y={rowY(i)}
            w={leftW}
            appear={appear}
            tone={tone}
            shake={(isMissing ? shakeAt(disputeAt) : 0) + (isShort ? shakeAt(shortAt) : 0)}
          >
            <span style={{ fontFamily: fonts.mono, fontWeight: 500 }}>{row.code}</span>
            <span style={{ color: colors.muted }}>Ksh {row.amount}</span>
            <span style={{ marginLeft: "auto" }}>
              <Pill tone={pill}>{status}</Pill>
            </span>
          </Row>
        );
      })}

      {statementRows.map((row, i) => {
        const appear = interpolate(frame, [24 + i * 3, 42 + i * 3], [0, 1], {
          ...clamp,
          easing: ease.out,
        });
        const sourceIndex = verifiedCodes.findIndex((v) => v.code === row.code);
        const lit = sourceIndex >= 0 && frame >= lineStart(sourceIndex) + 14;
        const isShort = row.code === short.code;
        if (lit && !isShort) matchIndex += 1;
        let codeColor = colors.foreground;
        if (lit) codeColor = isShort ? colors.warning : colors.primary;
        return (
          <Row
            key={row.code}
            x={rightX}
            y={rowY(i)}
            w={rightW}
            appear={appear}
            tone={isShort && flagged ? "warning" : undefined}
          >
            <span
              style={{
                fontFamily: fonts.mono,
                fontWeight: 500,
                color: codeColor,
              }}
            >
              {row.code}
            </span>
            <span
              style={{
                color: isShort && flagged ? colors.warning : colors.muted,
                fontWeight: isShort && flagged ? 650 : 400,
                marginLeft: "auto",
              }}
            >
              Ksh {row.amount}
            </span>
          </Row>
        );
      })}

      <div
        style={{
          position: "absolute",
          left: leftX,
          top: rowY(verifiedCodes.length) + 4,
          fontSize: 28,
          color: colors.muted,
          lineHeight: 1.5,
          opacity: interpolate(frame, [shortAt + 12, shortAt + 28], [0, 1], clamp),
        }}
      >
        <span style={{ color: colors.foreground, fontWeight: 600 }}>{matchIndex} match</span> ·{" "}
        <span style={{ color: colors.destructive, fontWeight: 600 }}>1 missing</span>: the bank
        never received {missingCode}.
        <br />
        <span style={{ color: colors.warning, fontWeight: 600 }}>1 short</span>: {short.code}{" "}
        claimed Ksh {short.claimed}, the bank got Ksh {short.received}.
      </div>
      <SampleNote />
    </Background>
  );
};
