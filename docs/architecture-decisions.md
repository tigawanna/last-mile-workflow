# Architecture Decisions

Working decisions for **Last Mile Workflow**, a simplified project reconstruction of a production-proven workflow. These are design targets unless explicitly marked as already scaffolded; checkboxes in the root README and `PLAN.md` track implementation.

## ADR-0001: Separate Meta authentication from staff authentication

**Status:** Accepted target architecture

### Context

Two different trust boundaries exist:

1. **Meta ↔ application backend.** Prove that inbound webhooks really come from Meta and that outbound API calls are authorized to call Meta.
2. **Staff ↔ review web app.** Prove that an authorized human can inspect, edit, approve, or reject a payment.

Meta does not see or use Supabase Auth. Supabase Auth does not verify `X-Hub-Signature-256`. Trying to "reconcile" these mechanisms would conflate two independent problems.

| Layer               | What it protects                           | Meta mechanism                                                            | Staff / application mechanism                              |
| ------------------- | ------------------------------------------ | ------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **Meta ↔ backend**  | Webhook origin; authorization to call Meta | Verify Token (GET); `X-Hub-Signature-256` (POST); Bearer Token (outbound) | Not involved                                               |
| **Staff ↔ web app** | Review-queue and review-action access      | Not involved                                                              | Supabase Auth session + Supabase RLS; reviewer role checks |

Firebase, Better Auth, or another staff identity provider could replace Supabase Auth later. None of those providers verifies Meta's webhook signature. This repository targets Supabase.

### Decision

Implement Meta verification in the Cloudflare Hono API / Workflow boundary. Implement staff authentication and authorization in Next.js with Supabase Auth and Supabase Row Level Security. Keep secrets server-side.

```text
[Tenant forwards message] → [WhatsApp / Meta]
                                │
                                │ webhook
                                ▼
                     [Cloudflare Hono API]
                                │
                                │ Meta checks:
                                │ 1. verify GET token
                                │ 2. verify POST raw-body HMAC
                                │ 3. use Bearer token for outbound / media calls
                                ▼
                         [Cloudflare Workflows]
                                │
                                ▼
                            [Supabase]
                                │
                                ▼
                       [Next.js review app]
                                │
                                │ Staff checks:
                                │ Supabase session + role + RLS
                                ▼
                        [Reviewer decision]
```

## Meta verification mechanisms

### 1. Webhook subscription verification: GET

When a webhook URL is configured, Meta sends a GET request containing:

- `hub.mode=subscribe`
- `hub.verify_token=<chosen-token>`
- `hub.challenge=<random-string>`

