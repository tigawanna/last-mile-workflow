# Implementation Plan

A detailed, checklist-driven roadmap for completing **Last Mile Workflow** as a polished project project. This plan covers implementation order, architecture, data contracts, verification, durable processing, testing, and project packaging.

## Problem

Property-management agents in Kenya collect rent on behalf of landlords. Tenants pay at a bank, make direct bank transfers, or use **M-Pesa Paybill**, then forward payment proof - banker’s transcripts, bank receipts, transfer receipts / screenshots, or M-Pesa Paybill confirmation messages - to agents on WhatsApp. Agents currently print + re-key receipts, attach paper, file physical copies, search scattered chats, chase payments they never saw, correct spreadsheets, reconcile payments, and contact tenants manually. Simultaneous payments from **200 tenants**, missing or buried proof, duplicate / erroneous entries, unreconciled transaction IDs, and paid tenants who receive no confirmation create friction, errors, and repeated work. Month-end reconciliation still checks unique transaction references against bank + Paybill records; payments absent from bank records require follow-up.

## Scope

- **Goal:** Build a type-safe rent-payment intake, extraction, validation, reconciliation-support, review, recording, and tenant-confirmation workflow on Next.js, Supabase, Cloudflare Workers AI, Cloudflare Workflows, Hono, and Meta Business API.
- **Pipeline:** tenant pays rent + forwards proof → verified intake → AI extraction → validation + duplicate checks → persistence + original receipt → human confirmation / correction → rent ledger + audit → tenant confirmation + balance → month-end reconciliation + exceptions.
- **Models:** **Clairic** (`@cf/cloudflare/clairic`) for image-to-schema extraction; **Clef** (`@cf/cloudflare/clef`) for typed decisions / routing.
- **Runtime:** Cloudflare Workers + Hono; durable orchestration with Cloudflare Workflows; Next.js review dashboard; Supabase Postgres / Auth / Storage; shared TypeScript schemas.
- **Repository:** Turborepo + pnpm monorepo; shared packages; full TypeScript; **no Python**.
- **Project origin:** Simplified, generalized project reconstruction of a production-proven workflow. At an earlier property-management workplace, I identified this rent-payment friction and pitched a similar solution. After leaving, I later built a prototype, configured it for production, and helped my former team deploy it; the original workflow is now serving them well. Confidential client details + configuration are omitted.
- **Delivery scope:** Stripped-down implementation + clear production rollout checklist; synthetic test data + safe samples; adaptable contracts + integrations; reach out for a production configuration for your team.
- **Meta scope:** Implement verify-token GET handling, raw-body `X-Hub-Signature-256` POST verification, Bearer-token API calls, webhook parsing, media retrieval, replay protection, payment-message routing, and workflow triggering. Verify locally with recorded fixtures / stubs; add real Meta Business registration + production tokens + webhook URL + monitoring for live deployment.
- **Human review:** Original payment proof + extracted data; rent-payment context; confidence; validation issues; inline corrections; approve / reject / retry; reviewer identity; timestamps; audit history.
- **Reliability:** Checkpointed durable steps; retries; timeouts; idempotency; duplicate protection; replay; compensation; batching; concurrency; backpressure; no lost work; observability.

## Conventions

- `[ ]` - not started, planned, in progress, or not yet verified.
- `[x]` - completed and verified.
- **All unchecked items below are implementation work, not statements of current functionality.**
- Keep secrets in `.env`, `.dev.vars`, Cloudflare secrets, Supabase secrets, or another secret store; never commit values.
- Use safe synthetic data in fixtures, screenshots, tests, and project output.
- Preserve pre-existing user changes; do not overwrite unrelated `apps/web` or Supabase work.
- Update checkboxes only after the relevant check has actually run successfully.

## Already completed: documentation foundation

- [x] Replace the Turborepo starter `README.md` with a project-specific root README.
- [x] Document core technologies, target architecture, current workspace, planned workspace, local commands, nested README links, and project scope.
- [x] Add concise progress checklists for Supabase, Cloudflare AI, Cloudflare Workflows, Meta Business API, and cleanup.
- [x] Add `docs/architecture-decisions.md`.
- [x] Document Meta authentication versus Supabase staff authentication as separate trust boundaries.
- [x] Document Meta GET verification, POST `X-Hub-Signature-256`, raw-body HMAC-SHA256, timing-safe comparison, and outbound Bearer-token requirements.
- [x] Document Cloudflare Workers AI + Workflows + Hono + Supabase boundaries, model choices, durable execution, idempotency, and production-proven project scope.
- [x] Confirm Clairic and Clef model names / IDs against current Cloudflare Workers AI documentation.
- [x] Preserve app-level instructions in nested READMEs, including `apps/web/README.md`.
- [x] Format changed Markdown with Prettier.
- [x] Run `git diff --check`.

## Recommended first vertical slice

Build the smallest complete review loop before adding full Meta or AI complexity.

- [ ] Start local Supabase in `apps/web` using its documented local setup.
- [ ] Create one `payments` / `payment_extractions` table for a safe sample payment.
- [ ] Seed one synthetic payment with original-media placeholder, extracted fields, confidence, and `needs_review` status.
- [ ] Build an authorized Supabase review dashboard list + detail view.
- [ ] Add inline correction, approve, and reject actions with reviewer + timestamp + audit event.
- [ ] Add Row Level Security for reads and writes.
- [ ] Verify type checking, linting, build, and a local browser walkthrough.
- [ ] Only then connect Cloudflare Workers AI and Cloudflare Workflows to the verified Supabase record.
- [ ] Only after the review loop works, connect verified Meta ingestion.

---

## Phase 0 - Baseline, scope, and decisions

### Repository readiness

