import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { BrowserFrame } from "./components";
import { clamp, colors, ease } from "./theme";

// Screenshots are 1440x900 captures; overlays are placed in that pixel space.
const SHOT = { w: 1440, h: 900 };
const FRAME_W = 1680;
const SCALE = FRAME_W / SHOT.w;
const BAR = 44;

type Point = { readonly x: number; readonly y: number };
type Rect = Point & { readonly w: number; readonly h: number };

const pct = ({ value, total }: { value: number; total: number }) => `${(value / total) * 100}%`;

/**
 * A screenshot in a browser frame that zooms onto `focus` (screenshot pixels)
 * and moves it to `target` (video pixels) between frames `from` and `to`.
 */
export const ScreenshotZoom: React.FC<{
  readonly src: string;
  readonly path: string;
  readonly focus: Point;
  readonly target: Point;
  readonly scale: readonly [number, number];
  readonly from: number;
  readonly to: number;
  readonly children?: React.ReactNode;
}> = ({ src, path, focus, target, scale, from, to, children }) => {
  const frame = useCurrentFrame();
  const origin = { x: focus.x * SCALE, y: BAR + focus.y * SCALE };
  const start = { x: 960 - origin.x, y: 560 - origin.y };
  const end = { x: target.x - origin.x, y: target.y - origin.y };
  const p = interpolate(frame, [from, to], [0, 1], { ...clamp, easing: ease.inOut });
  return (
    <div
      style={{
        position: "absolute",
        left: start.x + (end.x - start.x) * p,
        top: start.y + (end.y - start.y) * p,
        transformOrigin: `${origin.x}px ${origin.y}px`,
        scale: String(scale[0] + (scale[1] - scale[0]) * p),
        opacity: interpolate(frame, [0, 14], [0, 1], clamp),
      }}
    >
      <BrowserFrame src={src} width={FRAME_W} path={path}>
        {children}
      </BrowserFrame>
    </div>
  );
};

/** Outline drawn over a control in the screenshot; pulses outward at `pulseAt`. */
export const Ring: React.FC<{
  readonly rect: Rect;
  readonly showAt: number;
  readonly pulseAt?: number;
  readonly hideAt?: number;
}> = ({ rect, showAt, pulseAt, hideAt }) => {
  const frame = useCurrentFrame();
  const show = interpolate(frame, [showAt, showAt + 10], [0, 1], { ...clamp, easing: ease.out });
  const hide = hideAt === undefined ? 1 : interpolate(frame, [hideAt, hideAt + 8], [1, 0], clamp);
  const pulse =
    pulseAt === undefined ? 0 : interpolate(frame, [pulseAt, pulseAt + 22], [0, 1], clamp);
  const flash =
    pulseAt === undefined
      ? 0
      : interpolate(frame, [pulseAt, pulseAt + 4, pulseAt + 18], [0, 0.4, 0], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: pct({ value: rect.x, total: SHOT.w }),
        top: pct({ value: rect.y, total: SHOT.h }),
        width: pct({ value: rect.w, total: SHOT.w }),
        height: pct({ value: rect.h, total: SHOT.h }),
        borderRadius: 8,
        outline: `3px solid ${colors.primary}`,
        outlineOffset: 4 + pulse * 16,
        opacity: show * hide * (1 - pulse * 0.85),
        backgroundColor: `rgb(86 188 125 / ${flash})`,
      }}
    />
  );
};

/** Mouse pointer that glides from `start` to `end` (screenshot pixels) and clicks at `clickAt`. */
export const Cursor: React.FC<{
  readonly start: Point;
  readonly end: Point;
  readonly moveFrom: number;
  readonly moveTo: number;
  readonly clickAt: number;
}> = ({ start, end, moveFrom, moveTo, clickAt }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [moveFrom, moveTo], [0, 1], { ...clamp, easing: ease.inOut });
  const press = interpolate(frame, [clickAt, clickAt + 3, clickAt + 9], [1, 0.82, 1], clamp);
  return (
    <svg
      width={30}
      height={30}
      viewBox="0 0 24 24"
      style={{
        position: "absolute",
        left: pct({ value: start.x + (end.x - start.x) * p, total: SHOT.w }),
        top: pct({ value: start.y + (end.y - start.y) * p, total: SHOT.h }),
        scale: String(press),
        opacity: interpolate(frame, [moveFrom - 8, moveFrom], [0, 1], clamp),
        filter: "drop-shadow(0 3px 6px rgb(0 0 0 / 60%))",
      }}
    >
      <path
        d="M4 2l16 9-7 2-3 7z"
        fill="white"
        stroke="black"
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Dark band behind a caption placed over a screenshot. */
export const TopScrim: React.FC = () => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      background:
        "linear-gradient(180deg, rgb(14 18 15 / 97%) 0%, rgb(14 18 15 / 90%) 21%, transparent 32%)",
    }}
  />
);