The chosen secret (for example, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`) is stored in environment variables, not in source control. On `hub.mode=subscribe`, compare `hub.verify_token` with the stored value.

- **Match:** respond HTTP `200` with the raw `hub.challenge` value.
- **Mismatch:** respond with a `400`-level status.
- **Purpose:** prove control of the endpoint; not ongoing message authentication.

### 2. Incoming webhook authentication: POST `X-Hub-Signature-256`

For incoming webhook POSTs, Meta supplies `X-Hub-Signature-256`. The header value contains a SHA-256 HMAC digest (normally rendered as `sha256=<hex-digest>`).

Implementation requirements:

- Compute HMAC-SHA256 over the **original raw request body bytes**.
- Use the **Meta App Secret** as the HMAC key.
- Compare generated and received digests with a **timing-safe comparison**.
- Verify **before JSON parsing, middleware transformation, or re-serialization**. Re-serialized JSON has different bytes and a different HMAC.
- Reject missing, malformed, or invalid signatures.
- Check replay / duplicate protection separately; a valid old signature is not by itself a review decision.
- Keep raw-body capture consistent with any framework or Hono middleware in the request chain.

This check, not Supabase Auth, proves the inbound POST originated from Meta.

### 3. Outbound calls and media: Bearer Token

Outbound Meta Graph API requests use:

```text
Authorization: Bearer <ACCESS_TOKEN>
```

For a real production integration, prefer a properly scoped **Meta System User access token** representing the business, rather than a short-lived user access token. Do not assume a token is permanent; configure rotation according to Meta requirements. Inbound media downloads require appropriate Meta media permissions and the same server-side Bearer authorization pattern.

Project testing can use a local stub + test-safe sample. Live deployment uses appropriate Meta media permissions and a production-scoped access token; outbound calls remain server-side.

## ADR-0002: Cloudflare Workers AI + Workflows, Hono API, Supabase data

**Status:** Accepted target architecture

### Decision

Place AI inference, Meta-facing webhooks, external API integrations, and durable business processing in a Cloudflare Worker application (`apps/cloudflare-ai`) using Hono. Use Cloudflare Workers AI through the `AI` binding (`env.AI`) rather than managing inference servers or model API keys.

The target pipeline is:

```text
extract → validate → persist → wait for review → finalize
```

### Models

- **Clairic, `@cf/cloudflare/clairic`.** Convert image input into typed, schema-shaped output with confidence information. Validate output before persistence; confidence does not replace human review.
- **Clef, `@cf/cloudflare/clef`.** Answer typed choices / decision questions with per-option probabilities when the application needs routing among allowed answers. Clef-flash is an optional lighter variant. Use it only when its output contract fits the decision; do not ask it to invent schema or irreversible actions.

Shared TypeScript schemas (target: `packages/shared`, with runtime validation such as Zod) define extraction payloads, confidence, review events, API request/response shapes, and workflow events across Next.js, Cloudflare, and Supabase boundaries.

### Durable execution

Cloudflare Workflows provides checkpointed steps, retries, sleeps, resumable progress, and event-driven pauses. The pipeline uses:

- `step.do()` for external calls, persistence, AI inference, and other side effects.
- `step.sleep()` / `step.sleepUntil()` when delayed retry or scheduled work is required.
- `step.waitForEvent()` for human approval or correction, always with a timeout.
- `step.waitForEvent()` payloads for reviewer action, corrected fields, reviewer identity, and timestamps.
- Explicit rejection, correction, timeout, failed-validation, and compensation paths.
- Batched processing and concurrency control; Cloudflare Queues can be composed for independent queueing / backpressure where appropriate.

Design invariants:

1. Make external side effects **idempotent**; retries must not duplicate payment records, messages, or downstream actions.
2. Derive retry / idempotency keys deterministically from stable IDs such as provider message ID, workflow instance ID, and step name.
3. Do not rely on in-memory state to survive restarts; persist durable business state in Supabase and pass references between steps.
4. Keep non-deterministic reads, timestamps, randomness, and external API reads inside appropriately checkpointed steps.
5. Keep individual workflow results small; store large media or payloads in Supabase Storage / another object store and pass references.
6. Use `NonRetryableError` for invalid input or other failures that retrying cannot fix.
7. Put irreversible or sensitive actions behind validation and explicit human approval.
8. Record reviewer, action, prior value, corrected value, timestamp, and workflow status for auditability.

### Presentation / data boundary

Next.js calls Cloudflare over typed REST or Hono RPC endpoints. Supabase JS can be used from Next.js and Cloudflare Workers. Supabase stores application data; original media can be stored in Supabase Storage. Reviewer access is checked both in the application and in RLS policies. Service-role credentials remain server-side only.

## ADR-0003: Simplified reconstruction of a production-proven workflow

**Status:** Accepted

### Context

At an earlier property-management workplace in Kenya, I observed agents collecting rent for landlords while tenants paid through bank transfers, in-person bank payments, or M-Pesa Paybill and forwarded proof on WhatsApp. Agents printed + re-keyed receipts, attached paper, filed physical copies, chased payments they never saw, corrected spreadsheet mismatches, reconciled unique transaction IDs against bank + Paybill records, and contacted tenants when payment could not be verified. Simultaneous payments from 200 tenants + scattered chats made the process slow + error-prone. I identified this rent-payment friction, pitched a similar workflow, and after leaving built a prototype; I later configured it for production + helped my former team deploy it. The original full workflow is now serving them well. Confidential client configuration, customer data, production infrastructure details, and secrets are omitted from this project repository.

### Decision

- Provide a **stripped-down, generalized, type-safe reconstruction** of the production pattern while preserving its important boundaries: verified Meta ingestion, Cloudflare AI + durable workflows, Supabase persistence + staff authorization, schema validation, human review, correction, retries, idempotency, audit history, and safe downstream finalization.
- Keep this repository simpler than the original; allow teams to adapt shared contracts, reviewer policy, extraction fields, Meta event types, downstream integrations, deployment settings, and observability to their environment.
- Use local Supabase, recorded webhook payloads, safe synthetic samples, local stubs, mocked external providers, and contract tests during development. Verify GET verification, raw-body POST HMAC verification, payload mapping, retry safety, workflow replay, human review, and recovery before production rollout.
- Keep application code, schemas, orchestration, API integration, tests, and documentation **TypeScript**; no Python.
- Preserve app-level instructions in nested READMEs; keep root README as the project overview and progress map; keep `PLAN.md` as the detailed implementation checklist.

### Production rollout checklist

A live deployment adds, without weakening the verification and review boundaries above:

- Real Meta Business registration; verified public webhook URL; Meta App Secret; verify token; appropriately scoped Meta System User / access token; provider permissions; token rotation; production Graph API version; production tenant / phone-number configuration.
- Production Supabase project; secrets; publishable key; server-only secret key; Auth reviewer roles; RLS; private Storage policies; backups; retention; migration testing; observability; rate limits.
- Production Cloudflare Workers + Workflows + Workers AI configuration; secrets; bindings; limits; concurrency; retries; DLQ / recovery; logs / metrics; regional + data policies.
- Verified downstream systems; stable idempotency keys; irreversible-action policy; explicit human approval; payment-provider / payment-processing integration only after separate validation, legal + payment-policy review, and explicit authorization.
- Real customer + payment data minimization; access controls; retention; security review; production monitoring; incident recovery; compliance appropriate to the business.

No tokens, App Secrets, service-role keys, database credentials, Cloudflare secrets, confidential client configuration, or real customer / payment data are committed to source control. Synthetic data is used for testing; production uses verified integrations + appropriate data governance.

**Building a similar production workflow?** The implementer can adapt this pattern, implement the full integration, and configure it for your team's infrastructure + requirements. Reach out.
