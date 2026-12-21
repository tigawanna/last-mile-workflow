# Promo video

An 82-second motion-graphics video of Last Mile Workflow, built with [Remotion](https://www.remotion.dev). It is a standalone npm project, outside the pnpm workspace.

The video starts with the manual way: a tenant pays the bank's Paybill, forwards the M-Pesa SMS to a property agent, who works out who sent it and types it into the accounting software, where it stays pending until the bank statement arrives. It shows that a forwarded SMS can be edited. Then it follows one payment through the app: forwarded to the WhatsApp Business number (text to the parser, screenshots to the AI model, documents to a person), read, reviewed the next morning, confirmed to the tenant with their new balance, and checked at month end, where a missing code turns red and a short amount turns amber and gets a one-click notice.

Every code, amount and name comes from the demo seed or from the app while the screens were captured. The two WhatsApp replies in the video are the texts the app produced.

## Preview and render

```sh
npm install
npm run dev                                      # Remotion Studio
npx remotion render Promo out/last-mile-workflow-promo.mp4
```

The render is 1920×1080 at 30 fps, with no audio track. Remotion's output is about 14 MB, too big for GitHub to preview, so compress it before copying it to `media/`:

```sh
ffmpeg -i out/last-mile-workflow-promo.mp4 -c:v libx264 -preset veryslow -crf 30 -tune animation \
  -pix_fmt yuv420p -movflags +faststart -an media/last-mile-workflow-promo.mp4
```

That gives about 4 MB with the text still sharp.

## Where things are

- `src/Promo.tsx`: scene order, scene lengths and transitions.
- `src/scenes/`: one file per scene.
- `src/data.ts`: the payment the video follows, the short payment, the statement rows and the reply texts.
- `src/components.tsx`: the logo, captions, browser frame and other shared pieces.
- `src/theme.ts`: colors from the app's `.dark` theme, Geist and Geist Mono.
- `capture/capture.mjs`: takes the screenshots in `public/screens/` (1440×900 at 2x, dark).

## Retaking the screenshots

Start the app with `pnpm dev` at the repo root, on freshly seeded data, then run `node capture/capture.mjs` here. It signs in as the seeded admin and tenant, switches on the "payment received" message, accepts the first payment in review and prints the message the app sent. If the first payment or the message changed, update `hero` and `receiptMessage` in `src/data.ts`.

The script uses Playwright's Chromium from `~/.cache/ms-playwright` (set `CHROME_PATH` to use another) and reads the local database with `psql` (set `DATABASE_URL` if yours is not on port 26703).
