# Architecture Decisions

Decisions for **Last Mile Workflow** and the reasons behind them. What is built and what is next is tracked in [`PLAN.md`](../PLAN.md).

## ADR-0001: Separate Meta authentication from staff authentication

**Status:** Accepted, implemented in `apps/web/src/modules/capture/whatsapp-routes.ts` (mounted by `apps/web/app/api/[[...slugs]]/route.ts`)

### Context

Two different trust boundaries exist:

1. **Meta ↔ application backend.** Prove that inbound webhooks really come from Meta and that outbound API calls are authorized to call Meta.
2. **Staff ↔ review web app.** Prove that an authorized human can inspect, edit, approve, or reject a payment.

Meta does not see or use Supabase Auth. Supabase Auth does not verify `X-Hub-Signature-256`. Trying to "reconcile" these mechanisms would conflate two independent problems.

| Layer               | What it protects                           | Meta mechanism                                                            | Staff / application mechanism                              |
| ------------------- | ------------------------------------------ | ------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **Meta ↔ backend**  | Webhook origin; authorization to call Meta | Verify Token (GET); `X-Hub-Signature-256` (POST); Bearer Token (outbound) | Not involved                                               |
| **Staff ↔ web app** | Review-queue and review-action access      | Not involved                                                              | Supabase Auth session + Supabase RLS; reviewer role checks |

Swapping Supabase Auth for another identity provider would not change the Meta side: no staff identity provider verifies Meta's webhook signature.

### Decision

Verify Meta in the Next.js webhook route handler. Authenticate and authorize staff and tenants with Supabase Auth and Row Level Security. Keep every secret server-side.

```text
[Tenant forwards message] → [WhatsApp / Meta]
                                │
                                │ webhook
                                ▼
                  [Next.js /api/whatsapp/webhook]
                                │
                                │ Meta checks:
                                │ 1. verify GET token
                                │ 2. verify POST raw-body HMAC
                                │ 3. use Bearer token for outbound / media calls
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

The chosen secret (`WHATSAPP_VERIFY_TOKEN`) is stored in environment variables, not in source control. On `hub.mode=subscribe`, compare `hub.verify_token` with the stored value.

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
- Read the body once as text (`request.text()`) and verify that string; parse JSON only after the check passes.

This check, not Supabase Auth, proves the inbound POST originated from Meta.

### 3. Outbound calls and media: Bearer Token

Outbound Meta Graph API requests use:

```text
Authorization: Bearer <ACCESS_TOKEN>
```

For a real production integration, prefer a properly scoped **Meta System User access token** representing the business, rather than a short-lived user access token. Do not assume a token is permanent; configure rotation according to Meta requirements. Inbound media downloads require appropriate Meta media permissions and the same server-side Bearer authorization pattern.

Local development uses Meta-shaped sample payloads from Demo tools and does not call Meta. A live setup needs media permissions and a scoped access token; outbound calls stay server-side.

## ADR-0002: Cloudflare Workers AI and Workflows (superseded)

**Status:** Superseded by ADR-0004 on 2026-12-16

The first design put the webhook, model calls and a durable `extract → validate → persist → wait for review → finalize` pipeline in a Cloudflare Worker with Hono, Workers AI and Cloudflare Workflows. It was dropped before any of it was built. The webhook already runs in Next.js, Supabase already holds the state that a workflow engine would checkpoint, and a second runtime added deploy steps and secrets without solving a problem the app had.

## ADR-0003: Generic, synthetic and local

**Status:** Accepted

- The repository models one property-management office that collects rent into a bank paybill. It contains no client configuration, real tenant data or real payment data. Names, phone numbers and M-Pesa codes in the seed and Demo tools are synthetic and marked as such.
- It runs locally: local Supabase, the Next.js dev server, and Demo tools that send Meta-shaped payloads through the real capture path. The WhatsApp webhook works with a real Meta app when one is configured, but nothing depends on it.
- TypeScript throughout; no Python.

## ADR-0004: Next.js, Supabase and OpenRouter

**Status:** Accepted 2026-12-16

### Decision

- **One app.** The webhook, the staff dashboard and the tenant portal are one Next.js app. The webhook stores each message before answering Meta and parses it in `after()`, so a slow parse never delays the 200.
- **Supabase is the durable state.** A message that has not been parsed is a row with `processing_status = 'pending'`; a failed parse is a row with `failed`. Retry is a button and, later, a scheduled job. This is the part a workflow engine would have provided, and the rows do it with less machinery.
- **Status changes go through database functions** (`review_payment`, and a sibling for reconciliation), which check the expected status and write the audit row in the same transaction.
- **Models through OpenRouter.** One API key, any model, and the model is a setting rather than code. The regex runs first; the model is called only when the regex cannot read a message, and it is told to return the same fields as the regex. A model result always goes to `needs_review`.
- **One message per model call, sent as it arrives.** Batching ten or twenty messages into one call was considered. Billing is per token, so the saving is small, and a batch delays every message in it and makes one bad message fail the rest.

### Invariants

1. A person or a person-run statement import verifies every payment. A model or regex only fills fields.
2. Writes are idempotent on stable keys: the WhatsApp message id for capture, the M-Pesa code for payments, the payment id for accounting exports.
3. The tenant a message belongs to is resolved by the server from the verified sender phone, never from text the model or the message supplied.
4. Anything that costs money per use (model calls, outbound WhatsApp messages) is off until an admin turns it on, and every use is logged.
