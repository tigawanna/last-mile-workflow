# web

The staff dashboard and tenant portal for Last Mile Workflow. Tenants forward their M-Pesa confirmation to a WhatsApp number; the webhook in this app stores the message, reads the payment out of it, and puts it in a review queue. Staff verify, amend, dispute or reject each payment. Tenants sign in to see what they have paid and what is still pending.

Built with Next.js (App Router), Supabase (Postgres, Auth, Storage, Realtime), TanStack Query, nuqs and stock shadcn/ui components. Shared repo rules are in [`AGENTS.md`](../../AGENTS.md); the plan and open questions are in [`PLAN.md`](../../PLAN.md).

## Run it

From the repo root, `pnpm dev` starts local Supabase (a new database gets every migration), seeds demo data and runs this app on [http://localhost:7000](http://localhost:7000). Docker must be running.

To run only this app against a Supabase that is already up:

```sh
pnpm --filter web dev
```

Copy `.env.example` to `.env` and fill it from `pnpm supabase status` (run in `apps/web`):

| Variable                               | Where it comes from                                                                |
| -------------------------------------- | ---------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | `API_URL`                                                                          |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `PUBLISHABLE_KEY`                                                                  |
| `SUPABASE_SECRET_KEY`                  | `SECRET_KEY`. Server only; never give it a `NEXT_PUBLIC_` prefix.                  |
| `WHATSAPP_VERIFY_TOKEN`                | Any random string; paste the same value into Meta's webhook "Verify token" field.  |
| `WHATSAPP_APP_SECRET`                  | Meta App Dashboard → App settings → Basic. Used to check `X-Hub-Signature-256`.    |
| `WHATSAPP_PHONE_NUMBER_ID`             | Optional. Only accept messages sent to this business number.                       |
| `WHATSAPP_ACCESS_TOKEN`                | Optional. Downloads images from a live WhatsApp number. Not needed for Demo tools. |
| `WHATSAPP_GRAPH_API_VERSION`           | Optional. Graph API version for media downloads; defaults to `v23.0`.              |
| `OPENROUTER_API_KEY`                   | Optional. Turns on model reading in Settings. Set a spending limit on the key.     |

`.env` is gitignored. Do not commit real values.

## Demo accounts

The seed creates three logins. Each password is the email address.

| Email              | Role                                              |
| ------------------ | ------------------------------------------------- |
| `admin@email.com`  | Admin: everything, including Staff and Demo tools |
| `test@email.com`   | Employee: review and manage payments              |
| `tenant@email.com` | Tenant (Amina): their own payments only           |

Self-signups at `/signup` are created inactive; an admin turns them on in Staff.

## Pages

| Path              | Who      | What it shows                                                                             |
| ----------------- | -------- | ----------------------------------------------------------------------------------------- |
| `/`               | Staff    | Captured, verified, unverified and disputed counts for a period, plus the latest payments |
| `/`               | Tenant   | What they paid this month, what is waiting for confirmation, and their balance            |
| `/review`         | Staff    | Payments waiting for a person. Enter verifies, Esc closes, amended fields are recorded    |
| `/payments`       | Staff    | Every payment, searchable and filterable by status, method and period                     |
| `/tenants`        | Staff    | Tenants, who has paid in full this month, and numbers not yet matched to a tenant         |
| `/inbox`          | Staff    | The capture log: every WhatsApp message received and what happened to it                  |
| `/disputes`       | Staff    | Payments missing from the bank statement; send the tenant a notice from a template        |
| `/reconciliation` | Admin    | Import the month's bank statement (.xlsx or .csv), preview, apply                         |
| `/export`         | Admin    | Send verified payments to the accounting system's webhook as a signed batch               |
| `/users`          | Admin    | Staff accounts and roles                                                                  |
| `/settings`       | Everyone | Account and theme. Admins also get model reading: on/off, model, this month's spend       |

Press **Ctrl+Shift+P** (⌘⇧P on a Mac) anywhere for the command palette.

## WhatsApp webhook

`/api/whatsapp/webhook` answers Meta's `GET` verification and receives messages by `POST`. Each message is checked against the app secret, stored (deduplicated by WhatsApp message id) before the response is sent, then parsed in the background. A storage failure returns 500 so Meta redelivers. Messages that cannot be read are kept with status `failed` and appear on the overview and in the capture log.

## Model reading

The paybill regex reads most messages. When it cannot (a screenshot, a Buy Goods or Send Money text), and an admin has turned on **Settings → Model reading**, the message goes to an OpenRouter model through `ai.extract` from `src/lib/ai` (LangChain underneath), called by `src/modules/capture/model-extraction.ts`. The model fills a Zod schema through a tool call; `src/modules/capture/model-fields.ts` then checks the code, amount and date before anything is saved. Payments it reads always go to review with a "Read by model" badge. Every call is logged in `model_runs` with tokens, latency and cost at the model's listed price.

Screenshots are copied into the `payment-proof` bucket under `inbound/` on first use, so reviewers see the image even after Meta's copy expires. Demo tools draw synthetic SMS screenshots for their image messages.

Check verification locally:

```sh
curl "http://localhost:7000/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=$WHATSAPP_VERIFY_TOKEN&hub.challenge=ok"
```

## Reconciliation, disputes and export

- **Reconciliation** reads every cell of the statement for M-Pesa codes, then `private.reconciliation_plan` decides what changes. The preview and `reconcile_payments` both use it, so what you preview is what is applied. A disputed payment whose code appears on a later import is moved to reconciled, which clears the dispute. Statements are kept in the private `statements` bucket.
- **Disputes** sends each tenant the notice rendered with their own code, amount and dates (`disputeNoticeTemplate` in `src/lib/whatsapp/templates.ts`). With `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` set it uses the Graph API; otherwise each send is logged as `simulated` in `messages_outbound`.
- **Export** POSTs one JSON batch to the URL set on `/export`, with `X-Signature-256: sha256=<HMAC of the body>` and an `Idempotency-Key`. Payments are marked exported only on a 2xx. In development, "Use demo receiver" points it at `/api/dev/accounting-sink`, which checks the signature and totals.

## Demo tools

In `next dev` only, admins get **Demo tools** in the sidebar: switch to any staff or tenant account, send 1 to 100 simulated WhatsApp payments, and add or clear sample data. See the root [`README.md`](../../README.md#demo-tools) for the recording walkthrough.

## Database

Migrations live in `supabase/migrations`; database tests in `supabase/tests`. Run these in `apps/web`:

```sh
pnpm supabase migration up   # apply new migrations to the local database
pnpm supabase test db        # run the pgTAP tests
```

Every table has Row Level Security. Staff policies use `private.has_app_access()`; tenants read only their own rows through `private.current_tenant_id()`. Payment status changes go through `public.review_payment`, which writes the review history.

Local Studio, Mailpit and the other service URLs are printed by `pnpm supabase status`.

## Checks

```sh
pnpm run lint
pnpm run check-types
vp check
```
