import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Background, BrowserFrame, Caption } from "../components";
import { clamp, colors, ease } from "../theme";

const Label: React.FC<{ readonly text: string; readonly opacity: number }> = ({
  text,
  opacity,
}) => (
  <div
    style={{
      marginBottom: 14,
      fontSize: 26,
      fontWeight: 600,
      color: colors.foreground,
      opacity,
    }}
  >
    {text}
  </div>
);

export const Lists: React.FC = () => {
  const frame = useCurrentFrame();
  const first = interpolate(frame, [10, 34], [0, 1], { ...clamp, easing: ease.out });
  const second = interpolate(frame, [52, 76], [0, 1], { ...clamp, easing: ease.out });
  const drift = interpolate(frame, [0, 210], [0, 1], clamp);

  return (
    <Background>
      <div style={{ position: "absolute", left: 120, top: 90 }}>
        <Caption
          title="Sort by what needs attention."
          sub="Unverified, disputed or rejected payments. Messages that failed to read. Tenants who haven't paid in full."
          width={1680}
          size={68}
        />
      </div>

      <div
        style={{
          position: "absolute",
          left: 120,
          top: 330,
          opacity: first,
          translate: `${(1 - first) * -80 - drift * 10}px 0`,
        }}
      >
        <Label text="Payments · filter by status" opacity={first} />
        <BrowserFrame src="payments-filter" width={960} path="/payments" />
      </div>

      <div
        style={{
          position: "absolute",
          left: 840,
          top: 380,
          opacity: second,
          translate: `${(1 - second) * 80 + drift * 10}px 0`,
        }}
      >
        <Label text="Tenants · not paid in full" opacity={second} />
        <BrowserFrame src="tenants-unpaid" width={960} path="/tenants?show=unpaid" />
      </div>
    </Background>
  );
};
