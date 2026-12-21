import { loadFont as loadGeist } from "@remotion/google-fonts/Geist";
import { loadFont as loadGeistMono } from "@remotion/google-fonts/GeistMono";
import { Easing } from "remotion";

const geist = loadGeist("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});
const geistMono = loadGeistMono("normal", {
  weights: ["400", "500", "600"],
  subsets: ["latin"],
});

export const fonts = {
  sans: geist.fontFamily,
  mono: geistMono.fontFamily,
};

// Dark theme tokens copied from apps/web/app/globals.css (.dark).
export const colors = {
  background: "oklch(0.145 0 0)",
  backgroundDeep: "oklch(0.115 0.008 156)",
  card: "oklch(0.205 0 0)",
  cardRaised: "oklch(0.24 0 0)",
  foreground: "oklch(0.985 0 0)",
  muted: "oklch(0.708 0 0)",
  subtle: "oklch(0.52 0 0)",
  border: "oklch(1 0 0 / 10%)",
  borderStrong: "oklch(1 0 0 / 18%)",
  primary: "oklch(0.72 0.12 156)",
  primaryDeep: "oklch(0.51 0.12 156)",
  primarySoft: "oklch(0.72 0.12 156 / 16%)",
  primaryForeground: "oklch(0.16 0.035 156)",
  warning: "oklch(0.78 0.14 75)",
  warningSoft: "oklch(0.78 0.14 75 / 16%)",
  destructive: "oklch(0.704 0.191 22.216)",
  destructiveSoft: "oklch(0.704 0.191 22.216 / 16%)",
  chatIn: "oklch(0.27 0.015 220)",
  chatOut: "oklch(0.36 0.07 165)",
};

export const ease = {
  out: Easing.bezier(0.16, 1, 0.3, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  in: Easing.bezier(0.7, 0, 0.84, 0),
};

export const clamp = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;
