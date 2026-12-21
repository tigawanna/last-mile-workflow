import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Background, Caption } from "../components";
import { clamp, colors, ease, fonts } from "../theme";

const rowTop = 380;
const rowH = 150;
const rowGap = 24;
const rowY = (i: number) => rowTop + i * (rowH + rowGap);
const inputX = 120;
const inputW = 560;
const hubX = 780;
const hubW = 300;
const outX = 1180;
const outW = 620;

const TextPreview: React.FC = () => (
  <div
    style={{
      padding: "8px 12px",
      borderRadius: 10,
      backgroundColor: colors.chatIn,
      fontFamily: fonts.mono,
      fontSize: 20,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    }}
  >
    QV5UB8ACN4 Confirmed. Ksh5,000.00 sent to…
  </div>
);

const ScreenshotPreview: React.FC = () => (
  <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
    <div
      style={{
        width: 46,
        height: 70,
        borderRadius: 8,
        border: `2px solid ${colors.borderStrong}`,
        padding: 6,
        display: "flex",
        flexDirection: "column",
        gap: 5,
      }}
    >
      {[80, 100, 60, 90].map((w) => (
        <div
          key={w}
          style={{ height: 5, width: `${w}%`, borderRadius: 3, backgroundColor: colors.subtle }}
        />
      ))}
    </div>
    <span style={{ fontSize: 22, color: colors.muted }}>Photo of the M-Pesa SMS</span>
  </div>
);

const PdfPreview: React.FC = () => (
  <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
    <div
      style={{
        width: 54,
        height: 70,
        borderRadius: 6,
        backgroundColor: "oklch(0.93 0 0)",
        color: "oklch(0.5 0.19 25)",
        fontSize: 15,
        fontWeight: 700,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        paddingBottom: 8,
      }}
    >
      PDF
    </div>
    <span style={{ fontSize: 22, color: colors.muted }}>RTGS or bank transfer slip</span>
  </div>
);

const rows = [
  {
    input: "Text SMS",
    preview: <TextPreview />,
    reader: "Parser",
    result: "Code, amount, account and date, in a second.",
    tone: colors.primary,
  },
  {
    input: "Screenshot",
    preview: <ScreenshotPreview />,
    reader: "AI model",
    result: "Reads the image, once an admin switches it on.",
    tone: "oklch(0.75 0.12 250)",
  },
  {
    input: "Document",
    preview: <PdfPreview />,
    reader: "A person",
    result: "Kept in the capture log, flagged to enter by hand.",
    tone: colors.warning,
  },
] as const;

export const Forward: React.FC = () => {
  const frame = useCurrentFrame();
  const hubIn = interpolate(frame, [44, 62], [0, 1], { ...clamp, easing: ease.out });

  return (
    <Background>
      <div style={{ position: "absolute", left: 120, top: 90 }}>
        <Caption
          title="Now tenants forward it to your WhatsApp Business number."
          sub="Every message is stored first, then read according to what it is."
          width={1680}
          size={66}
        />
      </div>

      <div
        style={{
          position: "absolute",
          left: hubX,
          top: rowTop,
          width: hubW,
          height: rowY(2) + rowH - rowTop,
          borderRadius: 24,
          border: `1px solid ${colors.primary}`,
          backgroundColor: "oklch(0.72 0.12 156 / 8%)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          textAlign: "center",
          opacity: hubIn,
          scale: String(0.94 + hubIn * 0.06),
        }}
      >
        <div style={{ fontSize: 30, fontWeight: 650 }}>WhatsApp Business</div>
        <div style={{ fontSize: 22, color: colors.muted, padding: "0 24px" }}>
          The property office&apos;s number
        </div>
      </div>

      {rows.map((row, i) => {
        const inP = interpolate(frame, [18 + i * 12, 36 + i * 12], [0, 1], {
          ...clamp,
          easing: ease.out,
        });
        const lineIn = interpolate(frame, [62 + i * 14, 80 + i * 14], [0, 1], {
          ...clamp,
          easing: ease.inOut,
        });
        const lineOut = interpolate(frame, [92 + i * 18, 110 + i * 18], [0, 1], {
          ...clamp,
          easing: ease.inOut,
        });
        const outP = interpolate(frame, [104 + i * 18, 122 + i * 18], [0, 1], {
          ...clamp,
          easing: ease.out,
        });
        const y = rowY(i);
        return (
          <div key={row.input}>
            <div
              style={{
                position: "absolute",
                left: inputX,
                top: y,
                width: inputW,
                height: rowH,
                padding: "22px 26px",
                borderRadius: 20,
                backgroundColor: colors.card,
                border: `1px solid ${colors.border}`,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                opacity: inP,
                translate: `${(1 - inP) * -40}px 0`,
              }}
            >
              <div style={{ fontSize: 28, fontWeight: 650 }}>{row.input}</div>
              {row.preview}
            </div>
            {[
              { x: inputX + inputW, w: hubX - inputX - inputW, p: lineIn },
              { x: hubX + hubW, w: outX - hubX - hubW, p: lineOut },
            ].map((line) => (
              <div
                key={line.x}
                style={{
                  position: "absolute",
                  left: line.x + 10,
                  top: y + rowH / 2 - 1.5,
                  width: (line.w - 20) * line.p,
                  height: 3,
                  borderRadius: 2,
                  backgroundColor: row.tone,
                }}
              />
            ))}
            <div
              style={{
                position: "absolute",
                left: outX,
                top: y,
                width: outW,
                height: rowH,
                padding: "22px 26px",
                borderRadius: 20,
                backgroundColor: colors.card,
                border: `1px solid ${colors.border}`,
                borderLeft: `5px solid ${row.tone}`,
                opacity: outP,
                translate: `${(1 - outP) * 40}px 0`,
              }}
            >
              <div style={{ fontSize: 30, fontWeight: 650, color: row.tone }}>{row.reader}</div>
              <div style={{ marginTop: 10, fontSize: 25, lineHeight: 1.35, color: colors.muted }}>
                {row.result}
              </div>
            </div>
          </div>
        );
      })}
    </Background>
  );
};
