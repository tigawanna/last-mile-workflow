# Last Mile Workflow

A type-safe workspace for **rent-payment intake, verification, reconciliation, and review**: payment proof is converted into structured payment data, checked by durable automation, persisted with its source, confirmed by authorized staff, recorded against rent, and followed up with the tenant.

## Problem

Property-management agents in Kenya collect rent on behalf of landlords. Tenants can pay at a bank, transfer money to a bank account, or use **M-Pesa Paybill**; they then forward proof, such as a banker’s transcript, bank receipt, transfer receipt, or **M-Pesa Paybill confirmation**, to an agent on WhatsApp.

Today, agents print and re-key receipts, attach paper, file physical copies, find proof buried in chat, chase payments they never saw, correct spreadsheet mismatches, and verify rent payments manually. When **200 tenants pay at once**, work becomes slow and error-prone; paid tenants face frustration and repeated payment requests. Month-end reconciliation still requires matching **unique transaction IDs / references** against bank and Paybill records; payments missing from those records need tenant follow-up.

## Production-proven pattern, simplified reconstruction

At an earlier property-management workplace, I identified this rent-payment friction and pitched a similar workflow. After leaving, I later built a prototype, configured it for production, and it is now serving my former team well. This repository is a stripped-down reconstruction for recruiters and potential clients; confidential client configuration, data, and secrets are omitted.

**Building something similar?** I build similar solutions. Reach out, and I can help organize a production implementation + configure it for your specific needs.

## What it builds

```text
Tenant pays rent + forwards proof
        │
        ▼
Meta / WhatsApp verified intake + optional media
        │
        ▼
Cloudflare Hono API + Workers AI extraction
        │
        ▼
Cloudflare Workflows
        │  durable validation + retries + batching + human confirmation
        ▼
Supabase
        │  original receipt + extracted + corrected payment + rent + review + audit
        ▼
Next.js dashboard
        │  inspect original + extracted data, edit, confirm, reject, retry
        ▼
Rent ledger + audit + tenant confirmation + month-end reconciliation
```

## Core technologies

