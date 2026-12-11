# Plan

Last Mile Workflow captures rent payments that tenants forward as M-Pesa confirmation messages over WhatsApp, puts them in front of staff for verification, and flags the ones that do not match the bank statement at month end.

This replaces the earlier keyword-list plan. Things that survived from it are noted inline; everything else was dropped.

## Ground rules

- A human verifies every payment. Regex or a model can pre-fill fields and suggest a status; neither approves.
- Dashboard numbers come from plain filtered queries (`select … where status in (…) and created_at >= …`), not bespoke RPCs. Add an RPC only when a query genuinely cannot be expressed through PostgREST.
- Anything that costs the client money per use (outbound messages, model calls) is off by default, opt-in in Settings, and shows a cost estimate next to the switch.
- A tenant's data is only ever looked up by an identity the server resolved (verified WhatsApp sender, signed-in session), never by an identifier the model or the message text supplied.
- UI uses stock shadcn components from `apps/web/components/ui`. Do not fork primitives for one-off styling.

## Status vocabulary

| View (UI tab, `?view=`) | `payments.status` values   | Meaning                                                  |
| ----------------------- | -------------------------- | -------------------------------------------------------- |
| Unverified              | `received`, `needs_review` | No reviewer has acted yet                                |
| Verified                | `approved`, `reconciled`   | A reviewer approved it; `reconciled` = also on bank stmt |
| Disputed                | `disputed`                 | Month-end reconciliation could not find the M-Pesa code  |
| Rejected                | `rejected`, `failed`       | Reviewer rejected it, or processing failed               |

Source of truth: `apps/web/lib/payment-views.ts`.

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

**Capture** (`app/api/whatsapp/webhook/route.ts`, `lib/capture/`)

- [x] `GET` answers Meta's verification handshake with `WHATSAPP_VERIFY_TOKEN`.
- [x] `POST` checks `X-Hub-Signature-256` (HMAC-SHA256 of the raw body with `WHATSAPP_APP_SECRET`, timing-safe), then stores every message in `inbound_messages` before replying. Storage failure returns 500 so Meta redelivers. Redeliveries dedupe on the WhatsApp message id. Delivery receipts (`statuses`) are counted and dropped. An optional `WHATSAPP_PHONE_NUMBER_ID` ignores traffic for other numbers on the same app.
- [x] Parsing runs in `after()`, so Meta gets its 200 quickly. The paybill regex (`lib/capture/mpesa.ts`) extracts code, amount, account, date and time.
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
  - **Sample data**: add 10 tenants, add 3 months of reconciled past rent, clear everything simulated (markers in `lib/dev/demo-data.ts`). Seed data is untouched.
- [x] **Realtime** (`hooks/use-realtime-sync.ts`, migration `20261211120000_realtime.sql`): payments, messages, tenants and reviews stream to every open screen. Changes are batched into one refetch, staff get a toast for new payments, and the header shows Live / Offline. Tenants receive only their own rows (RLS).
- [x] **Detail dialogs**: clicking a payment row opens details, "read from the message vs saved now" with amended fields marked, the WhatsApp message, what the parser reads, the raw Meta message object, review history, and actions (verify, dispute, reject, edit, delete). Clicking a capture-log row opens the message with Retry and Open payment.
- [x] Seed: `admin@email.com` (admin), `test@email.com` (employee), `tenant@email.com` (tenant, linked to Sample Amina Njoroge). The password is the email. It also seeds 13 tenants, 10 WhatsApp messages (two failed, one chatter) and one unknown sender ("Sample G. Kiptoo") to try Identify.
- [x] Self-signups are now inactive until an admin enables them. Previously a self-signup was an active employee who could read every payment.

## Decisions made without the product owner

Change these if they are wrong; each is cheap to reverse now.

