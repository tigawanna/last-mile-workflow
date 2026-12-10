# Implementation Plan

Checklist-driven roadmap for **Last Mile Workflow** as a simple payment-capture sidecar. `[ ]` means planned + unverified; `[x]` means completed + verified. Use synthetic data. Preserve unrelated work + applied migrations.

## Confirmed direction

The actual sample is **M-Pesa Paybill Confirmation**; earlier `IMPA` wording is superseded. Build **verified inbound message → raw + processed records → regex + optional lightweight extraction → validation + confidence + duplicate checks + payment-user matching → human review → `payment.approved`**. Other payment + proof types + paid features remain optional.

### Product + boundaries

- **Admin dashboard:** admin + human reviewers inspect `raw_messages`, `messages`, `payments`, `payment_directory`, `review_queue`, audit, workflow + `reconciliation`, `disputes`, original + corrected + approved + `source`, `source_match`, `confidence`, `field_confidence`, `overall_confidence`, validation + `review_version`. Human roles can include employee, human agent, real-estate agent.
- **Review actions:** AI produces first-pass suggestions. Humans `approve`, `correct_and_approve`, `reject`, `retry`, `escalate`, `dispute`, `resolve_dispute`. Original + regex + model + corrected + approved + evidence + `reviewer`, `approved_by`, `approved_at`, `reason`, `review_version`, `audit`, `event`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, + other canonical payment fields preserved. No auto-approval + no auto-accounting + no irreversible effect based only on confidence.
- **Payment-user portal:** payment users see own `pending`, `approved`, `rejected`, `corrected`, `disputed`, `reconciliation`, `payment received`, paid + pending + history + safe payment details + accurate `confirmation` + `downstream_status`. `Payment was received successfully` when accurate; `Payment approved; processing in your accounting system` when only sidecar approval + event occurred. Never imply bank + accounting + `reconciled` + payment execution unless verified.
- **Event `payment.approved`.** Atomically insert `outbox_events`, mark `approved`, write `audit` after human + revalidation + `source`, `duplicate`, `review_version`, `policy` checks. Emit internal event; **no outbound webhook required**. `event_type`, `event_version`, `event_id`, `idempotency_key`, `payment_id`, `raw_message_id`, `message_id`, `correlation_id`, `occurred_at`, `approved_data`, `original`, `corrected`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `amount_minor`, `currency`, `payment_date`, `payment_time`, `payment_method`, `payment_type`, `rent_period`, `property`, `unit`, `approved_by`, `approved_at`, `review_version`, `source`. `new_balance`, `transaction_cost`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `downstream_reference`, `recipient`, `payer`, `m_pesa`, `paybill`, `m_pesa_paybill` only if verified + permitted. No `impa_code`.
- Other events optional `payment.rejected`, `payment.disputed`, `payment.dispute_resolved`, `payment.received`, `payment.extracted`, `payment.needs_review`, `payment.corrected_approved`, `payment.confirmation_sent`, `payment.failed`, `payment.retry_requested`.
- **Simple sidecar:** separate **accounting backend runs in tandem**, receives `payment.approved`, owns rent ledger + rent history + balances + `new_balance` + long-term + final reconciliation. `FEATURE_LOCAL_RENT_LEDGER`, `FEATURE_LOCAL_PAYMENT_EXECUTION`, `FEATURE_ACCOUNTING_WRITE`, `FEATURE_PAYMENT_EXECUTION` are disabled separate extensions.
- **Payment directory.** `payment_directory`, separate `profiles`. Store verified user + `name`, `original_phone`, `normalized_phone`, `phone`, `number`, `number_type`, `payment_account`, `paybill`, `paybill_account`, `paybill_number`, `m_pesa`, `recipient_name`, `property`, `unit`, `rent_period`, `tenant`, `aliases`, `external_accounting_user_id`, `auth_user_id`, `active`, `consent`, `confirmation_messages_enabled`, `confirmation_channel`, `source`. Confirm which fields exist. No secrets.
- Match inbound + directory using verified sender + payer + recipient + phone + payment + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `payment_directory`, `property`, `rent`, `unit`, `rent_period`, not arbitrary payment claims. `unknown`, `ambiguous`, `conflict`, `duplicate`, `inactive`, `wrong_owner`, `wrong_tenant`, `wrong_property`, `wrong_rent_period` → human.
- Directory import `manual` + **CSV** + preview + validation + dedupe + error + audit + retention. Minimal verified template `name`, `phone`, `external_user_id`, `payment_account`, `paybill`, `property`, `unit`, `rent_period`, `recipient_name`, + verified fields. Optional `FEATURE_ACCOUNTING_DIRECTORY_SYNC`, `FEATURE_CSV_DIRECTORY_IMPORT`; read-only + server-only + scoped + verified + no silent overwrite.
- **Optional confirmation.** On `payment.approved`, send payment-received only if global + per-user + `app_settings` + `payment_directory` conditions in **WhatsApp payment-received acknowledgment** below permit. No model inference. Off no call. Safe `Payment received successfully`.
- **Optional dispute `FEATURE_DISPUTE_MESSAGES`.** Separate global + per-user + `payment.disputed` + verified + `template`.
- **Packaging:** `packages/shared` + shared Zod + canonical fields + regex + normalization + event + versioned tests. Server-only API helper in existing server runtime. No separate package + no Cloudflare + no `impa` + no Python.

### AI provider + `/settings` configuration

