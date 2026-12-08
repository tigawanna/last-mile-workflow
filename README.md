# Last Mile Workflow

A type-safe, portfolio-quality workspace for an **AI-assisted payment review pipeline**: incoming messages are converted into structured payment data, checked by durable automation, persisted, and reviewed by authorized staff in a dashboard.

This is a **local development portfolio project**, not a production deployment. It does not require a real Meta Business account, real payments, or production secrets. It demonstrates a pattern previously used in a client project.

## What it builds

```text
Tenant forwards payment message
        │
        ▼
Meta / WhatsApp
        │  verified webhook + optional media
        ▼
Cloudflare Hono API
        │  Workers AI extraction + typed decisions
        ▼
Cloudflare Workflows
        │  durable steps, retries, batching, human approval
        ▼
Supabase
        │  payment records, extracted fields, review state, media references
        ▼
Next.js dashboard
        │  inspect original + extracted data, edit, approve, reject
        ▼
Durable downstream steps
```

## Core technologies

- **[Next.js](https://nextjs.org/) + React + TypeScript** — review dashboard, route handlers, and server-side calls into Cloudflare.
- **[Supabase](https://supabase.com/)** — Postgres, Auth, Storage, Row Level Security, and a JavaScript client; shared by Next.js and Cloudflare. Local Supabase setup lives in `apps/web`.
- **[Cloudflare Workers](https://developers.cloudflare.com/workers/) + [Hono](https://hono.dev/)** — a lightweight API using Cloudflare bindings, REST endpoints, optional Hono RPC type sharing, and external API integrations.
- **[Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/)** — inference through `env.AI`, without managing inference servers or model API keys.
  - **[Clairic](https://developers.cloudflare.com/workers-ai/models/clairic/)** (`@cf/cloudflare/clairic`) — image input to typed, schema-shaped output with confidence information.
  - **[Clef](https://developers.cloudflare.com/workers-ai/models/clef/)** (`@cf/cloudflare/clef`) — typed decisions and routing when the system must choose among allowed answers. Clef-flash is an optional lighter variant.
- **[Cloudflare Workflows](https://developers.cloudflare.com/workflows/)** — durable, checkpointed multi-step execution; retries; sleeps; `step.do`, `step.sleep`, `step.waitForEvent`; human-in-the-loop pauses; failure recovery; scalable batched work. Compose with Cloudflare Queues when independent queueing or backpressure is needed.
- **[Meta Business API](https://developers.facebook.com/docs/whatsapp)** — WhatsApp / Business Platform inbound webhooks, media, and outbound Graph API calls. Meta verification is independent of Supabase Auth; see [Architecture Decisions](docs/architecture-decisions.md).
- **[Turborepo](https://turborepo.dev/) + [pnpm](https://pnpm.io/)** — shared monorepo workspace, cached tasks, reusable packages.
- **TypeScript end to end** — no Python; shared schemas and types at application, workflow, database, and external API boundaries.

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
├── eslint-config/          Shared ESLint configuration (`@repo/eslint-config`)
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
pnpm dev        # Start apps and packages in development mode
pnpm build      # Build everything
pnpm lint       # Lint everything
pnpm check-types
pnpm format     # Format Markdown and TypeScript
```

## Progress

Unchecked items are planned, in progress, or not yet implemented. When this project is finalized, remove the progress checklists; checked and unchecked scaffolding checkboxes can be dropped once the shipped project speaks for itself.

### Foundation

- [ ] Set up dashboard with Supabase
- [ ] Add shared payment, extraction, confidence, review, and workflow event schemas
- [ ] Add payment review queue and detail views
- [ ] Display original payment media alongside extracted fields
- [ ] Add inline editing
- [ ] Add approve, reject, and corrected-data review actions
- [ ] Persist extracted data, review status, reviewer identity, and audit history
- [ ] Add Supabase Auth for staff reviewers
- [ ] Add Row Level Security policies for reviewer roles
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
- [ ] Send approved records to downstream systems only after review

### Meta Business API

Local portfolio scope: use recorded fixtures and a local stub; no real Meta Business registration, production webhook, production token, or payment processing is required. Meta's verification layer is documented in [Architecture Decisions](docs/architecture-decisions.md).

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
- [ ] Keep access tokens as a local stub in this portfolio; use a production-scoped Meta System User token only for a real deployment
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

See [`docs/architecture-decisions.md`](docs/architecture-decisions.md) for the two-layer authentication model, Meta verification mechanisms, Cloudflare AI / Workflows boundary, local-only scope, and durable execution constraints.
