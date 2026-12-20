# Plan

Last Mile Workflow captures rent payments that tenants forward as M-Pesa confirmation messages over WhatsApp, puts them in front of staff for verification, sends verified payments to the accounting system, and flags the ones that do not match the bank statement at month end.

The project runs locally and is shown through Demo tools; nothing here assumes a hosted deployment. The remaining work is scheduled over three days, 2026-12-17 to 2026-12-19 (see [Schedule](#schedule)).

## Ground rules

- A person verifies every payment, either in the review queue or by applying a bank-statement import they have previewed. Regex or a model can pre-fill fields; neither approves.
- Dashboard numbers come from plain filtered queries (`select … where status in (…) and created_at >= …`), not bespoke RPCs. Add an RPC only when a query genuinely cannot be expressed through PostgREST.
- Anything that costs the client money per use (outbound messages, model calls) is off by default, opt-in in Settings, and shows a cost estimate next to the switch.
- A tenant's data is only ever looked up by an identity the server resolved (verified WhatsApp sender, signed-in session), never by an identifier the model or the message text supplied.
- UI uses stock shadcn components from `apps/web/src/components/ui`. Do not fork primitives for one-off styling.

## Status vocabulary

| View (UI tab, `?view=`) | `payments.status` values   | Meaning                                                  |
| ----------------------- | -------------------------- | -------------------------------------------------------- |
| Unverified              | `received`, `needs_review` | No reviewer has acted yet                                |
| Verified                | `approved`, `reconciled`   | A reviewer approved it; `reconciled` = also on bank stmt |
| Disputed                | `disputed`                 | Month-end reconciliation could not find the M-Pesa code  |
| Rejected                | `rejected`, `failed`       | Reviewer rejected it, or processing failed               |

Source of truth: `apps/web/src/modules/payments/payment-views.ts`.

## Done

### Phase 0: UI cleanup and overview (2026-12-11)

- [x] App shell moved to `app/(app)/layout.tsx`, so the session check and sidebar mount once instead of on every navigation.
- [x] Stock shadcn `sidebar`, `card`, `table` restored; one-off forks and the duplicate sidebar-state provider removed.
- [x] Green theme moved from `.app-shell` to `:root`/`.dark` so dialogs, sheets and menus (portals) use it too.
- [x] Geist Mono wired to `font-mono`; theme applied before hydration (no light flash); theme picker in the user menu and Settings.
- [x] Overview: period toggle (`?period=today|7d|30d|month|all`), cards for captured (with status breakdown bar), verified (x of y), unverified and disputed (each linking to the filtered payments list), and the 10 latest payments below.
- [x] Payments: status tabs with counts, search, method filter, period filter, `?tenant=<phone>` filter (click a phone number), row menu with Mark verified / Mark disputed / Reject / Edit / Delete, edit form in a side sheet, delete confirmation dialog.
- [x] Staff page (was "Users") with role select, active switch, add-staff sheet, remove confirmation.
- [x] Migration `20261211090000_payment_disputed_status.sql`: adds `disputed`, drops `get_payment_dashboard()`.

### Phase 1: Capture, review, tenants, tenant view (2026-12-11)

Migrations `20261211100000_tenant_role.sql` and `20261211100100_capture_and_review.sql`.

**Capture** (`src/modules/capture/whatsapp-routes.ts`, `src/modules/capture/`)

- [x] `GET` answers Meta's verification handshake with `WHATSAPP_VERIFY_TOKEN`.
- [x] `POST` checks `X-Hub-Signature-256` (HMAC-SHA256 of the raw body with `WHATSAPP_APP_SECRET`, timing-safe), then stores every message in `inbound_messages` before replying. Storage failure returns 500 so Meta redelivers. Redeliveries dedupe on the WhatsApp message id. Delivery receipts (`statuses`) are counted and dropped. An optional `WHATSAPP_PHONE_NUMBER_ID` ignores traffic for other numbers on the same app.
- [x] Parsing runs in `after()`, so Meta gets its 200 quickly. The paybill regex (`src/modules/capture/mpesa.ts`) extracts code, amount, account, date and time.
  - `processed`: a payment was created (`received`, or `needs_review` when the sender is unknown).
  - `duplicate`: the M-Pesa code was already captured; linked to the existing payment.
  - `ignored`: not a payment (chatter).
  - `failed`: an image with no text, or M-Pesa-looking text the regex cannot read. Shown on the Overview alert and the sidebar badge.
- [x] Unknown sender: a placeholder tenant (`source = 'whatsapp_auto'`, `full_name` null, WhatsApp profile name kept) is created so the payment has someone to point at.
- [x] `/inbox` (Capture log): every stored message with its result, status tabs, Retry, "stuck" detection (pending for over 5 minutes), "Received today: N" to compare against the WhatsApp chat, and **Capture a missed message**: staff paste the text from the WhatsApp app and it runs through the same parser (`channel = 'manual'`).
- [x] Verified end to end against the local dev server with signed payloads: bad signature 401; the same message id twice gives one row; the same M-Pesa code in a new message gives `duplicate`; an unknown number gives a placeholder tenant and a `needs_review` payment.

**Review** (`/review`, `components/review/`)

- [x] Queue of unverified payments, oldest first. **Start review** begins at the top. **Review from here** begins at that row and works down. The dialog takes a snapshot of the queue, so rows above the start point stay in the list afterwards and the summary offers to start from the top.
- [x] The dialog shows the WhatsApp message on the left and the captured fields on the right. Each field is editable and shows "Captured: X · Undo" once changed. **Accept** is disabled while anything is edited. **Amend & accept** is disabled until something is.
- [x] Keys: Enter accept (or amend & accept), N / Delete reject (outside inputs), ⌘/Ctrl+Backspace reject (anywhere), → / j skip, ← / k back, T identify sender, Esc close.
- [x] Unknown sender: accept is blocked until staff identify them. **Identify** (T) opens a sheet to search tenants, attach one, or name the placeholder as a new tenant inline. "Remember this number" adds the sender as an alternate phone for the chosen tenant, for a relative paying on their behalf. It is offered only for unidentified senders and refused by the database if another named tenant owns the number.
- [x] `public.review_payment` does every status change. It checks the status the reviewer saw (a concurrent reviewer gets error 40001), applies amendments, and writes a `payment_reviews` row with `decision = 'amended'` and a `{field: {from, to}}` diff. `payments.extracted` keeps what the parser read. The payment sheet shows the history with a "Human amended" badge.

**Tenants and the tenant view**

- [x] `tenants` table (phone in E.164, alternate phones, property, unit, monthly rent, rent start). `/tenants` shows "paid in full this month: X of Y", unidentified senders, search, and add/edit in a sheet.
- [x] `tenant` role. Tenants sign in and see `/` as **My payments**: left to pay this month, confirmed this month, waiting for confirmation, overall balance since rent start, a 6-month bar chart, and their payment list with plain labels ("Being checked", "Confirmed"). RLS limits them to their own tenant row and payments. Staff pages redirect them home.
- [x] Replaced the "view as tenant" preview with real impersonation in Demo tools (below).

### Phase 1b: Demo tools, live updates, detail views (2026-12-11)

The dashboard is recorded for demos rather than deployed, so these favour a smooth walkthrough.

- [x] **Demo tools** sheet (sidebar, `components/dev/`), only in `next dev` or with `NEXT_PUBLIC_DEV_TOOLS=true`. Routes under `/api/dev` return 404 otherwise and require an admin.
  - **Switch user**: signs the browser in as any staff member or tenant via a one-time magic-link token (`/api/dev/impersonate`). Tenants without a login get one (`tenant-<id>@demo.invalid`). The admin's own session is kept in localStorage; the banner's "Back to …" restores it.
  - **Incoming WhatsApp payments**: 1/10/50/100 messages, all at once or spread over 30 s / 2 min, optionally with messy ones (unknown numbers, half payments, screenshots, Buy Goods texts, resent codes, chatter). Each is a Meta-shaped payload run through the real store-and-process path. The run continues with the sheet closed; the sidebar shows progress.
  - **Sample data**: add 10 tenants, add 3 months of reconciled past rent, clear everything simulated (markers in `src/modules/dev/demo-data.ts`). Seed data is untouched.
- [x] **Realtime** (`src/hooks/use-realtime-sync.ts`, migration `20261211120000_realtime.sql`): payments, messages, tenants and reviews stream to every open screen. Changes are batched into one refetch, staff get a toast for new payments, and the header shows Live / Offline. Tenants receive only their own rows (RLS).
- [x] **Detail dialogs**: clicking a payment row opens details, "read from the message vs saved now" with amended fields marked, the WhatsApp message, what the parser reads, the raw Meta message object, review history, and actions (verify, dispute, reject, edit, delete). Clicking a capture-log row opens the message with Retry and Open payment.
- [x] Seed: `admin@email.com` (admin), `test@email.com` (employee), `tenant@email.com` (tenant, linked to Sample Amina Njoroge). The password is the email. It also seeds 13 tenants, 10 WhatsApp messages (two failed, one chatter) and one unknown sender ("Sample G. Kiptoo") to try Identify.
- [x] Self-signups are now inactive until an admin enables them. Previously a self-signup was an active employee who could read every payment.

## Decisions

Each is cheap to reverse now; change it here if it is wrong.

- **No Cloudflare.** The webhook, model calls and background work run in the Next.js app with Supabase as the state. ADR-0002 is superseded by ADR-0004 in `docs/architecture-decisions.md`.
- **Webhook runs in the Next.js app**, not a separate worker. `after()` covers the post-response processing.
- **Models through OpenRouter, one message per call, sent as it arrives.** Batching was considered: billing is per token so it saves little, and it delays every message in the batch. The model is called only when the regex fails.
- **LangChain.js for the model call.** `ChatOpenAI` from `@langchain/openai` pointed at OpenRouter's OpenAI-compatible base URL, with `withStructuredOutput` against a Zod schema shared with the regex parser. The same chain handles text and images. Check that OpenRouter's base URL and structured output work with the installed versions before building on it; if they do not, call OpenRouter directly and drop LangChain.
- **The model key lives in server env** (`OPENROUTER_API_KEY`), not in a table. The model ID and the on/off switch live in `workspace_settings`. Vault is unnecessary for a local project.
- **Accounting export is a webhook we call.** The accounting system has no integration we can use, so it registers a URL and we POST verified payments to it. Admin-only, so the admin has the final say on what leaves the system.
- **Statement import can confirm unverified payments.** A code found on the bank statement is stronger evidence than a reviewer reading a forwarded SMS. Unverified payments whose code is on the statement are listed separately in the preview, and applying the run moves them to `reconciled` with an audit row naming the admin.
- **Outbound messages are simulated without a Meta token.** With no `WHATSAPP_ACCESS_TOKEN`, a send is logged with status `simulated` and shown in the app, so the dispute flow can be demonstrated locally.
- **One office per deployment.** No `workspace_id`; `workspace_settings` is a single row.
- **Reject key is N / Delete.** The brief said "plus and nani keys", which could not be pinned to specific keys.
- **Impersonation is dev-only and unaudited.** Fine for local demos. Anyone deploying this must remove it or audit every switch.
- **Balance is computed here**: `monthly_rent × rent periods since rent_start_date − verified payments`. It ignores deposits, arrears from before the start date and penalties.

## Schedule

Three days. Each day ends with the app running and the Demo tools walkthrough still working. Day 3 ends with docs that describe only what exists.

### Day 1: model extraction (built 2026-12-16)

Migration `20261217090000_model_extraction.sql`.

- [x] `workspace_settings` (one row: `model_extraction_enabled`, `model_id`; admin-only update, audited) and `model_runs` (message, model, input kind, outcome, tokens, cost at listed price, latency, output, error). Both are in the realtime publication and `affectedKeys`. The accounting URL and dispute template columns come with Day 2 and Day 3.
- [x] `src/modules/capture/model-extraction.ts` calls `ai.extract` from `src/lib/ai`, which wraps LangChain `ChatOpenAI` pointed at OpenRouter, `withStructuredOutput` through a tool call (`record_mpesa_payment`) against the Zod schema in `src/modules/capture/model-fields.ts`. `validateModelExtraction` refuses a code that is not 10 letters and digits, a missing amount or date, and a date more than two days after the message arrived.
- [x] `src/modules/capture/process.ts`: regex first; when it fails on M-Pesa-looking text, or the message is an image, and model reading is on with a key set, the model reads it. Results: payment as `needs_review` with `extraction_method = 'model'`, `ignored` when the model says it is not a confirmation, `failed` with the reason otherwise. With model reading off, behaviour is unchanged.
- [x] Images: `src/modules/capture/media.ts` downloads from the Graph API with `WHATSAPP_ACCESS_TOKEN` and copies the image into `payment-proof/inbound/` (`inbound_messages.media_path`). Demo tools draw a synthetic SMS screenshot with `next/og` for each simulated image message; "Clear simulated data" removes them.
- [x] Settings → **Model reading** (admin): switch, searchable model picker from OpenRouter's public list (image input and tool calling, cheapest first, batch-only variants left out), price per million tokens, a per-message estimate, and this month's calls, failures and spend from `model_runs`. Without `OPENROUTER_API_KEY` the switch is disabled and the card says how to add it.
- [x] Review dialog shows the screenshot and a "Read by model · <model id>" badge; payment details already compare what was read with what is saved. The capture log dialog shows the screenshot.
- [ ] **Run it against a real key.** The chain was checked against a stubbed OpenRouter response (request shape, tool call, image part, token usage, validation). No live call has been made yet: add `OPENROUTER_API_KEY`, turn on model reading, send a messy Demo tools run and check that screenshots and Buy Goods texts land in review with sensible fields. If the chosen model handles tool calls badly, pick another in Settings.

### Day 2: reconciliation and dispute messages (built 2026-12-16)

Migrations `20261217120000_reconciliation_and_outbound.sql` and `20261217120100_statements_bucket.sql`.

- [x] `reconciliation_runs`, `payments.reconciliation_run_id`, `payment_reviews.decision` gains `reconciled`. The matching rule lives once, in `private.reconciliation_plan`; `preview_reconciliation` reads it and `reconcile_payments` applies it in one transaction, re-checking each payment's status under lock and writing a review row per change.
- [x] `/reconciliation` (admin): month, `.xlsx` or `.csv` upload (stored in the private `statements` bucket), preview, apply. `src/modules/reconciliation/statement.ts` reads every cell of every sheet and collects anything shaped like an M-Pesa code, so column layout does not matter.
- [x] Preview groups: verified and found → reconciled; unreviewed, tenant named, found → reconciled (shown separately); unreviewed, sender unknown, found → left alone until identified; disputed and found → reconciled, clearing the dispute; verified and not found → disputed; statement codes that match no payment → "on the statement, not claimed", shown but not stored.
- [x] Only M-Pesa payments (`m_pesa_paybill`, `m_pesa_confirmation`) paid during the month are considered. Rejected, failed and reconciled payments are never touched. A disputed payment is only touched when the statement lists its code, which clears the dispute: a corrected statement, or one imported again later in the month, settles it without anyone editing the payment by hand.
- [x] Demo tools: "Sample statement (.xlsx / .csv)" on the reconciliation page, built from the database with three approved codes left off and three unclaimed lines. The M-Pesa code sits inside the narrative text.
- [x] `messages_outbound` (staff read all; tenants read their own) and `payments.dispute_notified_at`. `workspace_settings.dispute_template` holds the default notice.
- [x] `/disputes` (staff): disputed payments, "Not told yet / Told / All", search, paging, select, edit the notice with placeholder buttons (`{tenant_name}`, `{code}`, `{amount}`, `{payment_date}`, `{period}`, `{unit}`), see it rendered for a selected tenant, send. Admins can save the edited notice as the default. Sidebar badge counts disputes not told yet.
- [x] `src/lib/whatsapp/send.ts`: Graph API text message with `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`; `simulated` without them. Messages go to the tenant's own number, never an alternate.
- [x] Payment details have a "Sent to tenant" tab; the tenant's home page shows "Messages from the office".
- [ ] Live WhatsApp: a dispute notice is usually outside the 24-hour window, so Meta requires an approved template. Mapping the notice to a template is a live-setup task and is not built.

### Day 3: accounting export (built 2026-12-16)

Migration `20261217150000_accounting_export.sql`.

- [x] `workspace_settings.accounting_webhook_url`, `accounting_exports` (destination, count, total, pending/delivered/failed, response), `payments.accounting_export_id`.
- [x] `/export` (admin): destination URL, verified and reconciled payments not yet exported (paged), send all ready (up to 500) or the ticked ones. One JSON batch signed with HMAC-SHA256 in `X-Signature-256` (`ACCOUNTING_WEBHOOK_SECRET`), `Idempotency-Key` per batch and `idempotency_key` per payment. Payments are marked exported only on a 2xx; the batch row keeps the receiver's answer either way.
- [x] Dev-only receiver `/api/dev/accounting-sink`: checks the signature and that the amounts add up, answers with what it booked. "Use demo receiver" fills its URL. It stores nothing; the batch history on `/export` shows its answers.
- [x] Overview: admins see how many verified payments have not been sent to accounting; the Disputed card links to `/disputes`.
- [x] Sidebar and command palette: Disputes (staff), Reconciliation and Export to accounting (admin).

### Still open from the schedule

- [ ] Run model reading against a real OpenRouter key (see Day 1).
- [ ] Walkthrough for the recording: messy run → model-read screenshot in review → verify → statement import → dispute notice → tenant sees it → export.
- [ ] Database tests (pgTAP) for `reconcile_payments` and the new RLS policies. Skipped for the demo by agreement; add before anything is deployed.

### Deferred

Not in the three days. Kept because each is a real next step, not because it is promised.

- **WhatsApp balance assistant.** Tools `get_my_balance()`, `get_my_recent_payments(limit ≤ 5)`, `get_payment_status(code)` as plain functions with the tenant bound from the verified sender phone before the model runs; no tool takes a tenant or phone argument. Alternate phones do not unlock the balance. Per-tenant rate limits. Needs the number verification below.
- **Tenant invite and number verification.** Staff send a sign-in link; the server creates the auth user with `app_metadata.role = 'tenant'`. A one-time code over WhatsApp verifies the number before balance replies are allowed. STOP opts out.
- **Interactive replies.** WhatsApp reply buttons for "December or January rent?" and balance opt-in.
- **"Payment received" reply** with a monthly cost estimate (`active tenants × payments per month × price`). Check Meta's current pricing first; replies inside the 24-hour customer service window may be free.
- **Automatic retry of stuck messages** on a schedule (`pg_cron` calling a route, or a Supabase scheduled function).

## Edge cases to handle

Found while building Phase 1. None are handled yet unless marked. Items picked up in the schedule say so.

- **The Cloud API has no message history.** We only ever see messages Meta delivers to the webhook; we cannot list past chats. Recovery is manual capture from the phone. Whether the same number can also stay open in the WhatsApp Business app needs Meta's "coexistence" onboarding; confirm it is available for the client's number before promising "scroll through the app".
- **Screenshots instead of text.** Many tenants send an image of the SMS. These are `failed` today. Day 1 sends them to a vision model; with a live Meta number the media must be downloaded with the WhatsApp token within Meta's retention window.
- **Other M-Pesa formats.** Only paybill ("sent to X for account Y") parses with the regex. Buy Goods ("paid to"), Send Money and bank-app confirmations are marked `failed` today; from Day 1 the model reads them and they go to review.
- **Someone else pays.** A relative's number is attached with "remember this number" (done). A number shared by two tenants (a couple in different units) cannot be resolved by phone; the reviewer must pick each time.
- **Tenant changes number.** Edit the tenant's phone, or the new number becomes a placeholder and staff attach it with "remember".
- **Paying early or late.** `rent_period` defaults to the month the message arrived. A payment on 30 December for January needs a reviewer amend (done) or the reply-button question in Phase 4.
- **Partial and over-payments.** Balance sums verified payments per period, so two partial payments work. Overpayment shows as a negative "left to pay" for that month and is not carried forward as credit.
- **Same code, different method.** Payments are unique per method and reference, so the same code could exist as M-Pesa and as a bank transfer. The webhook checks the code across all methods; manual entry does not.
- **Concurrent reviewers** get a conflict instead of overwriting each other (done). The dialog shows the error; it should then skip to the next item automatically.
- **Stuck rows.** If the server dies between storing and parsing, the row stays `pending`. The capture log flags rows pending over 5 minutes for Retry. A scheduled job could retry them automatically.
- **Meta retries for up to 7 days** if we fail, so a long outage replays old messages. Dedupe handles the replay; `received_at` uses the WhatsApp timestamp, so dates stay correct.
- **Timezone.** M-Pesa dates are Kenyan local time (EAT, UTC+3) and "today" in the period toggle uses the browser's time. A staff member abroad would see a different "today".
- **Review history names.** Employees cannot read other staff profiles (profiles RLS), so history shows "Unknown reviewer" for colleagues. Expose reviewer names through a view if that matters.
- **Deleted payments** leave their `inbound_messages` row pointing at nothing (`payment_id` set null). Retrying such a row recreates the payment, which is the intended way to undo a wrong delete.
- **Placeholder cleanup.** Placeholders are deleted when attached with "remember". Rejected payments from unknown numbers leave placeholders behind; list them on `/tenants` (already counted as "unidentified") with a bulk delete.

## Open questions

1. **Where does "balance" come from?** Computed here for now (see Decisions). If the accounting system owns arrears, deposits and penalties, the balance should come from it instead.
2. **Should disputes reach the accounting system?** A payment exported on the 5th and disputed at month end is already in the books. Options: export a reversal, or leave correcting it to the accountant with the dispute list.
3. **Who reviews model-read payments?** Today any staff member can accept them. An admin-only rule for model reads would be one check in `review_payment`.

## Reference: M-Pesa confirmation sample (synthetic)

Kept from the old plan; use for parser fixtures.

```text
TST1234567 Confirmed. Ksh500.00 sent to FAKE BANK for account 1234567890 on 8/12/26 at 10:03 AM New M-PESA balance is Ksh119.50. Transaction cost, Ksh5.00.Amount you can transact within the day is 499,445.00. See all your balances now https://example.invalid/redacted

0700 000000
```

Never fetch, render as a link, or trust the URL in the message. The date is `D/M/YY`.
