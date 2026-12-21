import type React from "react";
import { Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { clamp, colors, ease, fonts } from "./theme";

/** 0 → 1 over `duration` frames starting at `delay`, eased out. */
export const useEnter = (delay: number, duration = 18) => {
  const frame = useCurrentFrame();
  return interpolate(frame, [delay, delay + duration], [0, 1], { ...clamp, easing: ease.out });
};

export const Background: React.FC<{ readonly children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      backgroundColor: colors.backgroundDeep,
      backgroundImage:
        "radial-gradient(1200px 700px at 78% 18%, oklch(0.72 0.12 156 / 9%), transparent 70%)",
      fontFamily: fonts.sans,
      color: colors.foreground,
      overflow: "hidden",
    }}
  >
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundImage:
          "linear-gradient(oklch(1 0 0 / 3%) 1px, transparent 1px), linear-gradient(90deg, oklch(1 0 0 / 3%) 1px, transparent 1px)",
        backgroundSize: "64px 64px",
        maskImage: "radial-gradient(ellipse at center, black 30%, transparent 80%)",
      }}
    />
    {children}
  </div>
);

/**
 * The app's logo, drawn from .assets-toolbox/assets/icon-compose/compose.svg (the source
 * of the favicons), on the brand's dark tile. Same drawing as apps/web brand-mark.tsx.
 */
export const LogoMark: React.FC<{ readonly size: number }> = ({ size }) => (
  <svg
    width={size}
    height={size}
    viewBox="-436.33 263.15 194 194"
    style={{ borderRadius: size * 0.22, flexShrink: 0, display: "block" }}
  >
    <rect x="-436.33" y="263.15" width="194" height="194" fill="#221702" />
    <g transform="translate(-97.077667 -3.10238)">
      <g
        transform="translate(15.248269 4.505277) matrix(4.246673 0 0 4.59321 -325.444725 280.666042)"
        fill="#f59e0b"
        stroke="#ef4444"
      >
        <polygon points="23.59 19.41 26 22 21 22 21 24 26 24 23.59 26.59 25 28 30 23 25 18 23.59 19.41" />
        <path d="M13,6A9,9,0,0,0,5.52,20l1.66-1.11A7,7,0,1,1,13,22H2v2H13A9,9,0,0,0,13,6Z" />
      </g>
      <path
        d="M44 29L45.2 31.8L48 33L45.2 34.2L44 37L42.8 34.2L40 33L42.8 31.8L44 29Z"
        fill="#ef4444"
        transform="matrix(6.740221 0 0 5.370559 -553.648771 175.323778)"
      />
    </g>
  </svg>
);

/** Headline plus optional supporting line, revealed word by word. */
export const Caption: React.FC<{
  readonly title: string;
  readonly sub?: string;
  readonly delay?: number;
  readonly align?: "left" | "center";
  readonly width?: number;
  readonly size?: number;
}> = ({ title, sub, delay = 0, align = "left", width = 900, size = 76 }) => {
  const frame = useCurrentFrame();
  const words = title.split(" ");
  const subStart = delay + words.length * 2 + 10;
  return (
    <div style={{ width, textAlign: align }}>
      <div
        style={{
          fontSize: size,
          fontWeight: 650,
          lineHeight: 1.06,
          letterSpacing: "-0.035em",
        }}
      >
        {words.map((word, i) => {
          const p = interpolate(frame, [delay + i * 2, delay + i * 2 + 16], [0, 1], {
            ...clamp,
            easing: ease.out,
          });
          return (
            <span
              key={`${word}-${i}`}
              style={{
                display: "inline-block",
                opacity: p,
                translate: `0 ${(1 - p) * 28}px`,
                filter: `blur(${(1 - p) * 8}px)`,
                marginRight: "0.24em",
              }}
            >
              {word}
            </span>
          );
        })}
      </div>
      {sub ? (
        <div
          style={{
            marginTop: 26,
            fontSize: 36,
            lineHeight: 1.35,
            color: colors.muted,
            opacity: interpolate(frame, [subStart, subStart + 18], [0, 1], clamp),
            translate: `0 ${interpolate(frame, [subStart, subStart + 18], [16, 0], { ...clamp, easing: ease.out })}px`,
          }}
        >
          {sub}
        </div>
      ) : null}
    </div>
  );
};