- **Webhook runs in the Next.js app**, not a separate worker. One deploy, and `after()` covers the post-response processing.
- **Reject key is N / Delete.** The brief said "plus and nani keys", which could not be pinned to specific keys.
- **Impersonation is dev-only and unaudited.** Fine for recorded demos. If this is ever deployed, either remove it or add an audit row per switch and an admin-only server check on the way back.
- **Balance is computed here** (option A below): `monthly_rent × rent periods since rent_start_date − verified payments`. It ignores deposits, arrears from before the start date and penalties.
- **No model fallback yet.** Messages the regex cannot read are marked `failed` for a person. Add the model step (Phase 4 key and settings) before the OCR step.

## Next

### Phase 2: Month-end reconciliation → disputed

- [ ] Admin uploads the bank statement (CSV/XLSX) for a month on a `/reconciliation` page. Store the file in Storage and a `reconciliation_runs` row: `id`, `period`, `file_path`, `run_by`, `run_at`, `matched_count`, `disputed_count`.
- [ ] For each verified payment in that rent period, search **every cell** of the statement for its `transaction_reference` (kept from the old plan: banks put the M-Pesa code in different columns).
  - Found → `reconciled`.
  - Not found → `disputed`, with the run id recorded on the payment so the Overview card can say "from the statement imported on 3 Jan".
- [ ] Status changes go through `review_payment` (or a sibling RPC that writes `payment_reviews` the same way), so disputes have an audit row.
- [ ] Reconciliation never touches unverified or rejected payments, and never moves a payment back from `disputed` by itself. Resolving a dispute is a reviewer action.
- [ ] Preview screen before applying: "41 matched, 3 will be marked disputed", with the list.
- [ ] Optional dispute message to the tenant (Phase 3 switch). Wording kept from the old plan:

  > We received a payment message from you with code `<CODE>`, but we could not find that code on this month's bank statement. Kindly contact us, come to the office to confirm this, or check your records and send a corrected message.

### Phase 3: Outbound tenant messages (paid, opt-in)

Settings gets a **Messaging** section, admin-only:

- [ ] **Payment received reply.** Switch, price per message, and an estimate line: `active tenants × payments per tenant per month × price`, e.g. "≈ KES 1,200/month for 400 tenants paying once". Uses the real active-tenant count from `tenants`.
- [ ] **Dispute notice.** Same pattern; sent only when a reviewer confirms the dispute, not automatically on import.
- [ ] Storage: `workspace_settings` row (feature flags, price per message, model choice). Secrets (WhatsApp token, OpenRouter key) go in Supabase Vault or server env, never in a table the browser can read.
- [ ] Every send is logged in a `messages_outbound` table (tenant, template, payment, provider message id, cost, status) so the operator can see what they are being billed for.
- [ ] Verify Meta's current WhatsApp pricing before building the estimate. As of mid-2025 Meta charged per template message, and replies sent within 24 hours of the tenant's own message (the customer service window) may be free. A thank-you sent right after the tenant forwards their M-Pesa message falls in that window. If that still holds, the cost we pass on is mostly our own margin, and the estimate copy should say so.

### Phase 4: WhatsApp balance assistant and model fallback (paid, opt-in)

- [ ] Settings: **Assistant** switch. Turning it on reveals (progressive disclosure):
  - OpenRouter API key field (write-only; show last 4 chars after saving).
  - A note to set a spending limit on the key in OpenRouter (e.g. $5) so a runaway loop stops itself.
  - Model picker filled from OpenRouter's model list (`GET /api/v1/models`) filtered to models that support tool calling, sorted by price. Do not hard-code a model ID; the "DeepSeek Flash" name from the brief needs checking against the live list when this is built.