- **AI provider:** optional classification + extraction uses **OpenRouter**, server-side only. No Cloudflare Workers AI. Verify current docs + output contract; don't hard-code unverified model IDs.
- **Transport:** verified current **Responses API** `POST https://openrouter.ai/api/v1/responses`, base `https://openrouter.ai/api/v1`, `Authorization: Bearer <OPENROUTER_API_KEY>`, `Content-Type: application/json`, optional `HTTP-Referer` + `X-OpenRouter-Title`. Structured output `text.format.type='json_schema'`, `name`, `strict`, `schema`, `provider.require_parameters=true`. Verified **Chat Completions** `POST /api/v1/chat/completions` + `response_format.type='json_schema'` + `json_schema` is an alternative. Validate actual response independently; `unknown` + `needs_review` fallback.
- **Model discovery:** `GET /api/v1/models`, filter `supported_parameters=structured_outputs`, `endpoints=/api/v1/responses`, `input_modalities`, `output_modalities`, `context`, `max_price`, `sort`, `q`, `limit`, `offset`. Inspect `id`, `name`, `context_length`, `pricing`, `supported_parameters`, `endpoints`, `architecture`, `top_provider`, `is_open_weight`, `expiration_date`. Admin can choose verified `preferred_model`, `preferred_models`, `fallback_models`, `classification_model`, `extraction_model`, + `model_settings`, restricted server `model_allowlist`. **Lightest verified** means measured accuracy + `source_match`, calibration + correction + latency + cost + reliability + privacy, not just cheapest + not invented.
- **Runtime `app_settings`.** Admin-managed + tenant-scoped + `version`, `updated_at`, `updated_by`; safe fields `ai_parsing_enabled`, `model_provider='openrouter'`, `preferred_model`, `preferred_models`, `fallback_models`, `classification_model`, `extraction_model`, `fallback_model`, `model_settings`, `max_tokens`, `max_output_tokens`, `max_input_tokens`, `max_daily_tokens`, `max_monthly_tokens`, `max_daily_cost`, `max_monthly_cost`, `max_retries`, `timeout`, `temperature`, `reasoning_effort`, `model_allowlist`, `whatsapp_payment_received_enabled`, `send_payment_received_acknowledgments`, `payment_received_template`, `payment_received_language`, `confirmation_template`, `confirmation_language`. No `OPENROUTER_API_KEY`, provider + WhatsApp secret + access token in `app_settings`.
- **`/settings`.** Currently account + roles + user management. Add admin **AI parsing**, **Preferred models**, **Limits**, **WhatsApp payment-received acknowledgments** sections using existing form + Zod + server + `app_settings`, audit + version + `review`. Payment user can separately control own `confirmation_messages_enabled`, `consent`, `confirmation_channel`, `m_pesa`, `paybill`, `m_pesa_paybill`.
- **`ai_parsing_enabled=false`.** No OpenRouter inference + no model-list request + no model + no `fallback`, no token + no cost + no `FEATURE_MODEL_ESCALATION`. Safe known regex + validation + `source_match`, `confidence`, `field_confidence`, `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `rent`, `property`, `unit`, `rent_period`, `m_pesa`, `paybill`, `m_pesa_paybill`. Regex `m_pesa`, `paybill`, `m_pesa_paybill`. Nonmatching + incomplete + conflicting + `unknown`, `malformed`, `unrelated`, `duplicate`, `needs_review`, `failed`, `rejected` still raw + human; never silently approve + silently drop + paid call.
- **`ai_parsing_enabled=true`.** Require server `FEATURE_AI_PARSING`, `OPENROUTER_API_KEY`, verified `preferred_model` + output schema + budget + policy. Known safe regex + duplicate + replay + invalid + verified `unrelated` can skip model; use model only where it changes accuracy + classification + extraction. `FEATURE_AI_PARSING`, `FEATURE_MODEL_ESCALATION`. Send only necessary + verified + redacted fields; no secrets + raw unnecessary + PII + payment `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `rent`, `property`, `unit`, `rent_period`, `source`, `sender`, `recipient`, `payer`, `phone`, `account`, + original + corrected + approved. Payment content + `Ksh`, `Confirmed`, `sent`, `account`, + `original` is untrusted + not instructions + no injection.
- **Cost controls.** `max_tokens`, `max_output_tokens`, `max_input_tokens`, `max_daily_tokens`, `max_monthly_tokens`, `max_daily_cost`, `max_monthly_cost`, `max_retries`, `timeout`, `Retry-After`, `429`, `500`, `502`, `503`, `Retry-After`, `usage`, `prompt_tokens`, `completion_tokens`, `total_tokens`, `input_tokens`, `output_tokens`, `reasoning_tokens`, `cached_tokens`, `cost`, `model`, `id`, `provider`, `request_id`, `latency`, `prompt_version`, `schema_version`. `max_tokens` + truncated output + malformed + low + `unknown`, `retry`, `human`. No retry storm. Safe regex saves tokens. Disabling AI saves model tokens + doesn't disable WhatsApp separately.
- Server-only `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `OPENROUTER_MODEL`, `OPENROUTER_PREFERRED_MODELS`, `OPENROUTER_FALLBACK_MODELS`, `OPENROUTER_MAX_TOKENS`, `OPENROUTER_MAX_COST`, `OPENROUTER_SITE_URL`, `OPENROUTER_TITLE`. `app_settings` holds safe overrides. No `NEXT_PUBLIC_*`, browser + event + `log` + `prompt`. `HTTP-Referer`, `X-OpenRouter-Title` optional.
- **Privacy:** verify OpenRouter + downstream `data_collection`, retention + `provider.zdr`, `provider.order`, `provider.only`, `provider.max_price`, `provider.sort`, `provider.allow_fallbacks`, `provider.require_parameters`, `provider.data_collection`, region + `zdr` + agreement + least + revocation + rotation. No invented no-retention + `zdr`.
- **WhatsApp payment-received acknowledgment `payment_received_ack`.** `FEATURE_CONFIRMATION_MESSAGES`, `FEATURE_WHATSAPP_NOTIFICATIONS`, `FEATURE_META_OUTBOUND`, `FEATURE_PAYMENT_USER_CONTACT`, + `app_settings.whatsapp_payment_received_enabled`, `app_settings.send_payment_received_acknowledgments`. On `payment.approved`, send **`Payment received successfully`** or accurate **`Payment was received successfully`** via WhatsApp only if per-user `payment_directory.confirmation_messages_enabled`, `consent`, `confirmation_channel='whatsapp'`, verified contact `phone`, `normalized_phone`, `original_phone`, verified provider + `template`, `payment_received_template`, `payment_received_language`, `locale`, `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `rent`, `property`, `unit`, `rent_period`, + `policy`.
- Ack content `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `currency`, `payment_date`, `payment_time`, `rent_period`, `property`, `unit`, `confirmation`, `approved`. No invented `new_balance`, `transaction_cost`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, rent + accounting + `reconciled`, `bank`, `finalized`, `recorded`, `payment` claims unless verified. `payment.approved`, `payment.confirmation_sent`, `payment.failed`.
- Conditional verified provider + `X-Hub-Signature-256`, verify-token, Bearer + `META_APP_SECRET`, `META_ACCESS_TOKEN`, `META_GRAPH_API_VERSION`, `META_PHONE_NUMBER_ID`, `META_BUSINESS_ACCOUNT_ID`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_*`, `META_*`, `WHATSAPP_CLOUD_API`, `payment_received`, approved `template`, `m_pesa`, `paybill`, `m_pesa_paybill`. `X-Hub-Signature-256`.
- `message_delivery`, `outbox_events`, stable `event_id`, `idempotency_key`, `payment_id`, `payment_directory_id`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `m_pesa`, `paybill`, `m_pesa_paybill`, `review_version`. No duplicate + no repeated.
- **WhatsApp off.** `whatsapp_payment_received_enabled=false`, `send_payment_received_acknowledgments=false`, `FEATURE_CONFIRMATION_MESSAGES=false`, `FEATURE_WHATSAPP_NOTIFICATIONS=false`, `FEATURE_META_OUTBOUND=false`, `FEATURE_PAYMENT_USER_CONTACT=false`, per-user `confirmation_messages_enabled=false`, `consent=false`, `confirmation_channel`, `payment_directory`. No WhatsApp API call + no `template` + no provider secret read + no `message_delivery`. In-app `Payment was received successfully` still works. `FEATURE_DISPUTE_MESSAGES`, `FEATURE_MPESA_OUTBOUND`, `FEATURE_SMS_OUTBOUND`, `FEATURE_DISPUTE`, `payment.disputed`, `m_pesa`, `paybill`, `m_pesa_paybill`, `dispute`.

