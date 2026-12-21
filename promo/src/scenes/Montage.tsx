import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Background, BrowserFrame } from "../components";
import { clamp, colors, ease } from "../theme";

const step = 66;

const screens = [
  {
    src: "overview",
    path: "/",
    title: "Overview",
    text: "What came in, what is verified, what still needs a person.",
  },
  {
    src: "inbox",
    path: "/inbox",
    title: "Capture log",
    text: "Every WhatsApp message and what happened to it. Failed reads wait for a person.",
  },
  {
    src: "disputes",
    path: "/disputes",
    title: "Disputes",
    text: "Missing codes and short amounts, with the notice ready to send.",
  },
  {
    src: "tenant-home",
    path: "/",
    title: "Tenant portal",
    text: "Tenants sign in to see what they paid and what is still being checked.",
  },
] as const;

export const Montage: React.FC = () => {
  const frame = useCurrentFrame();
  const position = screens.slice(1).reduce(
    (acc, _, j) =>
      acc +
      interpolate(frame, [(j + 1) * step - 16, (j + 1) * step + 6], [0, 1], {
        ...clamp,
        easing: ease.inOut,
      }),
    0,
  );
  const enter = interpolate(frame, [0, 20], [0, 1], { ...clamp, easing: ease.out });

  return (
    <Background>
      <div style={{ position: "absolute", inset: 0, perspective: 2400 }}>
        {screens.map((screen, k) => {
          const d = k - position;
          const abs = Math.abs(d);
          return (
            <div
              key={screen.src}
              style={{
                position: "absolute",
                left: 310,
                top: 60,
                zIndex: 10 - Math.round(abs * 2),
                translate: `${d * 1020}px ${(1 - enter) * 60}px`,
                scale: String(1 - Math.min(abs, 1.5) * 0.2),
                rotate: `y ${-d * 16}deg`,
                opacity: Math.max(0, 1 - abs * 0.55) * enter,
                filter: `brightness(${1 - Math.min(abs, 1) * 0.45})`,
              }}
            >
              <BrowserFrame src={screen.src} width={1300} path={screen.path} />
            </div>
          );
        })}
      </div>

      {screens.map((screen, k) => {
        const visible = interpolate(Math.abs(k - position), [0, 0.35], [1, 0], clamp);
        return (
          <div
            key={`label-${screen.src}`}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 950,
              textAlign: "center",
              opacity: visible * enter,
              translate: `0 ${(1 - visible) * 14}px`,
              fontSize: 34,
              color: colors.muted,
            }}
          >
            <span style={{ color: colors.foreground, fontWeight: 600 }}>{screen.title}</span>
            {"  ·  "}
            {screen.text}
          </div>
        );
      })}
    </Background>
  );
};
