import { linearTiming, springTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import React from "react";
import { useVideoConfig } from "remotion";
import { Before } from "./scenes/Before";
import { Capture } from "./scenes/Capture";
import { Edited } from "./scenes/Edited";
import { EndCard } from "./scenes/EndCard";
import { Forward } from "./scenes/Forward";
import { Lists } from "./scenes/Lists";
import { Montage } from "./scenes/Montage";
import { Notice } from "./scenes/Notice";
import { Receipt } from "./scenes/Receipt";
import { Reconcile } from "./scenes/Reconcile";
import { Review } from "./scenes/Review";
import { TitleCard } from "./scenes/TitleCard";

// The story in order: the manual way, the edited-SMS risk, then the app following one
// payment from WhatsApp to the bank statement. `into` is the transition that brings a
// scene in. Transitions overlap neighbouring scenes, so the total is the sum of scenes
// minus the transitions (see Root.tsx).
const scenes = [
  { name: "Before", seconds: 10, Scene: Before },
  { name: "Edited", seconds: 7, Scene: Edited, into: "fade" },
  { name: "Title", seconds: 3, Scene: TitleCard, into: "fade" },
  { name: "Forward", seconds: 8, Scene: Forward, into: "slide" },
  { name: "Capture", seconds: 8, Scene: Capture, into: "slide" },
  { name: "Review", seconds: 7, Scene: Review, into: "slide" },
  { name: "Receipt", seconds: 7, Scene: Receipt, into: "slide" },
  { name: "Lists", seconds: 7, Scene: Lists, into: "slide" },
  { name: "Reconcile", seconds: 9, Scene: Reconcile, into: "slide" },
  { name: "Notice", seconds: 8, Scene: Notice, into: "slide" },
  { name: "Montage", seconds: 9, Scene: Montage, into: "fade" },
  { name: "End", seconds: 5, Scene: EndCard, into: "fade" },
] as const;

export const transitionFrames = 16;
export const transitionCount = scenes.length - 1;
export const totalSceneSeconds = scenes.reduce((sum, scene) => sum + scene.seconds, 0);

const T = transitionFrames;

export const Promo: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <TransitionSeries>
      {scenes.map(({ name, seconds, Scene, ...rest }) => (
        <React.Fragment key={name}>
          {"into" in rest ? (
            <TransitionSeries.Transition
              presentation={rest.into === "fade" ? fade() : slide({ direction: "from-right" })}
              timing={
                rest.into === "fade"
                  ? linearTiming({ durationInFrames: T })
                  : springTiming({ config: { damping: 200 }, durationInFrames: T })
              }
            />
          ) : null}
          <TransitionSeries.Sequence name={name} durationInFrames={seconds * fps}>
            <Scene />
          </TransitionSeries.Sequence>
        </React.Fragment>
      ))}
    </TransitionSeries>
  );
};