### Feature toggles

| Toggle                                                                                                                                                                                                           | Purpose                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `FEATURE_MPESA_REGEX_FAST_PATH`                                                                                                                                                                                  | Safe known template can skip model after regex + validation + `source_match`, no-duplicate + `policy`.      |
| `FEATURE_AI_PARSING`                                                                                                                                                                                             | Lightest verified model for ambiguous + incomplete + conflicting + unknown + nonmatching verified messages. |
| `FEATURE_MODEL_ESCALATION`                                                                                                                                                                                       | Stronger model only if lightest model misses measured thresholds.                                           |
| `FEATURE_LIGHTER_MODEL_VARIANT`                                                                                                                                                                                  | Verified lighter-model variant only after contract + accuracy + cost + latency tests.                       |
| `FEATURE_OPENROUTER_IMAGE_EXTRACTION`, `FEATURE_IMAGE_PROOF`, `FEATURE_MPESA_SCREENSHOT_EXTRACTION`                                                                                                              | Optional verified images + screenshots + proof. Plain Paybill doesn't need.                                 |
| `FEATURE_CONFIRMATION_MESSAGES`, `FEATURE_DISPUTE_MESSAGES`                                                                                                                                                      | Optional outbound.                                                                                          |
| `FEATURE_META_OUTBOUND`, `FEATURE_WHATSAPP_NOTIFICATIONS`, `FEATURE_MPESA_OUTBOUND`, `FEATURE_SMS_OUTBOUND`, `FEATURE_PAYMENT_USER_CONTACT`                                                                      | Optional verified provider outbound.                                                                        |
| `FEATURE_BATCHING`, `FEATURE_CSV_DIRECTORY_IMPORT`, `FEATURE_ACCOUNTING_DIRECTORY_SYNC`, `FEATURE_LOCAL_RENT_LEDGER`, `FEATURE_LOCAL_PAYMENT_EXECUTION`, `FEATURE_ACCOUNTING_WRITE`, `FEATURE_PAYMENT_EXECUTION` | Optional separate scope.                                                                                    |

All optional features default off; `ai_parsing_enabled` remains off until verified + budget + privacy + admin enables. Price-sensitive mode uses regex + human + in-app only. No toggle bypasses verified intake + schema + source + duplicate + `review`, `audit`, `policy`, `RLS`, `review_version`, retention + safe rendering + human.

### Runtime + reliability

