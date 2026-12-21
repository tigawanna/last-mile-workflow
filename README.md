# Last Mile Workflow

Rent collection for a property-management office whose tenants pay by M-Pesa into a bank paybill. Tenants forward their M-Pesa confirmation to the office's WhatsApp Business number. The app reads the payment out of the message or screenshot, matches it to the tenant, queues it for a one-click review, can confirm receipt to the tenant with their new balance, and at month end checks every payment against the bank statement.

## Why I built it

I used to work at a property-management office and watched rent come in this way, one forwarded text message at a time. Later I built a version of this workflow for them, pitched it, and they run it today. This repository is an open-source write-up of that work: the same workflow, rebuilt on sample data so anyone can run it.

If you want a version fitted to your own office, bank or accounting system, [open an issue](https://github.com/tigawanna/last-mile-workflow/issues) or reach me through my GitHub profile and we can work something out. Or take the code and change it however you like.

## The manual way

1. The tenant pays the bank's paybill from M-Pesa and gets a confirmation SMS with the M-Pesa code, the amount and the date.
2. They forward that SMS to the property agent, usually on the agent's personal phone.
3. The agent works out who sent it from their contacts, finds that tenant in the accounting software and types the payment in.
4. The payment then sits in an unconfirmed state until the bank statement arrives at month end. Someone checks each M-Pesa code by hand: is it on the statement at all, and is the amount the same? A forwarded SMS is plain text and can be edited, so a message that says KES 10,000 can match a bank row of KES 5,000.

## With Last Mile Workflow

https://github.com/user-attachments/assets/0efe9b11-86ec-413f-88b6-0aca834c4d97

1. **Capture.** Tenants forward to the office's WhatsApp Business number. A plain-text SMS is read with a parser. Screenshots of the M-Pesa SMS are read by an AI model through OpenRouter, and every call is logged with its cost. A PDF or other document is not read automatically: it shows in the Capture log, flagged for a person to open in WhatsApp and capture by hand. The sender is matched to a tenant by phone number.
2. **Review.** Next morning, staff go through the queue: the tenant's message on the left, what was captured on the right. Accept, amend a misread figure, or reject, from the keyboard. Every decision is audited, and the original reading is never overwritten.
3. **Receipt.** If the office turns it on, an accepted payment sends the tenant a WhatsApp message: received, recorded as paid, awaiting bank confirmation, and their new balance.
4. **Follow-up.** Payments filter by Unverified, Verified, Disputed and Rejected. The Capture log lists every message that could not be read. Tenants filter by who has not paid in full this month.
5. **Reconciliation.** Upload the bank statement (`.xlsx` or CSV). A code the bank never received turns red. A code that is on the statement for a different amount turns amber. On the Disputes page, select the tenants and send each an editable notice on WhatsApp, asking them to check the message or come to the office.
6. **Export.** Verified payments go to the accounting system's webhook, signed.

## Screens

|                                                                                                      |                                                                                                                               |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| ![Overview of today's payments and what needs attention](promo/public/screens/overview.png)          | ![Review dialog: the forwarded SMS beside the captured code, amount, date and tenant](promo/public/screens/review-dialog.png) |
| Overview                                                                                             | Review: what the tenant sent beside what was captured                                                                         |
| ![Capture log of every inbound WhatsApp message and how it was read](promo/public/screens/inbox.png) | ![Payments list filtered by status](promo/public/screens/payments-filter.png)                                                 |
| Capture log: every inbound message and how it was read                                               | Payments filtered by status                                                                                                   |
| ![Tenants filtered to those who have not paid this month](promo/public/screens/tenants-unpaid.png)   | ![Disputes with an editable notice to the tenant](promo/public/screens/disputes.png)                                          |
| Tenants who have not paid this month                                                                 | Disputes and the notice to the tenant                                                                                         |

All names, phone numbers and M-Pesa codes in the screenshots and video are sample data from the seed.

## How it fits together

```text
Tenant forwards M-Pesa SMS or screenshot to the WhatsApp Business number
        │
        ▼
Meta webhook → /api/whatsapp/webhook
        │  signature checked, message stored before replying, deduplicated
        ▼
Capture
        │  sender matched to a tenant by phone; regex reads code, amount, account, date
        │  an OpenRouter model reads screenshots when the regex cannot; documents are flagged for a person
        ▼
Review queue
        │  staff accept, amend or reject each payment; every decision is audited
        │  optional "payment received" WhatsApp reply with the tenant's new balance
        ▼
Accounting export
        │  an admin sends verified payments to the accounting system's webhook, signed
        ▼
Month-end reconciliation
        │  bank statement imported; code found → reconciled
        │  code missing → disputed (red); amount differs → mismatch (amber)
        ▼
Notice to the tenant, from an editable template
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
2. **Incoming WhatsApp payments.** Send 1, 10, 50 or 100 messages, all at once or spread over 30 seconds or 2 minutes. Switches add messy payments (unknown numbers, half payments, Buy Goods messages, resent codes), broken M-Pesa texts, several payments in one message, chatter, overlong messages and screenshots. The Meta signature check is skipped for these; signed requests to `/api/whatsapp/webhook` exercise it.
3. **Sample data.** Add 10 tenants, add 3 months of past rent, or clear everything the tools created. Seed data is left alone.

**Ctrl+Shift+P** (⌘⇧P on a Mac) opens the command palette anywhere in the app.

A walkthrough of the whole loop:

1. Turn on model reading in Settings, then send 50 messages over 2 minutes with the messy and screenshots switches on, and watch the overview and review queue fill. Screenshots land in review with a "Read by model" badge.
2. Verify a batch in **Review**.
3. On **Reconciliation**, download the sample statement for the month, upload it, preview and apply. A few verified payments become disputed. Download and import a fresh statement later to show the bank's corrected copy clearing earlier disputes.
4. On **Disputes**, select them, adjust the notice and send. Without a WhatsApp token the messages are logged as simulated.
5. Switch to one of those tenants: the notice is on their page.
6. Back as admin, on **Export to accounting**, choose "Use demo receiver" and send the verified payments.

## Status and plan

[`PLAN.md`](PLAN.md) records what is built, what is next and the open questions. Design decisions are in [`docs/architecture-decisions.md`](docs/architecture-decisions.md).