- **[TanStack Query](https://tanstack.com/query/latest)** - server-state fetching, caching, invalidation, retries, + mutations; shared `queryOptions` + `mutationOptions` in `apps/web/src/data-access-layer`; no ad-hoc `useEffect` data loading.
- **[TanStack Form](https://tanstack.com/form/latest) + [Zod](https://zod.dev/)** - type-safe validated forms; reusable pre-bound text, number, select, textarea, checkbox + submit components; TanStack Form composition; no scattered input `useState`.
- **[Next.js](https://nextjs.org/) + React + TypeScript** - review dashboard, route handlers, and server-side calls into Cloudflare.
- **[Supabase](https://supabase.com/)** - Postgres, Auth, Storage, Row Level Security, and a JavaScript client; shared by Next.js and Cloudflare. Local Supabase setup lives in `apps/web`.
- **[Cloudflare Workers](https://developers.cloudflare.com/workers/) + [Hono](https://hono.dev/)** - a lightweight API using Cloudflare bindings, REST endpoints, optional Hono RPC type sharing, and external API integrations.
- **[Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/)** - inference through `env.AI`, without managing inference servers or model API keys.
  - **[Clairic](https://developers.cloudflare.com/workers-ai/models/clairic/)** (`@cf/cloudflare/clairic`) - image input to typed, schema-shaped output with confidence information.
  - **[Clef](https://developers.cloudflare.com/workers-ai/models/clef/)** (`@cf/cloudflare/clef`) - typed decisions and routing when the system must choose among allowed answers. Clef-flash is an optional lighter variant.
- **[Cloudflare Workflows](https://developers.cloudflare.com/workflows/)** - durable, checkpointed multi-step execution; retries; sleeps; `step.do`, `step.sleep`, `step.waitForEvent`; human-in-the-loop pauses; failure recovery; scalable batched work. Compose with Cloudflare Queues when independent queueing or backpressure is needed.
- **[Meta Business API](https://developers.facebook.com/docs/whatsapp)** - WhatsApp / Business Platform inbound webhooks, media, and outbound Graph API calls. Meta verification is independent of Supabase Auth; see [Architecture Decisions](docs/architecture-decisions.md).
- **[Turborepo](https://turborepo.dev/) + [pnpm](https://pnpm.io/)** - shared monorepo workspace, cached tasks, reusable packages.
- **TypeScript end to end** - no Python; shared schemas and types at application, workflow, database, and external API boundaries.

## Architecture boundaries

### Presentation

`apps/web` is a Next.js application and the presentation layer for the review console. The target dashboard renders original and extracted payment data, lets authorized reviewers inspect, edit, approve, or reject work, and calls Cloudflare through a small API. It must not expose service-role keys, Cloudflare secrets, Meta tokens, or App Secrets to browser code.

### Orchestration

The planned `apps/cloudflare-ai` workspace contains a Hono + Cloudflare Worker API, Workers AI calls, external API integrations, and Cloudflare Workflows. Hono keeps request handling small; Workflows owns long-running, retryable, checkpointed work rather than a fragile chain of in-memory calls. Independent work can run concurrently; irreversible actions require validation and human review.

### Data

Supabase stores payment records, extracted fields, confidence scores, review status, audit information, and references to original media. Supabase Auth protects staff access; Row Level Security limits what reviewers can read or change. Large media and temporary payloads should not be forced through workflow step results.

### External APIs

- **Meta / WhatsApp** sends inbound messages and accepts outbound Graph API requests. Inbound webhooks require Meta verification; outbound calls require a Bearer token.
- **Supabase** stores and returns application data; it does not replace Meta webhook verification.
- **Supabase Auth** protects human reviewers; it is not used to authenticate Meta.

## Workspace

Current workspace:

```text
apps/
└── web/                    Next.js review application (`web`)
packages/
├── typescript-config/      Shared TypeScript configuration (`@repo/typescript-config`)
└── ui/                     Shared React components (`@repo/ui`)
```

Target additions, tracked in the checklist below:

```text
apps/
└── cloudflare-ai/          Hono + Cloudflare Workers + Workers AI + Workflows
packages/
└── shared/                 Shared Zod schemas, types, and client helpers
```

Package-specific instructions belong in nested READMEs. In particular, see [`apps/web/README.md`](apps/web/README.md) for running the Next.js app and local Supabase. Shared repo instructions are in [`AGENTS.md`](AGENTS.md).

## Local development

**Requirements:** Node.js 24+, pnpm 11.25.0. Supabase CLI is installed in `apps/web`; local Supabase setup is documented in `apps/web/README.md`. Cloudflare and Meta credentials are only needed for the planned integrations and should remain in local env files or secret stores.

```sh
pnpm install
pnpm dev
```

Run only the web app:

```sh
pnpm --filter web dev
```

The web app runs on port `7000`. Root scripts are:

```sh
pnpm dev        # Start local Supabase + apps + packages in development mode
pnpm build      # Build everything
pnpm lint       # Lint everything
pnpm check-types
pnpm format     # Format Markdown and TypeScript
```

`pnpm dev` requires Docker + the local Supabase CLI in `apps/web`. Supabase remains running after the apps stop. To run apps only, use `pnpm exec turbo run dev`.

## Demo tools

Demo tools exist for recording product demos. They are available only under `next dev` (or with `NEXT_PUBLIC_DEV_TOOLS=true`) and only to admins. Sign in as `admin@email.com` (the password is the email) and open **Demo tools** in the sidebar, under Settings. The side drawer has three sections:

1. **Switch user.** Pick any staff member or tenant and the browser signs in as them. This is a real Supabase login: the server generates a one-time magic-link token for that user and the browser verifies it, so you see their dashboard and only the rows Row Level Security lets them read. A banner reads "Signed in as … · Back to …" and returns you to the admin session in one click. A tenant without a login gets one created for them (`tenant-<id>@demo.invalid`); like every demo account, its password is its email.
2. **Incoming WhatsApp payments.** Choose 1, 10, 50 or 100 messages, sent all at once, over 30 seconds, or over 2 minutes. The "messy" switch mixes in unknown senders, duplicate codes, screenshots and chatter, so the review queue and failed-capture alerts have something to show. Each message is a Meta-shaped payload passed through the same store-and-parse code the webhook uses, and screens update live through Supabase Realtime. The Meta signature check is skipped for simulated messages; it is exercised separately by signed requests to `/api/whatsapp/webhook`.
3. **Sample data.** "Add 10 tenants" and "Add 3 months of past rent" fill the tenants page and dashboards. "Clear simulated data" removes everything the tools created and leaves the seed data.

Press **Ctrl+Shift+P** (⌘⇧P on a Mac) anywhere in the app for the command palette: go to any page or filtered list, switch theme, toggle the sidebar, sign out, open demo tools (type "power" or "demo"), send 10 test payments, or return to the admin session.

A recording flow that shows the whole loop: send 50 messages over 2 minutes, walk through the overview and review queue, switch to a tenant, switch back and verify one of their payments, then switch to the tenant again; the payment shows as confirmed without a reload.

Switching users is not audited. It is acceptable for recorded demos only and must be removed or logged before any real deployment.

## Progress

**Full checklist:** [`PLAN.md`](PLAN.md) contains the detailed phased implementation plan, technical contracts, verification checklists, reliability requirements, and project packaging checklist.

Unchecked items are planned, in progress, or not yet implemented. When this project is finalized, remove the progress checklists; checked and unchecked scaffolding checkboxes can be dropped once the shipped project speaks for itself.

### Foundation

- [x] Set up dashboard with Supabase
- [ ] Add shared payment, extraction, confidence, review, and workflow event schemas
- [ ] Add payment review queue and detail views
- [ ] Display original payment media alongside extracted fields
- [ ] Add inline editing
- [ ] Add approve, reject, and corrected-data review actions
- [ ] Persist extracted data, review status, reviewer identity, and audit history
- [x] Add Supabase Auth for staff reviewers
- [x] Add Row Level Security policies for reviewer roles
- [ ] Connect Next.js to the Cloudflare API
- [ ] Add local sample payments and recorded inbound payloads

### Cloudflare AI and workflows

- [ ] Create `apps/cloudflare-ai` with Hono + Cloudflare Workers
- [ ] Add `AI` binding and call Workers AI through `env.AI`
- [ ] Add **Clairic** image-to-schema extraction using `@cf/cloudflare/clairic`
- [ ] Validate Clairic output against shared TypeScript / Zod schemas and confidence thresholds
- [ ] Add **Clef** typed decision routing using `@cf/cloudflare/clef` for this-or-that choices
- [ ] Add Cloudflare Workflow binding
- [ ] Implement durable `extract → validate → persist → wait for review → finalize` pipeline
- [ ] Isolate side effects in individual `step.do()` calls
- [ ] Add retries with backoff and `NonRetryableError` for invalid inputs
- [ ] Add idempotency keys and replay protection
- [ ] Add `step.waitForEvent()` for human approval with timeouts
- [ ] Add approval, rejection, correction, and rejected/failed compensation paths
- [ ] Add batched processing, concurrency control, and backpressure
- [ ] Add workflow progress reporting and observability
- [ ] Record confirmed payment against rent + update rent history + preserve original receipt + audit trail
- [ ] Send tenant confirmation + new balance only after verified review
- [ ] Support month-end reconciliation against bank + Paybill transaction IDs; flag missing payments for tenant follow-up
- [ ] Handle batched payments + concurrent tenants + retries + duplicate suppression + no lost work

### Meta Business API

Development can begin with recorded fixtures and local stubs. A live deployment adds real Meta Business registration, a verified public webhook URL, production-scoped API access, token rotation, payment-review policy, and monitoring. Meta's verification layer is documented in [Architecture Decisions](docs/architecture-decisions.md).

- [ ] Create local Meta webhook fixtures for accepted, unauthorized, malformed, replayed, and media messages
- [ ] Add GET webhook verification: `hub.mode=subscribe`, `hub.verify_token`, `hub.challenge`
- [ ] Compare inbound verify token to `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
- [ ] Return `hub.challenge` with HTTP 200 on success; reject failed verification with a 4xx response
- [ ] Add POST inbound webhook handler for forwarded payment messages
- [ ] Verify `X-Hub-Signature-256` using HMAC-SHA256 over **raw request body bytes**
- [ ] Use Meta App Secret as the HMAC key; do not use Supabase Auth to verify Meta signatures
- [ ] Use timing-safe comparison; verify before JSON parsing or re-serialization
- [ ] Reject invalid, missing, stale, or replayed webhooks safely
- [ ] Deduplicate inbound messages by provider message ID
- [ ] Parse verified Meta payloads into shared payment schemas
- [ ] Add inbound media download using `Authorization: Bearer <ACCESS_TOKEN>`
- [ ] Verify local stubs + recorded payloads; configure a production-scoped Meta System User token + rotation for live deployment
- [ ] Add outbound Graph API client for required Business API calls
- [ ] Add contract tests for verification, raw-body signature checking, payload mapping, and retry safety
- [ ] Document required environment variable **names**, never committed values
- [ ] Trigger the appropriate Cloudflare Workflow only after verification and validation

### Final cleanup

- [ ] Replace sample payloads with safe fixtures; remove any real personal or payment data
- [ ] Verify no secrets are committed
- [ ] Run type checking, linting, builds, workflow tests, and webhook verification tests
- [ ] Remove progress checklists for the shipped version

## Architecture Decisions

See [`docs/architecture-decisions.md`](docs/architecture-decisions.md) for the two-layer authentication model, Meta verification mechanisms, Cloudflare AI / Workflows boundary, production-proven simplified scope, and durable execution constraints.