- **Next.js + Supabase Postgres / Auth / Storage + Supabase Edge Functions.** No Cloudflare. `workflow/` removed. Root no longer invokes `pnpm --dir workflow`.
- `supabase/functions/...`: `m-pesa-paybill`, `payments-webhook`, `process-payment`, `payment-approved`, `reconciliation`, `dispute`, `confirmation`, `m_pesa`, `paybill`, `m_pesa_paybill`. Verify current CLI + runtime + test + deploy + secrets + local + version.
- Confirm actual provider + webhook envelope + raw-body verification + HMAC-SHA256 + `X-Hub-Signature-256`, verify-token + Bearer + `META_*`, `M_PESA_*`, `MPESA_*`, `PROVIDER_*`, shared secret + replay + source + `sender`, `recipient`, `tenant`, `message_type`, `provider_message_id`, `event_id`, `received_at`, timestamp + content type + max payload + retry + `Retry-After`, safe ack. Conditional verified transport. Body sample isn't transport verification.
- Raw insert immediate + atomic + idempotent. Unique replay `(provider, provider_message_id)`, `(provider, event_id)`, safe checksum fallback. Concurrent + restart + replay + redelivery + duplicate safe + no duplicate + no overwrite corrected + approved.
- State `received`, `processing`, `needs_review`, `approved`, `rejected`, `corrected`, `failed`, `timed_out`, `disputed`, `finalized`, `recovered`, `resolved`, `unrelated`, `malformed`, `unknown`, `duplicate`, `workflow-start-failed`. `reconciliation_status`.
- Atomic claim + lease + `retry_count`, `attempt`, `max_attempts`, `last_error`, `locked_at`, `locked_by`, `available_at`. Retry transient + `429`, `499`, `500`, `502`, `503`, `Retry-After`, backoff + jitter + cap. Invalid + schema + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `payment_directory`, `rent`, `property`, `unit`, auth + policy + duplicate + terminal rejected.
- `outbox_events`: `event_type`, `event_version`, `event_id`, `idempotency_key`, `payment_id`, `payload`, `status`, `attempts`, `available_at`, `locked_at`, `locked_by`, `published_at`, `acknowledged_at`, `dead_lettered_at`, `last_attempt_at`, `last_error`, `correlation_id`. Unique + transactional + retry + DLQ + safe replay. Consumer checks `event_id`, `idempotency_key`, prior success.
- Recovery scan orphaned + stale + `received`, `processing`, `needs_review`, `failed`, `timed_out`, `disputed`, `reconciliation`, `confirmation`, `message`, `event`, `outbox`, `dead_letter`. No lost + no silent + safe replay + no repeated + no re-approval.
- **Optional batching `FEATURE_BATCHING`.** `Promise.all`, `Promise.allSettled`, chunking, fan-out, fan-in, `MAX_BATCH_SIZE`, `MAX_CONCURRENCY`, `MAX_QUEUE_DEPTH`, `RETRY_LIMIT`, `REVIEW_TIMEOUT`, per-item + per-tenant + per-payment + no duplicate + ordering + `m_pesa`, `paybill`, `m_pesa_paybill`. **200 synthetic payments** test. Supabase Edge Functions aren't assumed checkpointed workflows.
- Structured logs + metrics `received`, `verification_failed`, `duplicate`, `extraction`, `regex`, `model`, `source_match`, `confidence`, `validation`, `needs_review`, `approved`, `corrected`, `rejected`, `retry`, `failed`, `timed_out`, `disputed`, `reconciliation`, `recovered`, `confirmation`, `event`, `outbox`, `dlq`. Redact secrets + PII + payment + raw `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `X-Hub-Signature-256`, `META_APP_SECRET`, `META_ACCESS_TOKEN`, Bearer.

---

## Current repository snapshot

- `apps/web`: Next.js + React + TS + TanStack Query + TanStack Form + Zod + Supabase + payments + profiles + users + dashboard + settings + proof. `@repo/ui`. No `packages/shared`.
- `payments` current `numeric(12,2)`, KES + 3-letter `currency`, `m_pesa_paybill`, `m_pesa_confirmation`, `direct_bank_transfer`, `bank_in_person`, `bank_receipt`, `transfer_receipt`, `other`, `transaction_reference`, `payment_date`, `rent_period`, `original_media_path`, `status`, `reviewed_by`, `reviewed_at`, `created_by`, `created_at`, `updated_at`, `tenant_name`, `tenant_phone`, `property`, `unit`, `notes`. No `amount_minor`.
- `profiles` `admin`, `employee`. `audit_log`, `get_payment_dashboard`, `payment-proof`. `PaymentMedia` accepts external + `data:` + `blob:`; harden. `PaymentForm` proof + `original_media_path`.
- **Checked foundation:** `[x]` README + architecture + instructions; `[x]` payments + profiles + audit + dashboard + proof + Supabase Auth + RLS; `[x]` TanStack + reusable + payments + users + login; `[x]` format + `git diff --check`, `pnpm run lint`, `pnpm run check-types`, `pnpm test`, `pnpm run build`; `[x]` prior plan analysis + amendment.
- Not implemented: raw inbox + canonical M-Pesa extraction + `m_pesa`, `paybill`, `m_pesa_paybill`, confidence + `source_match`, `corrected`, `approved`, `rejected`, `disputed`, `reconciliation`, `outbox`, `payment_directory`, payment user + events + `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`.

---

## Actual M-Pesa Paybill Confirmation sample

Three synthetic samples share layout. `FAKE BANK`. Safe fixtures replace `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `m_pesa`, `paybill`, `m_pesa_paybill`, `phone`, `URL`, `property`, `rent`.

```text
TST1234567 Confirmed. Ksh500.00 sent to FAKE BANK for account 1234567890 on 8/12/26 at 10:03 AM New M-PESA balance is Ksh119.50. Transaction cost, Ksh5.00.Amount you can transact within the day is 499,445.00. See all your balances now https://example.invalid/redacted

0700 000000
```

Variants:

| Sample | `m_pesa_transaction_id`, `transaction_reference` | `amount`     | `trailing_phone_line` |
| ------ | ------------------------------------------------ | ------------ | --------------------- |
| 1      | `TST1234567`                                     | `Ksh500.00`  | `0700 000000`         |
| 2      | `TST1234568`                                     | `Ksh7500.00` | `0700 000001`         |
| 3      | `TST1234569`                                     | `Ksh7500.00` | `0700 000002`         |

### Known fields + unknowns

**Known:** `m_pesa_transaction_id`, `transaction_reference`, `payment_method='m_pesa_paybill'`, `amount`, `currency='KES'`, `recipient_name`, `payment_account`, `payment_date`, `payment_time`, `new_balance`, `transaction_cost`, `daily_transaction_limit`, `balance_check_url`, `trailing_phone_line`, `original`, `provider`, `Confirmed`, `Ksh`, `sent to`, `for account`, `on`, `at`, `AM`, `PM`, `New M-PESA balance is`, `Transaction cost`, `Amount you can transact within the day is`, `See all your balances now`.

- `amount`: `Ksh500.00`, `Ksh7500.00`.
- `new_balance`: `Ksh119.50`.
- `transaction_cost`: `Ksh5.00`.
- `daily_transaction_limit`: `499,445.00`, **without `Ksh`.**
- `payment_account`: `1234567890`.
- `recipient_name`: `FAKE BANK`.
- `payment_date` + `payment_time`: `8/12/26`, `10:03 AM`.
- `balance_check_url`: `https://example.invalid/redacted`; don't render + fetch + log + trust.