- [ ] Model fallback for capture: when the regex fails on M-Pesa-looking text, ask the model for the same fields, store them in `extracted` with `extraction_method = 'model'`, and always create the payment as `needs_review`.
- [ ] Tools are plain functions in the webhook handler, not a separate MCP server. Only our own agent calls them, so MCP would add a network hop and an auth surface without a benefit. Revisit if a second consumer appears.
  - `get_my_balance()` (uses `lib/tenant-balance.ts`), `get_my_recent_payments(limit ≤ 5)`, `get_payment_status(code)`.
  - **No tool takes a tenant or phone argument.** The handler resolves the tenant from the signature-verified sender phone, checks `whatsapp_balance_opt_in` and `phone_verified_at`, and binds `tenant_id` into the tool closures before the model runs. `get_payment_status(code)` only searches that tenant's payments.
  - Alternate phones (a relative who pays) must not unlock the balance. Only `phone_e164` after verification does.
  - Limits per tenant: messages per hour, tool calls per turn, max output tokens. Over the limit → fixed "try again later" reply, no model call.
- [ ] Interactive messages: WhatsApp's native reply buttons and list messages cover the useful cases without extra libraries:
  - "Is this for December or January rent?" when `rent_period` is ambiguous.
  - "Reply YES to get balance updates on this number" for opt-in.
  - Quick replies: "My balance", "Last payment".
  - Vercel's Chat SDK is worth it only if we add a second channel (Slack/Teams for staff alerts); check that it has a WhatsApp adapter before choosing it.

### Phase 5: Tenant self-service (rest)

- [ ] Invite flow: staff send a tenant a sign-in link; the server creates the auth user with `app_metadata.role = 'tenant'` and sets `tenants.auth_user_id`. Today only the seed links one.
- [ ] Verify the WhatsApp number with a one-time code sent over WhatsApp; only then can they enable "send my balance to this number". Prevents someone with a borrowed phone reading another tenant's balance.
- [ ] Opt-out at any time by toggling it off or replying STOP.

## Edge cases to handle

Found while building Phase 1. None are handled yet unless marked.

- **The Cloud API has no message history.** We only ever see messages Meta delivers to the webhook; we cannot list past chats. Recovery is manual capture from the phone. Whether the same number can also stay open in the WhatsApp Business app needs Meta's "coexistence" onboarding; confirm it is available for the client's number before promising "scroll through the app".
- **Screenshots instead of text.** Many tenants send an image of the SMS. These are `failed` today. They need OCR or a vision model, and the media must be downloaded with the WhatsApp token within Meta's retention window.
- **Other M-Pesa formats.** Only paybill ("sent to X for account Y") parses. Buy Goods ("paid to"), Send Money and bank-app confirmations are marked `failed`. Add a parser per format with fixtures from real (redacted) messages.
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

## Open questions for the product owner

1. **Where does "balance" come from?** (Option A is built for now; see Decisions.) Option A: `tenants.monthly_rent` minus verified payments for the period, computed here. Option B: the external accounting system owns it and we fetch it. A is quick; B is correct if arrears, deposits and penalties exist.
2. **Bank statement format.** A sample export (with fake values) from the bank you reconcile against, so the importer can be tested against real column layouts.
3. **Who sets the price per message**, you (as the platform) or the client? That decides whether it is an admin field or a platform constant.
4. **One landlord/agency per deployment, or many on one deployment?** Many means every table above needs a `workspace_id` and RLS keyed on it from the start.

## Reference: M-Pesa confirmation sample (synthetic)

Kept from the old plan; use for parser fixtures.

```text
TST1234567 Confirmed. Ksh500.00 sent to FAKE BANK for account 1234567890 on 8/12/26 at 10:03 AM New M-PESA balance is Ksh119.50. Transaction cost, Ksh5.00.Amount you can transact within the day is 499,445.00. See all your balances now https://example.invalid/redacted

0700 000000
```

Never fetch, render as a link, or trust the URL in the message. The date is `D/M/YY`.

## Docs drift to fix

- `docs/architecture-decisions.md` ADR-0002 still targets Cloudflare Workers AI; the direction is now OpenRouter. Update or mark superseded when Phase 4 starts.
- README progress checklist still lists Cloudflare items.
