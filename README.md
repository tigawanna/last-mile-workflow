# Last Mile Workflow

Rent collection for a property-management office whose tenants pay by M-Pesa into the bank's paybill. Tenants forward the M-Pesa confirmation SMS to a WhatsApp Business number; the app captures it, reads the payment out of it, and queues it for staff to verify. At month end it checks every verified M-Pesa code against the bank statement, flags the ones the bank never received, and messages those tenants.

[![A forwarded M-Pesa SMS is read, matched to its tenant and queued for review](promo/media/preview.gif)](promo/media/last-mile-workflow-promo.mp4)

[Watch the 82-second walkthrough](promo/media/last-mile-workflow-promo.mp4) (MP4, no sound). The video is a Remotion project in [`promo/`](promo/), built from screenshots of the app running on the demo seed.

## The problem

A bank deposit comes with a paper receipt. An M-Pesa payment into the bank's paybill comes with a text message, and the only thing the office can do with a text message is have the tenant forward it. In practice that means:

- Tenants forward confirmations to an agent's personal phone, which becomes a work phone around the clock.
- The agent recognises the sender's number, decides which shop or unit it is for, prints the message, and types the figures into a spreadsheet and again into the accounting system.
- At month end the bank sends a spreadsheet of every payment into the paybill. Someone checks each M-Pesa code by hand. A code the office recorded but the bank does not list means the payment never arrived, or the tenant forwarded the wrong message, and that tenant has to be contacted.

## What the app does

```text
Tenant forwards M-Pesa SMS to the WhatsApp Business number
        │
        ▼
Meta webhook → /api/whatsapp/webhook
        │  signature checked, message stored before replying, deduplicated
        ▼
Capture
        │  sender matched to a tenant by phone; regex reads code, amount, account, date
        │  an OpenRouter model reads screenshots and other formats when the regex cannot
        ▼
Review queue
        │  staff accept, amend or reject each payment; every decision is audited
        ▼
Accounting export
        │  an admin sends verified payments to the accounting system's webhook, signed
        ▼
Month-end reconciliation
        │  bank statement imported; codes found → reconciled, missing → disputed
        ▼
Dispute notice to the tenant, from an editable template
```

## Stack

- **Next.js** (App Router) with TypeScript: staff dashboard, tenant portal and the WhatsApp webhook in one app.
- **Supabase**: Postgres, Auth, Storage, Realtime and Row Level Security. Every status change goes through a database function that writes the review history.
- **WhatsApp Cloud API** (Meta): inbound webhook with `X-Hub-Signature-256` verification, media download, and outbound text messages (logged as simulated when no token is set).
- **OpenRouter** through **LangChain.js**: a model reads messages the regex cannot, including screenshots of the SMS, into a Zod schema. Off until an admin turns it on; every call and its cost is logged.
- **ExcelJS**: reads bank statements in `.xlsx`; CSV is parsed in-house.
- **TanStack Query and TanStack Form** with **Zod**, **nuqs** for URL state, stock **shadcn/ui** components.
- **Turborepo** and **pnpm**; **Vite+** (`vp`) for lint, format and tests.

## Workspace

```text
apps/
├── web/        Next.js app, Supabase migrations and database tests
└── supabase/   Seed script and sample M-Pesa messages
packages/
├── typescript-config/
└── ui/
scripts/        Starts local Supabase for `pnpm dev`
```

App-level setup, environment variables, demo accounts and the page list are in [`apps/web/README.md`](apps/web/README.md). Repo rules for contributors and agents are in [`AGENTS.md`](AGENTS.md).

## Run it locally

Requires Node.js 24+, pnpm 11.25.0 and Docker.

```sh
pnpm install
pnpm dev
```

`pnpm dev` starts local Supabase (applying migrations and the seed) and the web app on [http://localhost:7000](http://localhost:7000). Supabase keeps running after the app stops. Sign in as `admin@email.com`; every seeded password is the account's email.

```sh
pnpm build
pnpm lint
pnpm check-types
pnpm test
pnpm format
```

No Meta account is needed to try it: Demo tools send Meta-shaped messages through the same code path as the real webhook.

## Demo tools

Available only under `next dev` (or with `NEXT_PUBLIC_DEV_TOOLS=true`) and only to admins. Tap the flask button at the bottom right, press **Ctrl+Shift+`** (⌘⇧` on a Mac), or pick **Demo tools** in the sidebar. The panel stays open beside the app, can be maximized from its header, and closes with the trigger, its × button or Escape.

1. **Switch user.** Sign the browser in as any staff member or tenant. It is a real Supabase session from a one-time magic-link token, so you see exactly what Row Level Security lets that user read. The banner's "Back to …" returns to the admin session. Switching is not audited, which is acceptable for local demos only.
2. **Incoming WhatsApp payments.** Send 1, 10, 50 or 100 messages, all at once or spread over 30 seconds or 2 minutes. The "messy" switch mixes in unknown senders, resent codes, screenshots and chatter. The Meta signature check is skipped for these; signed requests to `/api/whatsapp/webhook` exercise it.
3. **Sample data.** Add 10 tenants, add 3 months of past rent, or clear everything the tools created. Seed data is left alone.

**Ctrl+Shift+P** (⌘⇧P on a Mac) opens the command palette anywhere in the app.

A walkthrough of the whole loop:

1. Send 50 messy messages over 2 minutes and watch the overview and review queue fill. With model reading on, screenshots land in review with a "Read by model" badge.
2. Verify a batch in **Review**.
3. On **Reconciliation**, download the sample statement for the month, upload it, preview and apply. A few verified payments become disputed. Download and import a fresh statement later to show the bank's corrected copy clearing earlier disputes.
4. On **Disputes**, select them, adjust the notice and send. Without a WhatsApp token the messages are logged as simulated.
5. Switch to one of those tenants: the notice is on their page.
6. Back as admin, on **Export to accounting**, choose "Use demo receiver" and send the verified payments.

## Status and plan

[`PLAN.md`](PLAN.md) records what is built, what is next and the open questions. Design decisions are in [`docs/architecture-decisions.md`](docs/architecture-decisions.md).