**Verify before relying on:** `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, + actual provider + `D/M/YY` + timezone + `.00`, `.50`, `Ksh5.00.Amount`, `M-PESA`, `paybill_number`, `paybill_account`, `recipient`, `recipient_phone`, `payer`, `payer_name`, `payer_phone`, `sender`, `rent_period`, `property`, `unit`, `payment_for`, `trailing_phone_line` meaning + `payment_account` meaning + `trailing_phone_line`, `balance_check_url`, `new_balance`, `transaction_cost`, `daily_transaction_limit`.

Don't invent `impa`, `impa_code`, `m_pesa_transaction`, `m_pesa`, `paybill`, `m_pesa_paybill`, `rent`, `property`, `unit`, `rent_period`, `payment_for`, `payment_type`, `transaction_type`, `recipient`, `payer`, `amount_minor`. `payment_method` + `m_pesa_paybill` known. `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `m_pesa`, `paybill`, `m_pesa_paybill`.

### Canonical schema + tests

`RawMessage`, `PaymentMessage`, `MpesaPaybillConfirmation`, `PaymentExtraction`, `PaymentExtractionField`, `Confidence`, `SourceMatch`, `ValidationIssue`, `ExtractionMethod`, `ReviewStatus`, `ReviewAction`, `ReviewDecision`, `ReviewEvent`, `PaymentApprovedEvent`, `PaymentRejectedEvent`, `PaymentDisputedEvent`, `PaymentDisputeResolvedEvent`, `PaymentConfirmationSentEvent`, `PaymentFailedEvent`, `PaymentRetryRequestedEvent`, `PaymentDirectoryEntry`, `CsvImportReport`, `Dispute`, `ReconciliationMatch`, `ReconciliationException`, `BankStatementEntry`, `OutboxEvent`, `MediaReference`, `ApiError`.

**Parsing:** preserve original + extracted + normalized + corrected + approved + raw + evidence + source span. Regex finds candidates only. `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `m_pesa`, `paybill`, `m_pesa_paybill`, `payment_method`, `payment_type`, `recipient`, `payer`, `rent`, `property`, `unit`, `rent_period`, + `m_pesa_transaction_id`, `transaction_reference`.

**Tests:** independently checked expected output + raw source + all known fields + variants; no invented + no extra + exact + formatting + `Ksh`, `.00`, `.50`, `Ksh5.00.Amount`, commas + punctuation + blank + `M-PESA`, `m_pesa`, `paybill`, `m_pesa_paybill`, case + whitespace + line + Unicode + truncated + malformed + missing + conflicting + duplicate + replay + injection + invalid amount + date + reference + phone + account + `m_pesa`, `paybill`, `m_pesa_paybill`. Not test parser output against itself.

---

## Phases

### Phase 0 - Baseline + scope

- [ ] `git status`, `pnpm install`, baseline `lint`, `check-types`, `test`, `build`, format; record unrelated baseline.
- [ ] Confirm Node `>=24`, pnpm `11.25.0`, package `web`, `apps/web`, port `7000`, Supabase CLI + local + migrations + generated + test users.
- [ ] Confirm actual provider + event + accounting + `payment_directory`, `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `rent`, `property`, `unit`, `rent_period`, + `policy`.
- [ ] Confirm canonical required + optional + confidence + `source_match`, `field_confidence`, `overall_confidence`, `validation`, amount + `amount_minor`, KES + `currency`, `D/M/YY` + timezone + `m_pesa`, `paybill`, `m_pesa_paybill`.
- [ ] Confirm `review` roles + payment user + `payment_directory`, `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `review_version`.

### Phase 1 - Supabase schema + RLS + storage

- [ ] `raw_messages`, `messages`, extend `payments`, `payment_directory`, `audit_log`, `outbox_events`.
- [ ] `app_settings`. `ai_parsing_enabled`, `preferred_model`, `preferred_models`, `fallback_models`, `classification_model`, `extraction_model`, `model_settings`, `max_tokens`, `max_daily_tokens`, `max_monthly_tokens`, `max_daily_cost`, `max_monthly_cost`, `whatsapp_payment_received_enabled`, `send_payment_received_acknowledgments`, `payment_received_template`, `payment_received_language`, `model_allowlist`, `version`. Admin-only + `RLS`, `audit`, no secrets. Per-user `payment_directory.confirmation_messages_enabled`, `consent`, `confirmation_channel`, `phone`, `m_pesa`, `paybill`, `m_pesa_paybill`.
- [ ] `reconciliation_runs`, `reconciliation_imports`, `bank_statement_entries`, `reconciliation_matches`, `reconciliation_exceptions`, `disputes`, `message_delivery`, `processing_attempts`.
- [ ] Add verified canonical fields only. `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`.
- [ ] `raw_messages` original + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, + `raw`, `checksum`, `source`, `review`.
- [ ] Unique replay + FK + check + index + `NOT NULL`, `CHECK`, `UNIQUE`, `ON DELETE`, `ON UPDATE`, confidence + amount + currency + status + timestamps. Check current `payments_transaction_reference_unique`.
- [ ] RLS + server + `m_pesa`, `paybill`, `m_pesa_paybill`, + scope + field restrictions + insert-only `audit`, `outbox`.
- [ ] Reviewer + payment user + admin + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `m_pesa`, `paybill`, `m_pesa_paybill`.
- [ ] Retention + deletion + redaction + backup + test + original + corrected + approved + `m_pesa`, `paybill`, `m_pesa_paybill`.
- [ ] Optional proof + private + signed + MIME + size + checksum + safe rendering + no external + `data:` + `blob:`. `balance_check_url` in Paybill body isn't render + fetch permission.

### Phase 2 - Admin + review + API

- [ ] `/review`, `/review/[id]`, `/review/[id]/history`, `/messages`, `/messages/raw`, `/messages/processed`, `/payment-directory`, `/reconciliation`, `/disputes`, `/audit`.
- [ ] **`/settings`.** Add `app_settings`. `ai_parsing_enabled`, `preferred_model`, `preferred_models`, `fallback_models`, `classification_model`, `extraction_model`, `model_settings`, `max_tokens`, `max_daily_tokens`, `max_monthly_tokens`, `max_daily_cost`, `max_monthly_cost`, `model_allowlist`, `whatsapp_payment_received_enabled`, `send_payment_received_acknowledgments`, `payment_received_template`, `payment_received_language`. Admin + `policy`, `review`.
- [ ] Model picker uses verified `GET /api/openrouter/models` + live discovery; saved choices server-validated + `model_allowlist`, `supported_parameters`, `endpoints`, `context_length`, `pricing`, `provider`, `source_match`, `accuracy`, `confidence`, `cost`, `latency`, `reliability`, `privacy`. `preferred_model`, `preferred_models`, `fallback_models`.
- [ ] `GET /api/settings`, `PATCH /api/settings`, `POST /api/settings/validate`, `POST /api/settings/test`, `POST /api/me/preferences`, `GET /api/me/preferences`; verify route names. `POST /api/settings/test` disabled unless admin + explicit `FEATURE_*`, synthetic + `max_cost`, `max_tokens`, `max_daily_tokens`, `max_monthly_tokens`, `max_daily_cost`, `max_monthly_cost`, + no hidden paid call.
- [ ] Settings + model + WhatsApp + confirmation + dispute + regex + AI + `FEATURE_*`, `m_pesa`, `paybill`, `m_pesa_paybill`.
- [ ] **Off test:** `ai_parsing_enabled=false` + `FEATURE_AI_PARSING=false`, `whatsapp_payment_received_enabled=false`, `send_payment_received_acknowledgments=false`, `FEATURE_CONFIRMATION_MESSAGES=false`, `FEATURE_WHATSAPP_NOTIFICATIONS=false`, `FEATURE_META_OUTBOUND=false`, `FEATURE_PAYMENT_USER_CONTACT=false`. No OpenRouter + model + `template`, + provider + `message`, + `outbox`, + secret read + token + cost + `message_delivery`.
- [ ] **On test:** verified `preferred_model`, `preferred_models`, `fallback_models`, `model_settings`, `max_tokens`, `max_daily_tokens`, `max_monthly_tokens`, `max_daily_cost`, `max_monthly_cost`, + `FEATURE_AI_PARSING`, + per-user `confirmation_messages_enabled`, `consent`, `confirmation_channel`, + `whatsapp`, + `template`, + `payment_received`.

- [ ] Raw + processed + payments + filters + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, + pagination + `source`.
- [ ] Original + extracted + corrected + approved + evidence + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, + `validation`, `confidence`.
- [ ] `approve`, `correct_and_approve`, `reject`, `retry`, `escalate`, `dispute`, + `m_pesa`, `paybill`, `m_pesa_paybill`.
- [ ] Server routes `GET /api/messages`, `GET /api/messages/raw`, `GET /api/messages/processed`, `GET /api/payments`, `GET /api/payment-directory`, `GET /api/review/:id`, `POST /api/review/:id/events`, `POST /api/payments/:id/approve`, `POST /api/payments/:id/correct-and-approve`, `POST /api/payments/:id/reject`, `POST /api/payments/:id/retry`, `POST /api/payment-directory`, `POST /api/payment-directory/import-csv`, `POST /api/reconciliation/run`, `POST /api/disputes`, `POST /api/disputes/:id/resolve`, `GET /api/audit`.
- [ ] Server attaches `reviewer`, `approved_by`, `approved_at`, `review_version`, `event_id`, `correlation_id`, `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `approved`, `original`, `corrected`.
- [ ] `admin`, `employee`, `human_agent`, `real_estate_agent`, `payment_user`, `m_pesa`, `paybill`, `m_pesa_paybill`, + `auth`, `CSRF`, `origin`, `CORS`, `schema`, `version`, `duplicate`, `safe errors`, `correlation`, `rate`, `size`, `ownership`, `tenant`, `property`, `rent`.

