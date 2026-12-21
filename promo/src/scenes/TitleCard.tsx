import type React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, LogoMark } from "../components";
import { clamp, colors, ease } from "../theme";

export const TitleCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logo = spring({ frame: frame - 2, fps, config: { damping: 14, mass: 0.8 } });
  const name = interpolate(frame, [10, 30], [0, 1], { ...clamp, easing: ease.out });
  const line = interpolate(frame, [26, 46], [0, 1], { ...clamp, easing: ease.out });

  return (
    <Background>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
          <div style={{ scale: String(logo), rotate: `${(1 - logo) * -20}deg` }}>
            <LogoMark size={150} />
          </div>
          <div
            style={{
              fontSize: 128,
              fontWeight: 700,
              letterSpacing: "-0.045em",
              opacity: name,
              translate: `${(1 - name) * -30}px 0`,
              clipPath: `inset(0 ${(1 - name) * 100}% 0 0)`,
            }}
          >
            Last Mile Workflow
          </div>
        </div>
        <div
          style={{
            marginTop: 44,
            fontSize: 44,
            color: colors.muted,
            opacity: line,
            translate: `0 ${(1 - line) * 18}px`,
          }}
        >
          Rent payments from WhatsApp to the bank statement, without retyping.
        </div>
      </div>
    </Background>
  );
};