/** A dark browser window holding a real screenshot of the app. */
export const BrowserFrame: React.FC<{
  readonly src: string;
  readonly width: number;
  readonly path: string;
  readonly style?: React.CSSProperties;
  readonly children?: React.ReactNode;
}> = ({ src, width, path, style, children }) => {
  const height = (width * 900) / 1440;
  return (
    <div
      style={{
        width,
        borderRadius: 18,
        overflow: "hidden",
        border: `1px solid ${colors.borderStrong}`,
        backgroundColor: colors.card,
        boxShadow: "0 40px 120px oklch(0 0 0 / 55%), 0 0 0 1px oklch(0 0 0 / 40%)",
        ...style,
      }}
    >
      <div
        style={{
          height: 44,
          display: "flex",
          alignItems: "center",
          gap: 9,
          padding: "0 18px",
          borderBottom: `1px solid ${colors.border}`,
          backgroundColor: "oklch(0.18 0 0)",
        }}
      >
        {["oklch(0.65 0.18 25)", "oklch(0.8 0.15 85)", "oklch(0.72 0.15 150)"].map((c) => (
          <div key={c} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c }} />
        ))}
        <div
          style={{
            marginLeft: 18,
            flex: 1,
            maxWidth: 520,
            height: 26,
            borderRadius: 7,
            backgroundColor: "oklch(0.24 0 0)",
            color: colors.muted,
            fontFamily: fonts.mono,
            fontSize: 14,
            display: "flex",
            alignItems: "center",
            padding: "0 12px",
          }}
        >
          localhost:7000{path}
        </div>
      </div>
      <div style={{ position: "relative", width, height }}>
        <Img src={staticFile(`screens/${src}.png`)} style={{ width, height, display: "block" }} />
        {children}
      </div>
    </div>
  );
};

export const KeyCap: React.FC<{
  readonly label: string;
  readonly pressedAt?: number;
  readonly size?: number;
}> = ({ label, pressedAt, size = 30 }) => {
  const frame = useCurrentFrame();
  const press =
    pressedAt === undefined
      ? 0
      : interpolate(frame, [pressedAt, pressedAt + 3, pressedAt + 10], [0, 1, 0], clamp);
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: size * 1.9,
        height: size * 1.9,
        padding: `0 ${size * 0.6}px`,
        borderRadius: size * 0.38,
        fontFamily: fonts.mono,
        fontSize: size,
        fontWeight: 500,
        color: colors.foreground,
        backgroundColor: press > 0.1 ? colors.primaryDeep : colors.cardRaised,
        border: `1px solid ${colors.borderStrong}`,
        boxShadow: `0 ${6 - press * 5}px 0 oklch(0.1 0 0)`,
        translate: `0 ${press * 5}px`,
      }}
    >
      {label}
    </span>
  );
};

export const Pill: React.FC<{
  readonly tone: "success" | "warning" | "danger" | "neutral";
  readonly children: React.ReactNode;
  readonly size?: number;
}> = ({ tone, children, size = 22 }) => {
  const palette = {
    success: [colors.primarySoft, colors.primary],
    warning: [colors.warningSoft, colors.warning],
    danger: [colors.destructiveSoft, colors.destructive],
    neutral: ["oklch(1 0 0 / 7%)", colors.muted],
  }[tone];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        padding: `${size * 0.22}px ${size * 0.6}px`,
        borderRadius: 999,
        backgroundColor: palette[0],
        color: palette[1],
        fontSize: size,
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
};

export const SampleNote: React.FC = () => {
  const { width } = useVideoConfig();
  return (
    <div
      style={{
        position: "absolute",
        right: width * 0.045,
        bottom: 44,
        fontSize: 20,
        color: colors.subtle,
        fontFamily: fonts.mono,
      }}
    >
      Sample data from the demo seed
    </div>
  );
};