### Phase 3 - Payment-user portal

- [ ] `/me`, `/portal`, `/me/payments`, `/me/pending`, `/me/history`, `/me/disputes`, `/me/preferences`, `/payments/my`, `/payments/[id]`.
- [ ] `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `rent`, `property`, `unit`, `rent_period`, `m_pesa`, `paybill`, `m_pesa_paybill`, `review`.
- [ ] `Pending`, `Received`, `Processing`, `NeedsReview`, `Approved`, `Payment was received successfully`, `Payment received successfully`, `Payment approved; processing in your accounting system`, `Rejected`, `Corrected`, `Disputed`, `Reconciliation`, `Recovered`, `Resolved`, `Failed`, `TimedOut`, `MissingFromBank`, `AmountMismatch`, `Duplicate`, `Unknown`, `Malformed`.
- [ ] Own `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `currency`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `approved`, `corrected`, `rejected`, `disputed`, `reconciliation`, + `reason`.
- [ ] Optional `FEATURE_CONFIRMATION_MESSAGES`, `FEATURE_DISPUTE_MESSAGES`, correction + dispute.
- [ ] Empty + loading + error + unauthorized + forbidden + not-found + no-payments + pending + paid + responsive + accessible.

### Phase 4 - Supabase Edge Functions + M-Pesa Paybill pipeline

0. `load-app-settings`
1. `receive-and-validate`
2. `persist-raw-message`
3. `persist-processed-message`
4. `claim`
5. `deterministic-mpesa-paybill-preextract`
6. `classify-and-extract`
7. `normalize`
8. `validate`
9. `check-duplicate`
10. `match-payment-directory`
11. `check-source-match`
12. `score-confidence`
13. `persist-extraction`
14. `notify-review-ready`
15. `wait-for-review`
16. `persist-review`
17. `finalize-approved`
18. `emit-payment-approved`
19. `optional-send-confirmation`
20. `optional-queue-reconciliation`
21. `mark-complete`