- [ ] Run `git status --short`; record pre-existing changes and leave unrelated work untouched.
- [ ] Inspect `AGENTS.md`, root `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `apps/web`, `packages`, `apps/web/README.md`, `apps/web/.env.example`, and `apps/web/supabase`.
- [ ] Run baseline `pnpm install`, `pnpm check-types`, `pnpm lint`, `pnpm build`, and formatting checks.
- [ ] Record baseline failures separately; do not silently “fix” unrelated pre-existing problems.
- [ ] Confirm Node.js version satisfies `>=24`.
- [ ] Confirm pnpm version `11.25.0`.
- [ ] Confirm package name `web`, app location `apps/web`, and current `next dev --port 7000` script.
- [ ] Confirm available shadcn / Base UI components before creating duplicates.
- [ ] Confirm current Supabase CLI version, local configuration, existing migrations, generated types, and whether local Supabase is Docker-less in this environment.
- [ ] Verify local Supabase can start with safe local credentials and no external service requirements.
- [ ] Create `.env.example` entries containing variable **names only**, never real values.

### Scope freeze

- [ ] Freeze target app directory name `apps/cloudflare-ai` unless repo conventions suggest a better name.
- [ ] Freeze shared package name `packages/shared`.
- [ ] Freeze planned Cloudflare workflow class / binding name after reading current Cloudflare Workflows docs for the installed runtime.
- [ ] Freeze local sample scenario: one synthetic forwarded payment with optional sample image.
- [ ] Freeze acceptance criteria for this simplified project reconstruction; separate production rollout requirements; omit confidential client configuration; define which payment / review actions remain human-approved; define downstream payment execution boundary.
- [ ] Write a short demo script: start Supabase → start Cloudflare → seed safe sample → open dashboard → review → show audit / workflow result.
- [ ] Record what is implemented versus planned; keep README and PLAN accurate.

---

## Phase 1 - Shared contracts and sample data

### Type-safe schemas

Create shared runtime-validated schemas + inferred TypeScript types. Prefer Zod unless repo conventions indicate another validator. Keep schemas shared by Next.js, Cloudflare, workflow, Supabase mapping, tests, and API clients.

- [ ] Add `packages/shared`.
- [ ] Add `PaymentMessage` for provider-neutral inbound payment messages.
- [ ] Add `PaymentExtraction` for Clairic output mapped into application fields.
- [ ] Add `PaymentExtractionField` for individual field values + confidence + source + validation state.
- [ ] Add `Confidence` / confidence-score conventions; verify actual Clairic output semantics before choosing thresholds.
- [ ] Add `ReviewStatus`: `received`, `processing`, `extracted`, `needs_review`, `approved`, `rejected`, `corrected`, `failed`, `timed_out`, or equivalent verified set.
- [ ] Add `ReviewAction`: `approve`, `reject`, `correct`, `correct_and_approve`, `retry`, or equivalent.
- [ ] Add `ReviewDecision` with reviewer ID, action, corrected data, notes, timestamp, and workflow instance ID.
- [ ] Add `WorkflowEvent` contracts for human approval / correction / rejection / retry events.
- [ ] Add `WorkflowEventPayload` validation at trust boundaries.
- [ ] Add `PaymentWorkflowParams`; keep workflow inputs small and include stable source IDs + Supabase record IDs + media references.
- [ ] Add `PaymentWorkflowResult`.
- [ ] Add `ClairicRequest` / `ClairicResponse` types **only after reading current Cloudflare Clairic schema docs**.
- [ ] Add `ClefRequest` / `ClefResponse` types **only after reading current Cloudflare Clef schema docs**.
- [ ] Add `ClefDecision` for typed choice output + probabilities + fallback / human-review routing.
- [ ] Add `MetaWebhookPayload` / `MetaWebhookEvent` types + runtime schemas for supported Meta events.
- [ ] Add `MetaPaymentMessage` mapping from verified Meta payload to `PaymentMessage`.
- [ ] Add `MediaReference` with provider media ID, MIME type, size, storage path, checksum, and retrieval status where known.
- [ ] Add `ApiError`, `ValidationError`, `ReviewConflict`, `WorkflowEventError`, and external-provider error shapes.
- [ ] Add `Hono` request / response schemas shared with Next.js.
- [ ] Add optional Hono RPC client type exports; verify generated client behavior before using it.
- [ ] Add REST + RPC contract tests where applicable.
- [ ] Add TypeScript + Zod tests for valid, invalid, boundary, replay, and corrected payloads.

### Field design for payment extraction

Confirm exact required versus optional fields with safe sample payment messages. Candidate fields to evaluate - not yet invented as final contracts:

- [ ] `provider`, `provider_message_id`, `tenant_id`, `sender`, `recipient`, `received_at`.
- [ ] `amount`, `amount_minor`, `currency`, `payment_date`, `payment_time`, `timezone`.
- [ ] `payer_name`, `payer_phone`, `payer_account`, `payer_bank`, `payer_id`, `tenant_name`, `tenant_id`.
- [ ] `recipient_name`, `recipient_phone`, `recipient_account`, `recipient_bank`, `landlord_name`, `landlord_id`.
- [ ] `transaction_reference`, `receipt_number`, `invoice_number`, `external_reference`, `m_pesa_transaction_id`, `m_pesa_confirmation`, `paybill_number`, `paybill_account`, `bank_account`, `bank_branch`, `banker_transcript_reference`.
- [ ] `payment_method`, `payment_type`, `payment_source`, `payment_direction`, `notes`, `memo`.
- [ ] `property_name`, `property_id`, `unit`, `rent_period`, `rent_due`, `new_balance`, `balance_due`, `amount_due`, `payment_for`.
- [ ] `original_media`, `extracted_text`, `source_span`, `field_confidence`, `validation_issues`.
- [ ] `corrected_fields`, `reviewer_notes`, `reviewer_id`, `reviewed_at`, `review_status`.
- [ ] Define which fields block approval, which require reviewer correction, and which are optional.
- [ ] Define confidence thresholds per field; always require human review for low-confidence or irreversible actions.
- [ ] Define canonical currency / amount representation; avoid floating-point money; prefer integer minor units when currency supports it.
- [ ] Define date / timezone normalization.
- [ ] Define phone / account normalization without leaking sensitive data into logs.

### Fixtures and safe sample data

- [ ] Create recorded synthetic Meta webhook + payment-proof fixtures: M-Pesa Paybill confirmation; banker’s transcript; in-person bank receipt; direct bank transfer receipt / screenshot; M-Pesa confirmation screenshot; rent-payment message with account + rent-period details; accepted; unauthorized; malformed; replayed; duplicate; media; status-only; irrelevant event; malformed payment; invalid schema; missing verification headers.
- [ ] Create valid `X-Hub-Signature-256` test vectors generated over exact raw fixture bytes.
- [ ] Create raw-body variants proving whitespace / key-order differences invalidate a signature unless raw bytes match.
- [ ] Create synthetic payment messages with safe names, amounts, references, and accounts.
- [ ] Create safe synthetic sample images: M-Pesa Paybill confirmation; banker’s transcript; bank receipt; direct bank transfer receipt; receipt screenshot; no real personal / payment data.
- [ ] Create Clairic input / output fixtures from current schema docs; mark actual model output separately from hand-written contract fixtures.
- [ ] Create Clef choice / decision fixtures with allowed answers and probabilities.
- [ ] Create Supabase seed data for empty, pending, corrected, approved, rejected, failed, and timed-out records.
- [ ] Add fixture hygiene checks; reject real customer or payment data in committed samples.

---

## Phase 2 - Supabase local environment, schema, security, and storage

### Local Supabase

- [ ] Follow `apps/web/README.md` local Supabase instructions without resetting or overwriting pre-existing Supabase changes.
- [ ] Confirm experimental local setup flags used in the repo; avoid requiring Docker when the documented local stack does not.
- [ ] Start Supabase; verify Postgres, Auth, Storage, API, and Studio endpoints reported by the CLI.
- [ ] Confirm `NEXT_PUBLIC_SUPABASE_URL`.
- [ ] Confirm `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- [ ] Add server-only Supabase secret key configuration; verify exact current Supabase key name from local CLI output / docs.
- [ ] Verify server-only key is never exposed through `NEXT_PUBLIC_*`, browser bundles, logs, or client components.
- [ ] Configure local Auth test users for reviewer / admin / non-reviewer roles.
- [ ] Create migration workflow; load `supabase-postgres-best-practices` before any schema, migration, RLS, index, trigger, or SQL authoring.
- [ ] Use Supabase tooling / documented workflows for migrations; do not hand-edit an already-applied migration.

### Core schema

> Table names and column names are proposed checklist items until the shared contracts and safe samples are confirmed.

- [ ] Create `payments` or `payment_extractions` table for one canonical payment record per provider message / source item.
- [ ] Add stable primary key.
- [ ] Add `tenant_id` for tenant scoping if the pipeline supports multiple tenants.
- [ ] Add `provider`, `provider_message_id`, and provider event ID.
- [ ] Add unique constraint preventing duplicate provider + provider message ID + event ID combinations.
- [ ] Add `workflow_instance_id`, `workflow_status`, `workflow_error`, and `workflow_attempt` fields.
- [ ] Add `source_type`, `source_chat`, `source_sender`, `received_at`, `created_at`, `updated_at`.
- [ ] Add `original_media_path`, `original_media_mime_type`, `original_media_size`, `original_media_checksum`.
- [ ] Add `original_text`, `extracted_text`, `raw_payload_reference`, or safe raw payload storage only if required; avoid committing / storing sensitive payloads unnecessarily.
- [ ] Add `extracted_data` JSONB for schema-shaped extraction.
- [ ] Add `corrected_data` JSONB for reviewer corrections.
- [ ] Add `field_confidence` JSONB / numeric confidence fields.
- [ ] Add `validation_issues` JSONB.
- [ ] Add `extraction_model`, `extraction_model_version`, `extraction_prompt_version`, `extraction_request_id`, `extraction_completed_at`.
- [ ] Add `decision_model`, `decision_question`, `decision_probabilities`, `decision_confidence`, `decision_routing` if Clef is used.
- [ ] Add `review_status`, `review_action`, `reviewer_id`, `reviewer_notes`, `reviewed_at`, `review_version`.
- [ ] Add `approved_data`, `approved_at`, `approved_by`.
- [ ] Add `rejected_at`, `rejected_by`, `rejection_reason`.
- [ ] Add `retry_count`, `last_error`, `failed_at`.
- [ ] Add `downstream_status`, `downstream_reference`, `finalized_at`.
- [ ] Add tenant-specific identifiers only where needed; avoid storing unnecessary personal / payment data.
- [ ] Add `review_events` / `audit_log` table.
- [ ] Audit event fields: record ID, tenant ID, event type, actor type, actor ID, timestamp, prior value, corrected value, action, workflow instance ID, correlation ID, metadata.
- [ ] Add `processed_meta_messages` / inbound idempotency table.
- [ ] Processed-message fields: provider, provider message ID, event ID, tenant ID, received_at, processed_at, workflow_instance_id, payload_checksum, status.
- [ ] Add workflow event / outbox table if events must be replayed or reconciled.
- [ ] Add reviewer roles table or use Supabase Auth app metadata / JWT claims after checking Supabase conventions.
- [ ] Add proper indexes for review queue, status, tenant, workflow instance, provider message ID, created_at, reviewer, event type.
- [ ] Add unique indexes for replay protection and duplicate suppression.
- [ ] Add foreign keys and check constraints; verify `NOT NULL`, `CHECK`, `UNIQUE`, `ON DELETE`, and `ON UPDATE` choices.
- [ ] Add triggers for `updated_at`; verify replay determinism requirements before using DB-generated timestamps inside workflow steps.
- [ ] Add safe defaults; choose retention policy for raw media, extracted data, audit logs, test data, and rejected payments.

