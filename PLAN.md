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

## Next

### Phase 1: Tenant directory

Today a "tenant" is just the `tenant_name` / `tenant_phone` text on each payment. "How many tenants have paid this month" needs a list of who is expected to pay.

- [ ] `tenants` table: `id`, `full_name`, `phone_e164` (unique), `property_name`, `unit`, `monthly_rent`, `active`, `created_at`. RLS: staff read/write, admin delete.
- [ ] `payments.tenant_id` (nullable FK). Backfill by normalised phone match; leave unmatched payments null and show them as "Unmatched" for a reviewer to link.
- [ ] `/tenants` page:
  - Card: **Paid this month: X of Y active tenants**, where X is the count of distinct `tenant_id` with a verified payment whose `rent_period` is this month. Second card: total expected vs verified amount.
  - Toggle: All / Paid / Not yet paid.
  - Table: name, phone, property · unit, last payment, status this month. Row click goes to `/payments?tenant=<phone>` (already works).
- [ ] Add/edit tenant in a sheet. CSV import (preview, validation errors per row, dedupe on phone) after the manual flow works.
- [ ] Ingest matches the WhatsApp sender's phone to `tenants.phone_e164` and sets `tenant_id`. No match → payment still captured, flagged unmatched.

### Phase 2: Month-end reconciliation → disputed

- [ ] Admin uploads the bank statement (CSV/XLSX) for a month on a `/reconciliation` page. Store the file in Storage and a `reconciliation_runs` row: `id`, `period`, `file_path`, `run_by`, `run_at`, `matched_count`, `disputed_count`.
- [ ] For each verified payment in that rent period, search **every cell** of the statement for its `transaction_reference` (kept from the old plan: banks put the M-Pesa code in different columns).
  - Found → `reconciled`.
  - Not found → `disputed`, with the run id recorded on the payment so the Overview card can say "from the statement imported on 3 Jan".
- [ ] Reconciliation never touches unverified or rejected payments, and never moves a payment back from `disputed` by itself. Resolving a dispute is a reviewer action.
- [ ] Preview screen before applying: "41 matched, 3 will be marked disputed", with the list.
- [ ] Optional dispute message to the tenant (Phase 3 switch). Wording kept from the old plan:

  > We received a payment message from you with code `<CODE>`, but we could not find that code on this month's bank statement. Kindly contact us, come to the office to confirm this, or check your records and send a corrected message.

### Phase 3: Outbound tenant messages (paid, opt-in)

Settings gets a **Messaging** section, admin-only:

- [ ] **Payment received reply.** Switch, price per message (configured by the operator, stored on the workspace), and an estimate line: `active tenants × payments per tenant per month × price`, e.g. "≈ KES 1,200/month for 400 tenants paying once". Uses the real active-tenant count from Phase 1.
- [ ] **Dispute notice.** Same pattern; sent only when a reviewer confirms the dispute, not automatically on import.
- [ ] Storage: `workspace_settings` row (feature flags, price per message, model choice). Secrets (WhatsApp token, OpenRouter key) go in Supabase Vault or server env, never in a table the browser can read.
- [ ] Every send is logged in a `messages_outbound` table (tenant, template, payment, provider message id, cost, status) so the operator can see what they are being billed for.
- [ ] Verify Meta's current WhatsApp pricing before building the estimate. As of mid-2025 Meta charged per template message, and replies sent within 24 hours of the tenant's own message (the customer service window) may be free. A thank-you sent right after the tenant forwards their M-Pesa message falls in that window. If that still holds, the cost we pass on is mostly our own margin, and the estimate copy should say so.

### Phase 4: WhatsApp balance assistant (paid, opt-in)

- [ ] Settings: **Assistant** switch. Turning it on reveals (progressive disclosure):
  - OpenRouter API key field (write-only; show last 4 chars after saving).
  - A note to set a spending limit on the key in OpenRouter (e.g. $5) so a runaway loop stops itself.
  - Model picker filled from OpenRouter's model list (`GET /api/v1/models`) filtered to models that support tool calling, sorted by price. Do not hard-code a model ID; the "DeepSeek Flash" name from the brief needs checking against the live list when this is built.
- [ ] Tools are plain functions in the webhook handler, not a separate MCP server. Only our own agent calls them, so MCP would add a network hop and an auth surface without a benefit. Revisit if a second consumer appears.
  - `get_my_balance()`, `get_my_recent_payments(limit ≤ 5)`, `get_payment_status(code)`.
  - **No tool takes a tenant or phone argument.** The handler resolves the tenant from the signature-verified sender phone, checks `whatsapp_balance_opt_in` and `phone_verified_at`, and binds `tenant_id` into the tool closures before the model runs. `get_payment_status(code)` only searches that tenant's payments.
  - Limits per tenant: messages per hour, tool calls per turn, max output tokens. Over the limit → fixed "try again later" reply, no model call.
- [ ] Balance needs a number the app does not have yet (see open questions). Until then the assistant can answer "last payment" and "payment status" but not "balance".
- [ ] Interactive messages: WhatsApp's native reply buttons and list messages cover the useful cases without extra libraries:
  - "Is this for December or January rent?" when `rent_period` is ambiguous.
  - "Reply YES to get balance updates on this number" for opt-in.
  - Quick replies: "My balance", "Last payment".
  - Vercel's Chat SDK is worth it only if we add a second channel (Slack/Teams for staff alerts); check that it has a WhatsApp adapter before choosing it.

### Phase 5: Tenant self-service

- [ ] `app_role` gains `tenant`. Tenant signs in, sees only their payments (RLS on `tenant_id`), and their opt-in settings.
- [ ] Verify the WhatsApp number with a one-time code sent over WhatsApp; only then can they enable "send my balance to this number". Prevents someone with a borrowed phone reading another tenant's balance.
- [ ] Opt-out at any time by toggling it off or replying STOP.

## Open questions for the product owner

1. **Where does "balance" come from?** Option A: `tenants.monthly_rent` minus verified payments for the period, computed here. Option B: the external accounting system owns it and we fetch it. A is quick; B is correct if arrears, deposits and penalties exist.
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