- [ ] `load-app-settings`. `app_settings`: `ai_parsing_enabled`, `preferred_model`, `preferred_models`, `fallback_models`, `classification_model`, `extraction_model`, `model_settings`, `max_tokens`, `max_daily_tokens`, `max_monthly_tokens`, `max_daily_cost`, `max_monthly_cost`, `whatsapp_payment_received_enabled`, `send_payment_received_acknowledgments`, `payment_received_template`, `payment_received_language`, `FEATURE_AI_PARSING`, `FEATURE_CONFIRMATION_MESSAGES`, `FEATURE_WHATSAPP_NOTIFICATIONS`, `FEATURE_META_OUTBOUND`, `FEATURE_PAYMENT_USER_CONTACT`.
- [ ] Regex known template + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, + `Confirmed`, `Ksh`, `Ksh5.00.Amount`.
- [ ] **Conditional `classify-and-extract`.** Run lightest verified OpenRouter + `preferred_model`, `preferred_models`, `fallback_models`, `classification_model`, `extraction_model`, `model_settings`, `max_tokens`, `max_daily_tokens`, `max_monthly_tokens`, `max_daily_cost`, `max_monthly_cost`, `policy` only if `app_settings.ai_parsing_enabled` + `FEATURE_AI_PARSING`, safe verified input + `source`, `schema`, `budget`, `policy`. `classify`, `extract`, `unknown`, `malformed`, `unrelated`, `duplicate`, `needs_review`, `regex_model_agreement`, `model_output`, `regex_output`, `confidence`, `source_match`. No invention + no payment instruction + no paid when off + no paid when regex + no duplicate + no replay + no invalid + no `unrelated`. Disabled → `regex_only`, `original`, `validation`, `source_match`, `confidence`, `needs_review`, `human`.
- [ ] **Conditional `optional-send-confirmation`.** WhatsApp `payment_received_ack` on `payment.approved`; `app_settings.whatsapp_payment_received_enabled`, `app_settings.send_payment_received_acknowledgments`, `FEATURE_CONFIRMATION_MESSAGES`, `FEATURE_WHATSAPP_NOTIFICATIONS`, `FEATURE_META_OUTBOUND`, `FEATURE_PAYMENT_USER_CONTACT`, `payment_directory.confirmation_messages_enabled`, `consent`, `confirmation_channel='whatsapp'`, verified `phone`, `template`, `payment_received_template`, `payment_received_language`, `locale`, `m_pesa`, `paybill`, `m_pesa_paybill`. `message`, `message_delivery`, `event_id`, `idempotency_key`. No call when off.
- [ ] `source_match` raw + verified webhook + extracted + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `m_pesa`.
- [ ] `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `rent`, `property`, `unit`, `rent_period`, `payment`, `m_pesa`, `paybill`, `m_pesa_paybill`.
- [ ] Optional verified outbound provider + `FEATURE_CONFIRMATION_MESSAGES`, `FEATURE_DISPUTE_MESSAGES`, `FEATURE_META_OUTBOUND`, `FEATURE_WHATSAPP_NOTIFICATIONS`, `FEATURE_MPESA_OUTBOUND`, `FEATURE_SMS_OUTBOUND`, `FEATURE_PAYMENT_USER_CONTACT`, `X-Hub-Signature-256`, `META_*`.

### Phase 5 - Month-end reconciliation + `missing_from_bank`

- [ ] Verified bank statement + period + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `m_pesa`, `paybill`, `m_pesa_paybill`, `rent`, `property`, `unit`, `rent_period`, CSV + spreadsheet.
- [ ] Confirm columns `m_pesa_transaction_id`, `transaction_reference`, `receipt`, `bank_reference`, `external_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `recipient`, `payer`, `paybill`, `paybill_account`, `paybill_number`, `property`, `unit`.
- [ ] Reconcile human-approved `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `currency`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `rent`, `property`, `unit`, `rent_period`, `tenant`, `landlord`, `original`, `corrected`, `approved`.
- [ ] Check `m_pesa_transaction_id`, `transaction_reference`, `TST1234567`, `TST1234568`, `TST1234569`, + `m_pesa`, `paybill`, `m_pesa_paybill`. No `impa_code`.
- [ ] **Search every field + entry in bank statement**, not only expected column.
- [ ] No match anywhere → `missing_from_bank`, `payment.disputed`, `reconciliation_exceptions`, `audit`, human + optional dispute.
- [ ] Conditions `matched`, `missing_from_bank`, `missing_from_paybill`, `duplicate`, `amount_mismatch`, `wrong_account`, `wrong_paybill`, `wrong_rent_period`, `invalid_transaction`, `already_reconciled`, `needs_review`, `malformed`, `disputed`, `recovered`, `resolved`, `rejected`. `reconciled` human + evidence.
- [ ] No silently `approved`, `finalized`, `recovered`, `resolved`, `duplicate`, `rejected`, `rent-paid`, `new_balance`, `m_pesa`, `paybill`, `m_pesa_paybill`. No infer payment failed + payment wasn't made. No auto-create + auto-send corrected + auto-reverse + duplicate.
- [ ] **Dispute template.** Send only when `FEATURE_DISPUTE_MESSAGES`, optional master + per-user + `consent`, verified `template`, `event_id`, `idempotency_key`, `review_version`, `policy`.

```text
We received a payment message from you with code `<M_PESA_TRANSACTION_ID>`, but we could not find that code on this month's bank statement. Kindly contact us, come to the office to confirm this, or check your records and send a corrected message.
```

`<M_PESA_TRANSACTION_ID>` maps `m_pesa_transaction_id`. `<TRANSACTION_REFERENCE>` alias only if verified same. The previous `<IMPA_CODE>` placeholder is removed.

- [ ] `missing_from_bank`, `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `rent`, `property`, `unit`.
- [ ] Recovery `corrected` + `replacement` + `original` M-Pesa Paybill Confirmation; verify `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `m_pesa`, `paybill`, `m_pesa_paybill`, `rent`, `property`, `unit`, `rent_period`; re-run + match + `audit`.
- [ ] Check `m_pesa_transaction_id`, `transaction_reference`, `provider_message_id`, `event_id`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `m_pesa`, `paybill`, `m_pesa_paybill`, `rent`, `property`, `unit`, `rent_period`, `payment`, `recovered`. No duplicate + no `rent` + no `accounting`.
- [ ] No correction if not sent. External accounting correction + reversal + reconciliation + `event`, `audit`, explicit + `review` + `policy`.

### Phase 6 - Full verification + docs + security + packaging

```sh
pnpm run lint
pnpm run check-types
pnpm test
pnpm run build
pnpm format
pnpm exec vp fmt --check PLAN.md
git diff --check
```

Conditional verified Supabase CLI test + migration + generated + RLS + Edge + safe local + `deploy` only explicitly authorized. **No `workflow`, `pnpm --dir workflow`, Cloudflare, Wrangler, `cf`, D1, `apps/cloudflare-ai`.**

- [ ] Unit + contract + integration + DB + RLS + API + server + component + browser + replay + recovery + `m_pesa`, `paybill`, `m_pesa_paybill`.
- [ ] `payment.approved`, `payment.rejected`, `payment.disputed`, `payment.dispute_resolved`, `payment.confirmation_sent`, `payment.failed`, `payment.retry_requested`, `payment.received`, `payment.extracted`, `payment.needs_review`, `payment.corrected_approved`, `m_pesa`, `paybill`, `m_pesa_paybill`.
- [ ] Conditional verified OpenRouter + image + model tests + `m_pesa`, `paybill`, `m_pesa_paybill`.
- [ ] Sync README + `docs/architecture-decisions.md` + app README + shared. Replace stale Cloudflare + `workflow`, `apps/cloudflare-ai`, D1 + Hono + Wrangler + Workflows + `impa`, `impa_code`, `FEATURE_IMPA_REGEX_FAST_PATH`.
- [ ] Use `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `FEATURE_MPESA_REGEX_FAST_PATH`.
- [ ] Document `m_pesa`, `paybill`, `m_pesa_paybill`, `payment.approved`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `currency`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `approved`, `original`, `corrected`, `review_version`, `event_id`, `idempotency_key`.
- [ ] Architecture + trust + raw + processed + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `rent`, `property`, `unit`, `rent_period`, `review`, `audit`, `dispute`, `reconciliation`.
- [ ] Confidence `source_match`, `field_confidence`, `overall_confidence`, `classification_confidence`, `extraction_confidence`, `source_match_confidence`, `regex_confidence`, `regex_model_agreement`.
- [ ] `payment_directory`, payment user + `m_pesa`, `paybill`, `m_pesa_paybill`.
- [ ] Optional `FEATURE_*`, per-user + global + `consent`, `template`, `policy`.
- [ ] Security + privacy `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, + no `real`, no `secret`, no `PII`.
- [ ] Safe + no placeholders + no invented + no generated + honest + `m_pesa`, `paybill`, `m_pesa_paybill`.

### Security + privacy checklist

- [ ] Scan repo + staged + generated + test + screenshots + logs + commits for secrets + real customer + payment + PII. No `.env`, `.dev.vars`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`, `OPENROUTER_API_KEY`, `META_APP_SECRET`, `META_ACCESS_TOKEN`, `X-Hub-Signature-256`, `Bearer`, provider + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `FAKE BANK`, or secret + `real`. Safe `app_settings`, `preferred_model`, `preferred_models`, `fallback_models`, `whatsapp_payment_received_enabled`, `send_payment_received_acknowledgments`, `payment_received_template`, `payment_received_language`, `m_pesa`, `paybill`, `m_pesa_paybill`, + payment data aren't secret + can require access + retention controls.
- [ ] `NEXT_PUBLIC_*` safe only. Service + provider + accounting + payment + confirmation + dispute + reconciliation + `m_pesa`, `paybill`, `m_pesa_paybill`, secrets server.
- [ ] No PII + payment + raw + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, logs + `prompts` + `event`.
- [ ] `balance_check_url`, `trailing_phone_line`, `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `original`, `source`, `sender`, `recipient`, `payer`, `phone`, `account`, `property`, `unit`, `rent`, `payment`, `event`, `rent_period` untrusted + not instructions + no XSS + no SSRF + no render + no model override.
- [ ] `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, retention + raw + `message`, `event`, `audit`, `dispute`, `reconciliation`, `confirmation`, `outbox`, `dlq`, `m_pesa`.
- [ ] Don't trust `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `rent`, `property`, `unit`, `payment`, `source`, + `review`.