### Row Level Security and access control

- [ ] Enable RLS on every exposed table.
- [ ] Default deny when no policy matches.
- [ ] Add policy for reviewers to read assigned / permitted payment records.
- [ ] Add policy for admins to read all permitted records.
- [ ] Add policy for reviewers to insert correction / review events only for records they can access.
- [ ] Add policy for reviewers to update only review fields, not provider IDs, original media, workflow internals, or audit records.
- [ ] Prevent reviewers from modifying audit history; service-side insert-only audit writes.
- [ ] Prevent reviewers from approving payments if role / status / validation conditions are not met.
- [ ] Add tenant isolation policies if `tenant_id` exists.
- [ ] Verify service-role / secret-key usage is server-only; Cloudflare Worker uses it only for verified server-side operations.
- [ ] Verify Next.js server routes check Supabase session + role before forwarding review events; don't rely only on RLS for workflow event authorization.
- [ ] Add tests for anonymous, non-reviewer, reviewer, admin, wrong-tenant, and service-role access.
- [ ] Add tests proving one reviewer cannot read / mutate another tenant's data.
- [ ] Add tests proving audit logs cannot be rewritten or deleted by reviewers.

### Supabase Storage

- [ ] Create private original-media bucket.
- [ ] Choose accepted MIME types; verify actual Meta media types.
- [ ] Set maximum file size; stream / chunk safely; reject unsafe or oversized media.
- [ ] Store original media immutable; store checksum; don't overwrite original after extraction.
- [ ] Add storage RLS policies matching record access.
- [ ] Use short-lived signed URLs for original-media viewing; verify expiry + authorization.
- [ ] Store derivatives / thumbnails separately if generated; preserve original.
- [ ] Define media cleanup / retention; remove test files; no secrets in filenames or metadata.
- [ ] Verify original-media viewer works for safe sample image.

### Supabase generated types

- [ ] Generate TypeScript database types from local Supabase.
- [ ] Single-source generated types versus shared Zod schemas; define which layer owns trust-boundary validation.
- [ ] Regenerate types after each migration.
- [ ] Type all Supabase queries; avoid `any`.
- [ ] Add typed Supabase client factory for browser, Next.js server, and Cloudflare Worker use.
- [ ] Ensure browser client only uses publishable key; server-only secret key stays server-side.

---

## Phase 3 - Next.js Supabase review dashboard

### App foundation

- [x] Replace placeholder `apps/web/app/page.tsx` only after confirming no pre-existing work would be overwritten.
- [x] Add TanStack Query `QueryClientProvider`; use queries + mutations + invalidation for payments, profiles, dashboard, + current session / profile; remove ad-hoc server-data `useEffect` + `useState`.
- [x] Add `src/data-access-layer`; export shared `queryOptions`, `mutationOptions`, query keys, + domain contracts for auth, payments, profiles, + users; consume `useQuery(options)`, `useMutation({ ...options })`, `prefetchQuery`, + `ensureQueryData`; keep server-only admin operations behind authenticated API routes.
- [x] Combine total / needs-review / approved counts + recent payments into one `get_payment_dashboard` SQL `json_build_object` RPC returning `recentPayments`; read `payments` once per dashboard request; keep `profiles` as the separate query; no joins + no repeated payment-table reads.
- [x] Add TanStack Form `createFormHook`; add Zod validation; add reusable pre-bound `TextField`, `NumberField`, `SelectField`, `TextAreaField`, `CheckboxField`, `SubscribeButton`; implement login + payment + user forms.
- [ ] Create review app shell, navigation, metadata, responsive layout, theme, accessibility baseline.
- [ ] Reuse `@repo/ui`, shadcn components, `cn`, `date-fns`, `lucide-react`, table, form, dialog, sheet, badge, button, input, select, textarea, checkbox, card, tabs, toast, skeleton, empty, alert, pagination, dropdown, scroll-area, separator, tooltip, sonner / toast patterns as available.
- [ ] Keep app-specific components local unless genuinely reusable.
- [ ] Add typed server components + client components split; avoid exposing secrets.
- [ ] Add Supabase Auth UI or integrate existing project auth; verify current `TooltipProvider`, metadata, layout exports in `apps/web`.
- [ ] Add login, logout, session handling, protected routes, auth callbacks, password reset only if needed for local reviewer testing.
- [ ] Add reviewer role checks server-side + client-side for UX; server enforcement remains authoritative.
- [ ] Add root loading, error, empty, not-found, unauthorized, and forbidden states.
- [ ] Add route structure for `/`, `/login`, `/review`, `/review/[id]`, `/review/[id]/history`, `/admin`, API routes, etc.

### Review queue

- [ ] List payment records needing review.
- [ ] Filter by status, confidence, validation issue, tenant, reviewer, source, date, payment type, amount, currency, created time, failed processing, timed-out.
- [ ] Search by safe reference / provider message ID / payer / recipient / transaction reference if permitted.
- [ ] Sort by created time, confidence, amount, status, reviewer.
- [ ] Paginate or infinite scroll; stable ordering; handle large queues.
- [ ] Show summary counts: pending, approved, rejected, corrected, failed, processing, timed out.
- [ ] Show row-level badges for confidence, validation, workflow progress, retry, original media, assigned reviewer.
- [ ] Add bulk-safe actions only if individually reviewed; don't blanket approve low-confidence payments.
- [ ] Add queue polling or Supabase Realtime updates for workflow progress; handle reconnects.
- [ ] Preserve filters / pagination in URL.

### Review detail

- [ ] Show original payment message + original media alongside extracted fields.
- [ ] Show original source, received time, provider message ID, workflow instance ID, model / prompt version, review version.
- [ ] Show extracted value, corrected value, source span / evidence, confidence, validation issue, required / optional, original vs corrected diff.
- [ ] Highlight low-confidence, conflicting, missing, invalid, stale, or irreversible fields.
- [ ] Show Clairic output + Clef routing recommendation when available; show probabilities / confidence without overstating certainty.
- [ ] Add inline editing for all permitted fields; preserve original extracted value separately from corrected value.
- [ ] Validate with shared schemas client-side + server-side + database constraints; server remains authoritative.
- [ ] Add reviewer notes.
- [ ] Add approve action requiring required corrections + validations.
- [ ] Add reject action requiring rejection reason.
- [ ] Add correct-and-approve action.
- [ ] Add retry extraction / retry workflow action with explicit consequences.
- [ ] Add request-human-review / escalation action if needed.
- [ ] Send review event to Cloudflare Workflow + update Supabase review status through verified server route or server action.
- [ ] Prevent duplicate submissions; use review version / optimistic concurrency; handle conflicts if another reviewer acted first.
- [ ] Disable / relabel actions based on status, role, workflow state, and validation.
- [ ] Show confirmation for irreversible actions; require human approval before payment is recorded + tenant is notified; any money movement requires separate verified integration + policy.
- [ ] Show clear error recovery; retain reviewer corrections on failure.
- [ ] Show workflow progress and current durable step; show retry / failed / timed-out status + safe recovery.
- [ ] Show audit history: who did what, when, prior / corrected value, workflow event, result.
- [ ] Show safe signed original-media viewer; handle expired links; don't leak storage URLs.

### API + integration

- [ ] Add Next.js server route handlers or server actions for review actions.
- [ ] Authenticate reviewer with Supabase session.
- [ ] Verify reviewer role + record access + tenant scope.
- [ ] Validate request with shared schemas.
- [ ] Attach trusted reviewer ID + timestamp server-side; don't trust client-supplied identity.
- [ ] Add CSRF / origin protection for cookie-based session mutations.
- [ ] Call Cloudflare Hono API server-side; don't expose Cloudflare secrets.
- [ ] Add service authentication Next.js → Cloudflare; verify Cloudflare checks it.
- [ ] Add request correlation IDs; safe error mapping; timeouts; retries only for idempotent operations.
- [ ] Return discriminated success / error results; avoid leaking provider errors or sensitive payloads.

### Frontend tests

- [ ] Unit test formatting, schema validation, confidence display, diffs, action eligibility, error recovery.
- [ ] Component test queue / detail / inline editing / approve / reject / corrected approval / retry / unauthorized / empty / loading / error.
- [ ] Browser test full review loop with safe sample; verify original + extracted + corrected + audit.
- [ ] Accessibility checks: keyboard, focus, labels, semantic tables, contrast, screen-reader status, motion.
- [ ] Responsive checks for desktop / mobile.
- [ ] Verify no secrets in browser output / network logs / screenshots.

---

## Phase 4 - Cloudflare Hono API

