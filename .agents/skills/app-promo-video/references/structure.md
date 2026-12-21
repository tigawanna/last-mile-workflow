# Project structure

```text
<folder>/
├── public/screens/*.png     captures from references/capture.mjs.txt (1440x900 @2x)
├── src/
│   ├── index.ts             registerRoot (from the scaffold)
│   ├── Root.tsx             one <Composition id="Promo">
│   ├── Promo.tsx            TransitionSeries, sceneSeconds, transitions
│   ├── theme.ts             colors, fonts, easings, clamp   ← references/theme.ts.txt
│   ├── components.tsx       shared building blocks          ← references/components.tsx.txt
│   ├── zoom.tsx             screenshot zoom, rings, cursor  ← references/zoom.tsx.txt
│   ├── data.ts              sample values from the seed / import file
│   └── scenes/*.tsx         one component per scene
├── README.md                preview, render, where things are
└── out/                     renders (gitignored by the scaffold)
```

`references/theme.ts.txt` holds Last Mile Workflow's tokens: replace every color with
the target app's dark theme variables and swap the font imports. Keep the
`ease` and `clamp` exports; the components use them.

`references/components.tsx.txt` gives:

- `Background`: deep background, one soft radial glow in the primary color, a
  faint 64 px grid masked to the center. Wrap every scene in it.
- `Caption`: headline revealed word by word (opacity, 28 px rise, 8 px blur),
  then a muted supporting line. Props: `title`, `sub`, `delay`, `width`, `size`.
- `BrowserFrame`: dark window chrome with traffic lights and a
  `localhost:<port><path>` bar around a screenshot from `public/screens/`.
  Children render over the screenshot in its own pixel space, for rings and
  highlights. Change the hard-coded `localhost:7000` to the app's port.
- `KeyCap`: a keyboard key that presses down at `pressedAt`.
- `Pill`: status badge in success, warning, danger or neutral tones.
- `SampleNote`: the small "Sample data from the demo seed" corner label.
- `useEnter(delay, duration)`: 0 → 1 eased progress.

`references/zoom.tsx.txt` (from the CraVfted cut) gives:

- `ScreenshotZoom`: a 1680 px `BrowserFrame` that scales from `scale[0]` to
  `scale[1]` around `focus` (screenshot pixels) while moving that point to
  `target` (video pixels) between frames `from` and `to`. Do the camera math
  once here instead of per scene.
- `Ring`: an outline over a control, given as a rect in screenshot pixels,
  with optional click pulse and hide frame.
- `Cursor`: a pointer that glides between two screenshot points and clicks.
- `TopScrim`: the gradient that keeps a top caption readable over a screenshot.

It imports `BrowserFrame` from `./components` and the theme tokens; its
colors use the CraVfted green, so swap the `rgb(86 188 125 …)` values.

## Promo.tsx

```tsx
export const sceneSeconds = { hook: 5, title: 3, capture: 9, review: 7, end: 5 };
export const transitionFrames = 16;
export const transitionCount = 4; // one fewer than the scenes

export const Promo: React.FC = () => {
  const { fps } = useVideoConfig();
  const T = transitionFrames;
  return (
    <TransitionSeries>
      <TransitionSeries.Sequence name="Hook" durationInFrames={sceneSeconds.hook * fps}>
        <Hook />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={fade()}
        timing={linearTiming({ durationInFrames: T })}
      />
      <TransitionSeries.Sequence name="Title" durationInFrames={sceneSeconds.title * fps}>
        <TitleCard />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={slide({ direction: "from-right" })}
        timing={springTiming({ config: { damping: 200 }, durationInFrames: T })}
      />
      {/* … one Sequence per scene, a Transition between each pair … */}
    </TransitionSeries>
  );
};
```

## Root.tsx

```tsx
const fps = 30;
const totalSeconds = Object.values(sceneSeconds).reduce((a, b) => a + b, 0);

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Promo"
    component={Promo}
    durationInFrames={totalSeconds * fps - transitionCount * transitionFrames}
    fps={fps}
    width={1920}
    height={1080}
  />
);
```

Global frame of a scene's local frame `f`: the scene's start is the sum of the
earlier scenes' frames minus `transitionFrames` for each transition before it.
Work this out before picking `--frames` for stills, or you will render the
middle of a transition.