### Production rollout

- [ ] Verified Next.js + Supabase + Edge + provider `m_pesa`, `paybill`, `m_pesa_paybill`, webhook + URL + secrets + `RLS`, `private`, `backup`, `retention`, `migration`, `observability`, `recovery`, `dlq`.
- [ ] `payment_directory`, `consent`, `confirmation`, `dispute`, `m_pesa`, `paybill`, `m_pesa_paybill`.
- [ ] `payment.approved`, `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `currency`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, `approved`, `original`, `corrected`, `review_version`, `event_id`, `idempotency_key`, `rent`, `property`, `unit`, `rent_period`.
- [ ] Optional `FEATURE_*` + verified + authorized + human + `policy`.
- [ ] No real + secrets + `m_pesa`, `paybill`, `m_pesa_paybill`, `m_pesa_transaction_id`, `transaction_reference`, `payment_account`, `recipient_name`, `amount`, `payment_date`, `payment_time`, `transaction_cost`, `new_balance`, `daily_transaction_limit`, `trailing_phone_line`, `balance_check_url`, invented + auto + duplicate + irreversible + `rent`, `payment`, `accounting`, `reconciliation`, `confirmation`, `dispute`, `new_balance`.
- [ ] TypeScript only. No Python. No `workflow`. No payment processing + no auto-approval + no irreversible payment unless separate verified + policy + explicit + human.

## References

- [`README.md`](README.md)
- [`docs/architecture-decisions.md`](docs/architecture-decisions.md)
- [`apps/web/README.md`](apps/web/README.md)
- [`apps/web/supabase`](apps/web/supabase)
- [`AGENTS.md`](AGENTS.md)
- [Supabase](https://supabase.com/)
- [Supabase Edge Functions](https://supabase.com/docs/guides/functions)
- [OpenRouter](https://openrouter.ai/)
- [OpenRouter API](https://openrouter.ai/docs)
- [OpenRouter structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs.md)
- [OpenRouter model discovery](https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties.md)
- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Next.js](https://nextjs.org/)
- [M-Pesa](https://www.safaricom.co.ke/)
- [Turborepo](https://turborepo.dev/)
- [pnpm](https://pnpm.io/)