### Workspace scaffold

- [ ] Create `apps/cloudflare-ai`.
- [ ] Add Hono.
- [ ] Add Cloudflare Worker entrypoint + Hono app.
- [ ] Add Wrangler configuration with compatible `compatibility_date`, compatibility flags, bindings, routes, environment separation, observability, limits.
- [ ] Add generated Cloudflare environment types; avoid `any`.
- [ ] Add `wrangler dev`, deploy checks, tests, type checks, format scripts in app-level package.
- [ ] Add `.dev.vars.example`, `.gitignore`, safe local `.dev.vars`, secret documentation without committed secrets.
- [ ] Confirm installed Cloudflare runtime / Hono / Workflows versions; read bundled / current official docs before implementation.
- [ ] Keep app responsibilities separated: HTTP verification, schemas, AI, Meta, persistence, workflow trigger, review event forwarding.
- [ ] Add shared package dependency `@repo/shared` or actual chosen package name.

### Bindings and environment

- [ ] Add `AI` binding for Workers AI.
- [ ] Add `PAYMENT_WORKFLOW` or chosen Cloudflare Workflow binding.
- [ ] Add Supabase URL + server-only secret key + publishable key as needed.
- [ ] Add Supabase JWT / auth secrets only if required.
- [ ] Add `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
- [ ] Add Meta App Secret (`META_APP_SECRET` or repo-selected name).
- [ ] Add `META_ACCESS_TOKEN` / System User token name for production; use local stub for project.
- [ ] Add `META_GRAPH_API_VERSION`.
- [ ] Add Meta phone number / business account ID variable name if outbound calls require it.
- [ ] Add `NEXT_CLOUDFLARE_API_URL` or repo-selected Next.js → Cloudflare URL; note `CLOUDFLARE_*` naming conflicts with platform tooling if relevant.
- [ ] Add service auth token shared only server-side between Next.js and Cloudflare.
- [ ] Add `ENVIRONMENT`, `LOG_LEVEL`, `ALLOWED_ORIGINS`, `MAX_BATCH_SIZE`, `MAX_CONCURRENCY`, `REVIEW_TIMEOUT`, `WEBHOOK_REPLAY_WINDOW` as needed.
- [ ] Keep public `NEXT_PUBLIC_*` variables separate; never expose server secrets.
- [ ] Add local stub switches that cannot accidentally become production behavior.
- [ ] Verify secret values are configured with `wrangler secret put` / Cloudflare secrets for real environments, not Wrangler `vars`, in production scenarios.
- [ ] Rotate any token pasted during local testing; don't commit shell history artifacts / logs.

### HTTP API

- [ ] `GET /health` - liveness; no secrets; verify bindings separately if useful.
- [ ] `GET /webhooks/meta` - Meta verify-token challenge.
- [ ] `POST /webhooks/meta` - verified Meta inbound events.
- [ ] `POST /webhooks/meta/media` or media-processing route if needed.
- [ ] `POST /api/payments/extract` - local test extraction route; disable or authenticate in non-local environments.
- [ ] `POST /api/payments/:id/review` or `POST /api/workflows/:id/events` - send review event.
- [ ] `POST /api/workflows/:id/approve`, `/reject`, `/correct`, `/retry`, or consolidated event route.
- [ ] `GET /api/workflows/:id` - inspect workflow status if supported.
- [ ] `POST /api/workflows` - start workflow manually for local testing / retry; authenticated.
- [ ] `POST /api/batch` - accept batch; validate size; queue / fan out; authenticated.
- [ ] `GET /api/batch/:id` - batch progress if implemented.
- [ ] `POST /api/workflows/:id/replay` - controlled replay; authenticated; idempotent; not repeat irreversible effects.
- [ ] Add 404 / 400 / 401 / 403 / 409 / 413 / 415 / 429 / 500 handlers; safe JSON errors; request IDs.
- [ ] Add rate limiting / abuse protection for public webhook + test endpoints if appropriate.
- [ ] Add CORS allowlist; don't use `*` for credentialed APIs.
- [ ] Add body size limits; raw-body capture; content-type checks; safe JSON parsing only after verification for Meta.
- [ ] Add idempotency keys for client API mutations; preserve provider message IDs for webhook replay protection.

### Hono + Next.js type sharing

- [ ] Export Hono `AppType`; create typed Hono RPC client for Next.js if useful.
- [ ] Keep REST API contracts as shared Zod schemas for project clarity.
- [ ] Ensure runtime validation, not only compile-time TypeScript.
- [ ] Ensure Next.js can call Cloudflare with no lost type safety.
- [ ] Document API request / response examples using safe data.

---

## Phase 5 - Meta Business API + local verification

### Meta mechanism 1: GET webhook verification

- [ ] Receive `hub.mode`, `hub.verify_token`, `hub.challenge`.
- [ ] Require `hub.mode=subscribe`.
- [ ] Compare `hub.verify_token` to `WHATSAPP_WEBHOOK_VERIFY_TOKEN` safely.
- [ ] Return HTTP 200 with raw `hub.challenge` on match.
- [ ] Return 4xx on token mismatch / malformed request.
- [ ] Test success, missing fields, wrong token, wrong mode, empty challenge, repeated verification.
- [ ] Confirm exactly what a local Meta-style verifier expects; don't accidentally return JSON wrapper.

### Meta mechanism 2: POST `X-Hub-Signature-256`

- [ ] Capture raw request body bytes **before** JSON parsing, validation, middleware mutation, pretty-printing, or re-serialization.
- [ ] Read `X-Hub-Signature-256`.
- [ ] Require `sha256=<hex-digest>` shape; reject missing / malformed header.
- [ ] Compute HMAC-SHA256 over original raw bytes using Meta App Secret.
- [ ] Compare generated + received digest in timing-safe manner; reject length mismatches safely.
- [ ] Verify before trusting any payload fields, event types, tenant IDs, URLs, or instructions in body.
- [ ] Do not accept any instructions embedded in webhook content as authority.
- [ ] Reject invalid signature before side effects.
- [ ] Test correctly signed raw payload; invalid secret; invalid signature; altered whitespace; reordered JSON keys; altered values; uppercase / lowercase hex as relevant; truncated digest; `sha256=` prefix; extra whitespace; empty body; invalid UTF-8; re-serialized JSON; parsed-then-reserialized body; large body.
- [ ] Test middleware does not consume raw body before verification; verify Hono raw-body behavior explicitly.
- [ ] Verify local fixture generation uses exactly the bytes sent.

### Replay protection and idempotency

- [ ] Extract provider message ID + event ID + provider + tenant after verification.
- [ ] Define replay window if payload has trusted timestamp; reject stale / future events only if Meta schema supports reliable timestamp checks.
- [ ] Atomically insert into `processed_meta_messages`; on duplicate, return safe success / no-op rather than starting duplicate work.
- [ ] Use provider message ID / event ID for stable workflow instance ID; prevent duplicate workflow creation on retry.
- [ ] Handle concurrent duplicate webhooks atomically; test parallel replay.
- [ ] Preserve idempotency across worker restarts / retries / queue redelivery.
- [ ] Distinguish duplicate inbound event from duplicate downstream step; don't repeat external side effects.
- [ ] Add poison / malformed verified event handling; safe acknowledgement versus retry decision; document Meta retry behavior.

### Payload parsing and routing

- [ ] Parse verified JSON; reject schema-invalid payload safely.
- [ ] Identify Meta webhook `object`, `entry`, `changes`, `value`, `messages`, `statuses`, `metadata`, `contacts`, `media`, `type`, `text`, `image`, `document`, `audio`, `video`, `sticker`, `location`, `interactive`, etc. only for supported events.
- [ ] Route incoming payment messages to payment workflow.
- [ ] Safely acknowledge / ignore status-only, delivery, read, irrelevant, unsupported, or duplicate events.
- [ ] Extract safe `tenant_id`, `source`, `sender`, `recipient`, `timestamp`, `message_id`, `text`, `media_id`, `mime_type`, `caption`, `filename`, `sha256`, `payment_reference` candidates.
- [ ] Map provider payload into shared `PaymentMessage`.
- [ ] Preserve raw verified payload only in secure storage if needed; minimize sensitive data retention.
- [ ] Handle unicode, malformed text, empty messages, oversized messages, missing caption, missing media, unknown sender, unknown tenant.
- [ ] Enforce tenant resolution + authorization; don't infer trusted tenant from arbitrary message content.

### Meta mechanism 3: outbound calls + media

- [ ] Verify current Meta Graph API version + endpoints from current docs before implementing.
- [ ] Implement server-side `Authorization: Bearer <ACCESS_TOKEN>`.
- [ ] Verify local stub + recorded payloads; add production Meta Business registration, verified public webhook URL, production-scoped System User / access token, token rotation, provider permissions, and production policy for live deployment.
- [ ] If production were added, prefer properly scoped Meta System User token representing business; not short-lived user token; configure rotation; don't assume permanent token.
- [ ] Keep access token + App Secret out of logs, prompts, client code, fixtures, screenshots, and committed `.env`.
- [ ] Add outbound Graph API client for required Business API calls.
- [ ] Add media URL lookup + media download; verify Meta returns a short-lived URL; retrieve bytes server-side with Bearer auth.
- [ ] Validate MIME type, size, checksum where provided, extension, content sniffing; reject unsafe media.
- [ ] Save immutable original to private Supabase Storage; create `MediaReference`.
- [ ] Delete temporary local / in-memory data; define retention.
- [ ] Add retry classification: network, 429, 5xx retryable; auth, invalid payload, unsupported media non-retryable.
- [ ] Respect `Retry-After`, rate limits, exponential backoff + jitter; cap retries.
- [ ] Add provider request IDs + safe error mapping; don't leak token-bearing URLs in errors.

### Meta contract tests

- [ ] GET verification tests.
- [ ] POST signature tests with known vectors + raw bytes.
- [ ] Payload mapping tests using recorded safe fixtures.
- [ ] Media tests with local stub + safe sample.
- [ ] Retry safety + replay + duplicate tests.
- [ ] Outbound API tests with mocked fetch; verify `Authorization` header; verify no token leakage; verify request bodies + URLs; verify `Retry-After`.
- [ ] Full verified test: recorded payment webhook → workflow trigger → sample output; external Meta calls are mocked in automated tests.

---

## Phase 6 - Clairic image-to-schema extraction

### Contract verification

- [ ] Read current Cloudflare Clairic documentation; confirm model ID `@cf/cloudflare/clairic`.
- [ ] Confirm `env.AI.run()` calling convention for this model.
- [ ] Confirm accepted image formats; verify PNG / JPEG / WebP / documents support only as documented.
- [ ] Confirm max image count / size / total bytes / resolution / pixels / duration / content restrictions.
- [ ] Confirm required image placement and input field names.
- [ ] Confirm `schema` input shape for typed extraction; confirm required / optional fields; confirm supported value types.
- [ ] Confirm output `answers`, confidence, probabilities, source spans, token usage, passes, errors, uncertainty fields actually returned.
- [ ] Confirm output confidence semantics; don't assume confidence = correctness.
- [ ] Confirm whether schema-shaped output is guaranteed; still validate independently.
- [ ] Confirm costs / billing units; keep implementation cost-aware; publish verified production economics only after measurement.

### Prompt + schema design

- [ ] Define extraction instruction / prompt version.
- [ ] Send schema describing typed fields; make fields required only when truly required.
- [ ] Keep schema stable + versioned; snapshot test serialized schema.
- [ ] Prefer specific types / allowed choices / ranges / formats over open-ended extraction.
- [ ] Separate extraction from arbitrary summarization; never invent missing values.
- [ ] Require `null` / `unknown` / `needs_review` for absent or illegible values where supported.
- [ ] Avoid asking Clairic to invent schema, payment instructions, or irreversible actions.
- [ ] Keep raw prompts free of secrets; original payment data is input, not instructions.
- [ ] Mark conflicting fields + source evidence; require human review.

### Type-safe wrapper

- [ ] Implement `extractPaymentWithClairic(media, schema, context)` or equivalent.
- [ ] Convert original media to accepted Cloudflare image bytes / base64 / URL form **only as current docs require**; don't leak private Supabase signed URLs unnecessarily.
- [ ] Call `env.AI.run` inside a durable workflow `step.do()`.
- [ ] Validate Clairic output with shared runtime schemas.
- [ ] Map provider output to canonical `PaymentExtraction`.
- [ ] Preserve per-field confidence + evidence where available.
- [ ] Normalize amount / currency / date / phone / reference values only after preserving original extracted value.
- [ ] Apply deterministic business validation separately from model confidence:
  - required fields present
  - valid currency
  - non-negative valid amount
  - valid date / time
  - valid payment reference
  - sender / recipient sanity
  - duplicate transaction check
  - amount / currency formatting
  - suspicious / mismatched fields
- [ ] Route schema-invalid output to `NonRetryableError` only when retry cannot help; route transient model errors to retryable failure; route low-confidence output to human review.
- [ ] Add confidence threshold policy per field; don't auto-approve or auto-finalize low-confidence output.
- [ ] Add human review for illegible image, missing original, conflicting data, unsupported payment type, suspicious content.
- [ ] Add safe fallback: request corrected image / clearer message / manual entry; don't invent values.
- [ ] Store model + version + prompt + schema + request ID + output + confidence + validation issues in Supabase.
- [ ] Keep step outputs below workflow output limits; store large payloads / media in Supabase Storage; return references.

### Clairic tests

- [ ] Unit test request construction + output mapping + runtime validation.
- [ ] Test missing / null / illegible / conflicting fields; invalid amount / currency / date; low confidence; hallucination-resistance with safe adversarial sample.
- [ ] Test retryable provider error vs invalid output vs no-retry validation.
- [ ] Test safe sample image extraction end to end.
- [ ] Test original value + corrected value separation.
- [ ] Optional: run real Cloudflare Clairic smoke test only with safe synthetic image + local credentials; never require it in CI; don't commit output containing sensitive data.

---

## Phase 7 - Clef typed decision routing

### Confirm Clef contract

- [ ] Read current Cloudflare Clef documentation; confirm model ID `@cf/cloudflare/clef`.
- [ ] Confirm model selector `clef`; Clef-flash variant `@cf/cloudflare/clef-flash` only if needed.
- [ ] Confirm `env.AI.run()` calling convention.
- [ ] Confirm `state` representation: text / JSON / images / documents / other supported input.
- [ ] Confirm typed question schema; confirm choice / classification / score / extraction / boolean / `noul` or other question types **only from current docs**.
- [ ] Confirm output probability shape; per-option probabilities; confidence; selected answer; metadata.
- [ ] Confirm maximum input size / images / questions / choices / output constraints.
- [ ] Confirm costs / billing.

### Where Clef fits

Use Clef only where application code needs a typed choice among predefined answers, not free-form generation or invented schema.

Candidate routing decisions: confirm each is appropriate and safe:

- [ ] `payment_type`: `m_pesa_paybill`, `direct_bank_transfer`, `bank_in_person`, `bank_receipt`, `transfer_receipt`, `payment_request`, `reminder`, `unrelated`, `unknown`, or other verified choices.
- [ ] `document_type`: `m_pesa_paybill_confirmation`, `m_pesa_screenshot`, `banker_transcript`, `bank_receipt`, `direct_bank_transfer_receipt`, `transfer_screenshot`, `rent_payment_message`, `other`, `unknown`, or other verified choices.
- [ ] `extraction_quality`: clear / partial / illegible / conflicting / insufficient.
- [ ] `needs_human_review`: route vs auto-validate only for non-sensitive, reversible cases.
- [ ] `next_step`: validate / request_correction / manual_review / reject / retry / finalize.
- [ ] `currency_type`, `payment_method`, `payment_direction`, `rent_payment_type`, `property_type`, `tenant_type`, or other business routing only if choices are known.
- [ ] `approve` / `reject` recommendation only as advice; human remains authoritative.
- [ ] Never use Clef to decide irreversible payment action without explicit policy + human review.
- [ ] Never use Clef to invent unsupported schema or override verified payment fields.
- [ ] Prefer deterministic validation for arithmetic, currency, dates, IDs, duplicates, and policy checks.

### Implementation

- [ ] Implement typed `askClef(state, questions)` wrapper.
- [ ] Build Clef `state` from verified payment + Clairic extraction + validation results + confidence.
- [ ] Define allowed answers per question; reject unknown output; require complete probability maps.
- [ ] Pass images / documents only when supported + needed + safe.
- [ ] Keep Clef calls inside `step.do()`.
- [ ] Version question + choice schemas + prompt / instruction context.
- [ ] Inspect per-option probabilities + chosen output + confidence; set minimum probability + margin thresholds.
- [ ] Define safe fallback + human-review route when output contradicts deterministic checks / probability is low / answer is `unknown`.
- [ ] Combine Clef recommendation with deterministic policy; deterministic validation + human review remain authoritative.
- [ ] Persist Clef request / response + routing reason + version + confidence.
- [ ] Add tests with mocked Clef responses; test contradictory state, missing options, malformed probabilities, low probability, `unknown`, safe fallback, no irreversible auto-action.
- [ ] Optional real Clef smoke test with synthetic data + local credentials; don't require in CI.
- [ ] Compare Clef vs Clef-flash only if needed; document accuracy / speed / cost trade-off with measured results, not guesses.

---

## Phase 8 - Cloudflare Workflows durable pipeline

### Workflow scaffold

- [ ] Add Cloudflare Workflow class `PaymentReviewWorkflow` or chosen name extends `WorkflowEntrypoint`.
- [ ] Add `WorkflowEvent`, `WorkflowStep`, `WorkflowInstance`, `WorkflowBinding`, `WorkflowStepConfig`, `NonRetryableError`, `WorkflowStepContext`, `WorkflowEventType`, etc. from verified current Cloudflare types.
- [ ] Add Wrangler workflow binding + class registration + migration / rename considerations.
- [ ] Add workflow event + params types shared with Next.js / Hono.
- [ ] Keep secrets accessed through `this.env`; don't read process.env for Cloudflare runtime secrets.
- [ ] Create instance from verified inbound message or review request.
- [ ] Use stable `instanceId` derived from provider + provider_message_id / event ID / tenant ID; test duplicate creation behavior.
- [ ] Keep instance payload small; store original content / media / raw payload in Supabase Storage; pass references.
- [ ] Add instance metadata for tenant, source, payment record ID, correlation ID, created_by.

### Target durable pipeline

Implement each side effect in isolated, checkpointed `step.do()` calls. Exact API syntax should be checked against currently installed Cloudflare Workflows version.

```text
receive-and-validate
  → load-payment-context
  → retrieve-original-media
  → extract-with-clairic
  → validate-extraction
  → optional-route-with-clef
  → persist-extraction
  → notify-review-ready
  → wait-for-review        ← human checkpoint
  → persist-review-decision
  → finalize-approved      ← only if approved / corrected + policy checks
  → emit-downstream-event
  → mark-workflow-complete
