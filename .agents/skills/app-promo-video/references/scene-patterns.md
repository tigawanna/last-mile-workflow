# Scene patterns

Each recipe was used in a shipped cut. Frame numbers are local to the scene.

## Messages piling up (hook)

The "before" as objects that keep arriving. Each item springs in at the bottom
and pushes the older ones up by the sum of the later items' springs; a vertical
mask fades the top and bottom edges.

```tsx
const enter = spring({ frame: frame - start(i), fps, config: { damping: 18, mass: 0.7 } });
const pushedBy = items
  .filter((_, j) => j > i)
  .reduce(
    (acc, _, k) =>
      acc + spring({ frame: frame - start(i + 1 + k), fps, config: { damping: 18, mass: 0.7 } }),
    0,
  );
const top = 760 - pushedBy * (itemHeight + gap);
// style: { top, opacity: enter, translate: `0 ${(1 - enter) * 120}px` }
```

Pair it with a left-hand `Caption` naming the pain in the README's words.

## Fields lifting out of raw text (capture / parse)

Split the source text around the tokens the app extracts. Each token gets a
highlight that grows left to right (`backgroundSize: ${p * 100}% 100%`) and turns
the primary color; 6 frames later a field card for that token slides in on the
right. A 3 px scan line in the primary color sweeps down the source while the
tokens light up. Finish with the record's match (who it belongs to) and its new
status pill.

## A real screen, zoomed onto the control that matters (review / action)

Place a `BrowserFrame` with the screenshot, scale it from about 0.86 to 1.25
around the target's center (`transformOrigin` in the frame's own pixels: width
scale × screenshot x, 44 px bar + height scale × screenshot y). Measure the
target button in the 1440×900 capture and draw a ring over it with percentage
`left/top/width/height` inside the frame's children. Press a `KeyCap` at the
same frame the ring pulses, then show the outcome as a `Pill`. Caption goes at
the top over a scrim:
`linear-gradient(180deg, bg 97% 0%, bg 88% 20%, transparent 30%)`.

## Matching two lists (reconcile / compare)

Left column: the app's records. Right column: the outside source, in its own
order. For each match, an SVG cubic path from the left card's right edge to the
right row's left edge draws with `pathLength={1}`, `strokeDasharray="1 1"`,
`strokeDashoffset={1 - p}`; the left pill flips to the matched status and the
right code turns the primary color. The one record with no match gets a dashed
line that searches and stops short, then its card shakes
(`Math.sin(t * 2.2) * 10 * (1 - t / 18)`) and turns the danger tone. End with a
count line ("5 found · 1 missing").

## Placeholders filling in (templates / AI output)

Show the template with `{placeholder}` chips in the warning tone. One by one,
each chip flips on its X axis (`rotate: x ${deg}deg`, swap the text at the
halfway point) into the real value in the primary tone. Then the filled message
slides in as the outgoing chat bubble, PDF, or export it becomes, with a
delivery tick.

## Diff accepted (edits / tailoring)

Removed lines strike through and fade to the danger tone while added lines grow
in with the success tone, one line per 8 to 10 frames, inside a mono card that
looks like the app's JSON or editor surface. Finish with an "Accept" key press
and the merged result.

## Screens carousel (breadth)

Real screenshots in `BrowserFrame`s on one row inside a `perspective: 2400`
wrapper. A continuous `position` advances by one every `step` frames with an
in-out ease; each card uses `d = index - position`:
`translate: ${d * 1020}px`, `scale: 1 - min(|d|, 1.5) * 0.2`,
`rotate: y ${-d * 16}deg`, `opacity: 1 - |d| * 0.55`,
`filter: brightness(1 - min(|d|, 1) * 0.45)`. One caption line under the frame
cross-fades with the active card: bold screen name, then one sentence.

## End card

Logo mark springs in, name fades up, one-line promise, stack chips staggered by
4 frames on one row (`maxWidth` wide enough that nothing wraps), then the app's
public URL in the primary color (CraVfted: `crafted.tigawanna.vip`). Find it in
the README, the site config or the auth domain. If the app is not hosted, end
on the chips. Never show a `localhost` address or a dev command: a viewer can't
use either.