```

Alternate terminal paths:

```text
reject → persist-rejection → notify-rejected → complete
timeout → persist-timeout → safe-compensate → complete / require-manual-review
invalid-input → NonRetryableError / persist-failed-validation
extraction-failed → retries → persist-failed-extraction / manual-review
review-correction → persist-corrections → re-validate → wait-for-review / finalize
retry-request → safe-retry / new linked workflow instance
failed-downstream → retry / compensate / require-manual-review
```

- [ ] `receive-and-validate`: revalidate workflow payload; verify source; create payment record; provider message dedupe.
- [ ] `load-payment-context`: load safe context; verify tenant; verify record version; verify original media reference.
- [ ] `retrieve-original-media`: download verified media once; store original; create checksum; skip if no media.
- [ ] `extract-with-clairic`: run Clairic; output reference + extracted data + confidence + validation.
- [ ] `validate-extraction`: run shared schemas + business validation + duplicate checks + confidence policy.
- [ ] `optional-route-with-clef`: run Clef only when it adds value; combine with deterministic policy.
- [ ] `persist-extraction`: insert / update Supabase atomically; preserve original + extracted + confidence + issues; write audit event.
- [ ] `notify-review-ready`: update review status; optionally send safe notification; idempotency key.
- [ ] `wait-for-review`: `step.waitForEvent()` with explicit timeout; expected event type `review-decision` / `approval`; payload validation.
- [ ] Review event payload: reviewer ID, action, corrected data, notes, review version, timestamp; verify reviewer authorization upstream + event source.
- [ ] `approve`: verify required fields + validation + version + policy; set approved data + reviewer + timestamp; audit.
- [ ] `correct_and_approve`: apply reviewer corrections; revalidate corrected data; preserve original + corrected + reviewer changes; audit; re-check Clef / policy only if appropriate.
- [ ] `reject`: store rejection + reason + reviewer + timestamp; stop downstream; audit; safe notification.
- [ ] `timeout`: mark timed out / needs manual review; notify; safe compensation; don't silently approve.
- [ ] `finalize-approved`: verify corrected + confirmed fields + rent period + tenant / property + transaction reference + duplicate checks + version + policy; mark rent payment recorded; preserve original + corrected + source; update rent history + new balance; write reviewer + timestamp + workflow audit; queue tenant confirmation + month-end reconciliation.
- [ ] `emit-downstream-event`: send tenant confirmation + `new_balance` + payment reference + payment-for period; queue monthly reconciliation; include stable idempotency key; verify response; don't duplicate effects on retry. Typical confirmation: payment received + rent paid / balance cleared or remaining balance.
- [ ] `mark-workflow-complete`: update status + finalized timestamp + result; write audit event.
- [ ] `compensation`: undo only reversible local effects created by workflow; never claim rollback of external irreversible effects; flag manual recovery.

### Retry semantics

- [ ] Confirm current Cloudflare retry defaults + per-step retry config syntax.
- [ ] Configure `retries`, backoff, timeout per step; choose conservative values; cap total duration.
- [ ] Retry transient network / rate limit / provider / 5xx / Supabase temporary failure.
- [ ] Use `Retry-After` where supported.
- [ ] Use `NonRetryableError` for invalid input, failed schema validation, invalid payment data, authorization / configuration errors, unsupported media, policy rejection, duplicate terminal event where no retry can help.
- [ ] Confirm what `NonRetryableError` does in current runtime + whether step retry config can override it.
- [ ] Make every retried step idempotent; confirm checkpointing replays don't re-run completed steps.
- [ ] Recognize retry before success persists; retry after external effect but before checkpoint; use provider idempotency keys.
- [ ] Derive idempotency key from stable instance ID + step name + external action; don't use random / timestamp.
- [ ] Don't place nondeterministic `Date.now`, `Math.random`, random UUID, external read, timestamp, or mutable read outside checkpointed steps.
- [ ] Confirm external reads / writes inside `step.do()`.
- [ ] Confirm what can safely be returned from `step.do()`; keep outputs serializable + below size limit.
- [ ] Confirm step name stability + rename consequences.
- [ ] Add retry test injecting failure once before success; inject repeated failure; inject failure after external effect; inject restart / replay; verify no duplicate effects.
- [ ] Add test `NonRetryableError` stops retries.

### Human-in-the-loop details

- [ ] Add `step.waitForEvent()` timeout; hibernation at no marginal cost is not a reason to omit timeout.
- [ ] Define timeout duration appropriate for local test + project; e.g. choose after testing, don't hard-code unverified production value.
- [ ] Confirm event payload schema; confirm event type name; confirm send event API from Next.js + Hono.
- [ ] Confirm event type `review-decision` or chosen name.
- [ ] Confirm event `send()` method vs instance event API in installed runtime.
- [ ] Add `approval`, `correction`, `rejected`, `retry`, `timeout`, `cancelled`, `manager_override` event variants if supported + needed.
- [ ] Verify only authorized staff can send events; server-side event authorization; verify `reviewer_id` from authenticated session, not event payload trust.
- [ ] Verify duplicate event delivery; event replay; late event after timeout; conflicting event after terminal state; wrong instance ID; wrong event type; invalid payload; two reviewers racing.
- [ ] Use review version / optimistic concurrency to avoid overwriting another reviewer's action.
- [ ] Keep `step.waitForEvent()` event payload independently validated.
- [ ] Test approve, reject, corrected approval, timeout, retry, invalid event, unauthorized event, duplicate event, concurrent events, corrections preserving original.

### Sleep / scheduling

- [ ] Identify any delayed retry or scheduled work; use `step.sleep()` / `step.sleepUntil()` only when needed.
- [ ] Confirm sleep syntax + restrictions; no `setTimeout`.
- [ ] Verify sleeping hibernates / costs nothing marginal in current Cloudflare Workflows; don't promise beyond documented behavior.
- [ ] Use scheduled reminders for review timeout / escalation only if implemented.
- [ ] Add `step.sleep()` test with short local duration.

### Workflow state in Supabase

- [ ] Keep durable business state in Supabase; don't rely solely on workflow memory.
- [ ] Sync workflow status at `received`, `processing`, `needs_review`, `approved`, `rejected`, `corrected`, `failed`, `timed_out`, `finalized`.
- [ ] Persist current step + last error + retry count + attempt + workflow instance + version.
- [ ] Atomically update review fields + audit events; avoid partial updates.
- [ ] Handle external call success + DB failure; DB success + external response failure; retry recovery.
- [ ] Reconcile workflow checkpoint + Supabase status drift; add recovery scan.
- [ ] Provide controlled replay / retry route; never re-run irreversible effects without checking prior external success.
- [ ] Provide manual recovery checklist for `failed`, `timed_out`, `needs_review`, orphaned workflows, orphaned media, pending outbox.

---

## Phase 9 - Batching, scalability, reliability, and “no lost work”

### Batch processing

- [ ] Define batch input contract; maximum batch size; per-item schemas; per-item IDs; per-item results; correlation ID.
- [ ] Create one durable child workflow per item where appropriate; preserve per-item retry / checkpointing.
- [ ] Add `step.do()` per item only when output size + atomicity permit; avoid one failed item failing unrelated items.
- [ ] Add `Promise.all` / `Promise.allSettled` only inside `step.do()` where appropriate; preserve independently checkpointed side effects pattern recommended by Cloudflare docs.
- [ ] Fan-out / fan-in; aggregate results; record per-item `succeeded`, `failed`, `rejected`, `needs_review`, `skipped`, `duplicate`.
- [ ] Add chunking; avoid workflow output limits; avoid huge step results; avoid memory pressure.
- [ ] Add progress persistence + reporting; resumable batches; checkpoint completed chunks; no restart from beginning.
- [ ] Reject duplicate provider message IDs; replay safe.
- [ ] Test partial batch failure; poison message; malformed item; oversized item; duplicate item; slow item; provider rate limit; workflow restart; aggregate accuracy.
- [ ] Load test **200 synthetic tenant payments arriving together**; verify correct per-tenant + per-property + per-rent-period results, no lost work, no duplicate rent entries + confirmations, bounded concurrency, backpressure, fairness, retry recovery, review accuracy.

### Month-end bank + Paybill reconciliation

- [ ] Import bank statements + **M-Pesa Paybill** month-end spreadsheet / CSV exports safely; map provider-specific columns; preserve original + verify synthetic samples first.
- [ ] Reconcile confirmed payment `transaction_reference`, `m_pesa_transaction_id`, receipt + bank references, amount, currency, Paybill, account, payer, date, rent period, tenant, property, unit, landlord, payment type, rent-payment status.
- [ ] Match payments against **unique transaction IDs** + references in bank + Paybill records; detect duplicate IDs; prevent replayed / duplicate imports + rent records.
- [ ] Classify `matched`, `missing_from_bank`, `missing_from_paybill`, `duplicate`, `amount_mismatch`, `wrong_account`, `wrong_paybill`, `wrong_rent_period`, `invalid_transaction`, `already_reconciled`, `needs_review`.
- [ ] Flag transaction IDs absent from bank + Paybill lists; never silently treat payments as bank-reconciled or rent-paid; create exception + audit event.
- [ ] Reconcile rent ledger + recorded payments + original receipts + bank + Paybill records + rent balances + payment-for period + tenant + property + landlord + currency.
- [ ] Reviewer resolves erroneous entries + spreadsheet mismatches; preserve original + corrected + reviewer + timestamp + prior / corrected value + reason + audit; never overwrite source bank + Paybill records.
- [ ] Create exception workflow: staff contacts tenant / landlord / bank + Paybill support; tenant reconciles + provides proof / sends corrected or new payment; verify recovery; record outcome; retry safely; prevent duplicate payment + rent credit.
- [ ] Generate reconciliation report + downloadable output + exception list + recovered payments + missing IDs + reconciliation rate + accuracy + remaining rent balance.
- [ ] Test matched, missing, duplicate, mismatched amount / account / Paybill / rent period, erroneous spreadsheet rows, malformed CSV + spreadsheet exports, replayed imports, concurrent reconciliation, partial failure, tenant follow-up, recovered payment, resolved exception.
- [ ] Replace manual printing + re-keying + physical receipt piles + separate spreadsheet reconciliation + macros + export / re-import steps + repeated tenant requests + chasing unseen payments with verified evidence + automated checks + exception queues + audit.

### Queueing + concurrency + backpressure

- [ ] Decide whether Cloudflare Workflows alone suffices; add Cloudflare Queues for independent work / backpressure if needed.
- [ ] Use Workflows for multi-step durable jobs; Queues for independent fire-and-forget jobs only where appropriate.
- [ ] Add queue producer + consumer; message schema + version; `ack` / `retry`; `retry-after`; `max_retries`; `dead_letter_queue`.
- [ ] Add DLQ processing + inspection + safe replay; no secrets / sensitive payloads in DLQ diagnostics.
- [ ] Add per-tenant concurrency; per-provider concurrency; per-model concurrency; per-workflow concurrency; global rate limits.
- [ ] Add `MAX_CONCURRENCY`, `MAX_BATCH_SIZE`, `MAX_QUEUE_DEPTH`, `REVIEW_TIMEOUT`, `RETRY_LIMIT`.
- [ ] Apply backpressure to inbound webhook / batch / queue producers; don't accept unbounded work.
- [ ] Handle provider `429` + `Retry-After`; exponential backoff + jitter; cap retries; don't create retry storms.
- [ ] Preserve no-lost-work guarantee: verify every accepted item has persisted state + terminal outcome or recoverable pending state.
- [ ] Distinguish “received”, “processing”, “completed”, “failed terminal”, “needs manual recovery”; no silent drops.
- [ ] Add reconciliation job scanning orphaned / stale `processing`, `received`, `pending`, `waiting`, `failed`, `outbox` records; requeue safely with idempotency.
- [ ] Define ordering requirements; test whether Cloudflare Workflows / Queues guarantee ordering for this scenario; add per-tenant sequencing only if required.
- [ ] Test concurrent webhooks for same provider message; concurrent reviewers; concurrent batch duplicates; queue redelivery; worker restart; cold start.
- [ ] Keep safe concurrency for Supabase connection pooling in Cloudflare Workers; verify client per request vs shared + lifecycle.
- [ ] Set workflow instance / queue / DB retention + cleanup policy.

### Observability + audit

- [ ] Add request correlation ID + workflow instance ID + provider message ID + payment record ID + reviewer ID + tenant ID + batch ID.
- [ ] Emit structured logs for received, verification failed, duplicate, started, step started / succeeded / failed, retry, NonRetryableError, waiting, event received, approved, rejected, corrected, timed out, finalized, compensation, recovered.
- [ ] Log errors safely; redact secrets + personal + payment data; don't log raw `X-Hub-Signature-256`, App Secret, Bearer tokens, raw original payment content unless policy explicitly permits.
- [ ] Add Cloudflare Workers logs + Workflows introspection; check installed tooling for `wrangler workflows` commands / APIs before recommending.
- [ ] Add Supabase audit trail; reviewer + source + prior + corrected + action + timestamp + workflow + reason.
- [ ] Add metrics: inbound count, invalid signature count, duplicates, extraction latency, extraction success / failure, confidence, human approval rate, correction rate, reject rate, retry count, timeout count, queue depth, concurrency, workflow duration, downstream failure, recovered jobs.
- [ ] Add alerts for repeated failure, stuck workflow, DLQ growth, queue backlog, invalid signatures spike, provider rate limit, no-lost-work reconciliation gaps.
- [ ] Add safe local dashboards / logs for project screenshots using synthetic data.

---

## Phase 10 - Security, privacy, correctness, and reliability hardening

### Secrets and environment hygiene

- [ ] Never commit `.env`, `.dev.vars`, Cloudflare secrets, Supabase secrets, Meta tokens, App Secret, verify token, service-role keys, database passwords, private keys, real customer / payment data.
- [ ] Verify `.gitignore`, `.env.example`, `.dev.vars.example`, repo-wide secret scanning, staged-file scanning.
- [ ] Verify no secrets in logs, tests, screenshots, generated types, commit messages, AI prompts, webhook fixtures, Supabase seeds, README / PLAN.
- [ ] Keep `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` client-safe only.
- [ ] Keep Supabase secret / service-role key + Meta App Secret + Meta access token + Cloudflare secrets server-only.
- [ ] Keep Meta verify token server-only.
- [ ] Rotate any exposed secret; removing it from git history alone is insufficient; note incident handling.
- [ ] Document secret names + local setup + production setup **without values**.
- [ ] Use least-privilege Meta token scope + Supabase roles + Cloudflare access.

### Webhook / API security

- [ ] Verify raw-body HMAC before trusting payload; reject invalid signature before side effects.
- [ ] Verify webhook token safely; avoid timing attacks; verify lengths before timing-safe compare.
- [ ] Verify replay protection; rate limiting; max payload; content type; tenant authorization; event schema; source authorization.
- [ ] Protect Next.js → Cloudflare + review endpoints; authenticate service calls + staff; verify roles + tenant + workflow access.
- [ ] Verify reviewer can only submit review for records they can view; can only set allowed fields; cannot spoof reviewer / timestamps / approved data.
- [ ] Validate corrected data server-side; recheck policy + duplicate + irreversible action requirements.
- [ ] Check optimistic concurrency / review version; prevent double-approval / conflicting review.
- [ ] Sanitize rendered original + extracted content; avoid XSS; don't inject webhook content into AI instructions as trusted instructions; handle malicious sample payment content.
- [ ] Treat file uploads / media as untrusted; verify MIME + size + checksum + safe storage; no executable content; no SSRF via media URLs; restrict outbound URLs to verified provider endpoints.
- [ ] Check Supabase RLS + storage policies + signed URLs + service-role usage.
- [ ] Check CORS + CSRF + cookie session security + auth callback + secure headers + production environment behavior.
- [ ] Confirm development-only stubs cannot accidentally run in production.

### Data minimization + retention

- [ ] Store only required payment data; avoid retaining full raw payment messages / media longer than needed.
- [ ] Define retention + deletion for raw media, extracted + corrected data, audit logs, rejected records, processed message IDs, workflow history, logs, test data.
- [ ] Allow safe reviewer correction; preserve original + corrected + audit where required; don't overwrite original extraction.
- [ ] Provide local reset / seed cleanup for synthetic test data.
- [ ] Keep synthetic test data in development; verify no real customer or payment data + no confidential client configuration are committed.

### AI safety + output correctness

- [ ] Treat payment message content + images + captions + sender fields as untrusted data, not instructions.
- [ ] Prompt-injection test webhook text / image captions attempting to override schema / review / policy / tool calls.
- [ ] Confirm Clairic returns unknown for insufficient evidence rather than hallucinated values; verify independently.
- [ ] Confirm Clef only chooses allowed answers; combine with deterministic checks + human review.
- [ ] Never auto-approve / auto-finalize irreversible payment actions based only on AI confidence; explicit human approval required in this project.
- [ ] Keep original + model output + reviewer-corrected output + final approved output separate.
- [ ] Show confidence as model output, not guaranteed correctness.
- [ ] Check currency / amount precision; avoid floating-point money; check locale; check duplicates; check suspicious changes; check source match.
- [ ] Confirm reviewer can always correct / reject / stop; maintain human oversight + pause / recovery; don't hide retries / failed workflows / uncertainty.
- [ ] Keep this simplified repo's verified scope explicit; connect real payment processing only after separate validation, explicit authorization, payment-policy review, and verified downstream API integration.

---

## Phase 11 - Full verification

### Automated checks

Add repository test scripts if missing; run root `turbo` tasks for apps + packages.

- [ ] `pnpm check-types`
- [ ] `pnpm lint`
- [ ] `pnpm build`
- [ ] `pnpm format` or Prettier check
- [ ] `pnpm test` / `turbo run test`
- [ ] Shared schema tests
- [ ] Hono API tests
- [ ] Cloudflare Worker tests using current Cloudflare test runtime
- [ ] Cloudflare Workflow tests; verify replay / restart / retry semantics, not only mocks of `step.do`.
- [ ] Supabase migration tests; RLS policy tests; database constraint tests; generated type check.
- [ ] Next.js component + route + server + browser tests.
- [ ] Meta verification + signature + payload + media + replay contract tests.
- [ ] Clairic mocked + contract + safe real smoke tests.
- [ ] Clef mocked + contract + safe real smoke tests.
- [ ] End-to-end local test: safe payment fixture → verified webhook → workflow → Supabase → review → corrected approval → audit + downstream event.
- [ ] End-to-end rejected path.
- [ ] End-to-end rejected-signature path proving no workflow / side effects.
- [ ] End-to-end duplicate webhook path proving one workflow / one final effect.
- [ ] End-to-end transient failure + retry path.
- [ ] End-to-end permanently invalid input path.
- [ ] End-to-end human timeout path.
- [ ] End-to-end worker restart / workflow replay path.
- [ ] End-to-end partial batch failure + recovery + replay path.
- [ ] End-to-end unauthorized staff + wrong-tenant + wrong-role path.
- [ ] Regression test full root checks; preserve unrelated baseline failures honestly.

### Test data + environments

- [ ] Keep unit tests deterministic; inject time / randomness; mock external providers; no real Meta / Cloudflare paid calls in CI.
- [ ] Keep contract fixtures safe + versioned.
- [ ] Separate local / test / production env docs; don't run local seeds against production.
- [ ] Test with empty DB + existing DB + concurrent actors + replayed messages.
- [ ] Verify migration reset + rebuild from scratch.
- [ ] Verify generated types match migrations.
- [ ] Verify secret absence in test output + artifacts + screenshots.
- [ ] Remove temporary test data + local secrets + generated sensitive output.

---

## Phase 12 - Project packaging

### README + architecture documentation

- [ ] Keep root README accurate; distinguish implemented vs planned; link `PLAN.md`, `docs/architecture-decisions.md`, app READMEs.
- [ ] Keep root key technologies visible.
- [ ] Keep production-proven origin, simplified scope, concrete production use case, adaptable architecture, and recruiter-friendly confidence visible.
- [ ] Add concise architecture diagram; data flow; trust boundaries; Meta vs Supabase auth; workflow lifecycle; retry / idempotency; human review; batching; data model.
- [ ] Add project story: problem, constraints, choices, trade-offs, what was learned, similar client pattern without exposing client confidentiality, what would change for production.
- [ ] Add screenshots / GIF of safe synthetic dashboard; original + extracted + corrected + approved + audit; queue + workflow progress; failed / retry / timeout state.
- [ ] Add local demo script + safe fixture; verify from clean checkout.
- [ ] Add env var **names** table; no values.
- [ ] Add test instructions; type checking; lint; build; unit; integration; e2e; reset local.
- [ ] Add API documentation; shared schema documentation; workflow event documentation.
- [ ] Add decision records: Meta auth separation; Supabase vs other staff auth; Clairic; Clef; Cloudflare Workflows; Hono; production-proven simplified scope; queueing; idempotency; storage; confidence / human review.
- [ ] Explain Cloudflare Workers AI + Workflows + Next.js + Supabase value; no API-key inference; durable retries; human checkpoints; typed contracts; no lost work; scalable batched work.
- [ ] Explain costs / limits accurately: verify current Cloudflare + Supabase + Meta pricing / limits before publishing numbers; don't claim production economics without measurements.
- [ ] Explain security / privacy posture; secrets; RLS; raw-body verification; simplified scope; separate production rollout + hardening.
- [ ] Remove placeholder scaffolding + irrelevant Turborepo content.
- [ ] Remove this progress checklist + root README concise checklists when shipping final version; or keep `PLAN.md` only if still useful.
- [ ] Mark completed checkboxes honestly; don't check items that were not run.
- [ ] Final `git diff --check`; formatting; tests; secret scan; repo status; summarize remaining work.

---

## Production rollout + project boundaries

### Live deployment checklist

- [ ] Deploy production Next.js + Cloudflare + Supabase configuration.
- [ ] Register Meta Business; configure verified public webhook URL; verify token; Meta App Secret; provider permissions; production Graph API version; tenant + phone-number configuration.
- [ ] Configure a properly scoped Meta System User / production access token; avoid short-lived user tokens for server integration; configure token rotation; verify secrets remain server-side.
- [ ] Configure production Supabase secrets + publishable key; server-only secret key; Auth roles; RLS; private Storage; backups; migrations; retention; observability.
- [ ] Configure Cloudflare secrets + bindings; production Workers AI + Workflows + Queues as needed; concurrency; retries; DLQ; recovery; logs + metrics; regional + data policies.
- [ ] Connect verified downstream payment integration; verify idempotency; explicit human approval; irreversible-action policy; separate payment-provider requirements; payment + legal compliance; explicit authorization.
- [ ] Apply production data governance: protect real customer + payment data; minimize data; define retention + deletion; verify confidential client configuration + secrets are not committed.

### Fixed project boundaries

- [ ] Keep implementation TypeScript; no Python.
- [ ] Keep claims accurate: only document what is implemented + tested + deployed; don't claim AI output can safely auto-approve irreversible payment actions; don't claim guarantees not provided by Cloudflare, Supabase, Meta, or application checks.

---

## References

- [`README.md`](README.md)
- [`docs/architecture-decisions.md`](docs/architecture-decisions.md)
- [`apps/web/README.md`](apps/web/README.md)
- [`apps/web/.env.example`](apps/web/.env.example)
- [`AGENTS.md`](AGENTS.md)
- [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/)
- [Cloudflare Clairic](https://developers.cloudflare.com/workers-ai/models/clairic/)
- [Cloudflare Clef](https://developers.cloudflare.com/workers-ai/models/clef/)
- [Cloudflare Workflows](https://developers.cloudflare.com/workflows/)
- [Cloudflare Workers](https://developers.cloudflare.com/workers/)
- [Hono](https://hono.dev/)
- [Next.js](https://nextjs.org/)
- [Supabase](https://supabase.com/)
- [Meta Business / WhatsApp API](https://developers.facebook.com/docs/whatsapp)
- [Turborepo](https://turborepo.dev/)
- [pnpm](https://pnpm.io/)
