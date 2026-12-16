<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

## Verification

- After working on a change, run `pnpm run lint` and `pnpm run check-types`.
- Before finishing, run `pnpm run check-types`, then `vp check`. `vp check` checks lint and formatting; formatting issues can be auto-fixed with `vp check --fix`.
- Fix all lint, typecheck, formatting, test, and build failures relevant to the change. Run the full verification suite and make sure everything passes before committing.

## Anti-slop

- Load `.agents/skills/anti-slop` before writing or revising UI, copy, prompts, documentation, or generated content.
- Prefer concrete, complete, project-specific work over templated filler, invented claims, placeholders, generic AI patterns, or hollow prose.

## Do not

Each rule below comes from a mistake that was made in this repo and later fixed.

- **Do not edit `apps/web/components/ui/*`.** These are stock shadcn (base-nova) primitives. Edited copies of `sidebar`, `card` and `table` caused layout glitches and were restored. Change appearance at the call site with `className` (e.g. `<Command className="h-auto">`), or compose a new component outside `ui/`. Add primitives with the shadcn CLI.
- **Do not add a Postgres RPC for a read that a filtered query can do.** Dashboard counts are `select(..., { count: "exact", head: true })` with `.in("status", ...)` and `.gte("created_at", ...)`. RPCs are for writes that must be atomic or checked server-side (`review_payment`, `attach_payment_tenant`).
- **Do not change a payment's `status` with a direct `update`.** Go through `public.review_payment`. It checks the expected status (concurrent reviewers get a 40001 conflict), writes the `payment_reviews` audit row, and records human amendments as a field diff. `payments.extracted` holds what the parser read and is never overwritten.
- **Do not scope theme CSS variables to a wrapper class** like `.app-shell`. Dialogs, sheets and menus render in portals outside the wrapper and lose the theme. Variables live on `:root` and `.dark` in `app/globals.css`.
- **Do not mount `AppShell` inside a page.** It mounts once in `app/(app)/layout.tsx`. Mounting it per page re-ran the session check and flashed a loading screen on every navigation.
- **Do not render a storage path as `<img>` without checking the extension.** Payment proofs can be PDFs. Use `components/payment-media.tsx`.
- **Do not make self-signups active.** The `createAccount` server action (`src/data-access-layer/auth/create-account-action.ts`) creates inactive profiles. An admin turns them on in Staff. Active self-signups could read every payment.
- **Do not answer a Meta webhook with 200 before the message is stored.** Store first (dedupe on the WhatsApp message id), return 500 if storage fails so Meta redelivers, and parse in `after()`. Failures are rows with `processing_status = 'failed'`, not log lines.
- **Do not save a sender's number as an alternate phone if it belongs to another named tenant.** That makes their next message match two people. `attach_payment_tenant` enforces this. Keep the UI consistent with it.
- **Do not let tenant-role users reach staff data.** `private.has_app_access()` means staff (admin or employee). Tenants read only their own rows through `private.current_tenant_id()`. Any new table needs both policies.
- **Do not add polling or manual refetch for freshness.** Screens update through Supabase Realtime (`hooks/use-realtime-sync.ts`). A new table that screens show must be added to the `supabase_realtime` publication in a migration and to `affectedKeys` in that hook.
- **Do not expose demo tools outside development.** Anything under `components/dev`, `lib/dev` or `/api/dev` must check `devToolsEnabled` / `requireDevTools()` and require an admin. Simulated rows must carry the markers in `lib/dev/demo-data.ts` so "Clear simulated data" can find them.
- **Do not restyle a stock primitive by editing it.** Override from the call site, including variant selectors (e.g. `<Alert className="*:[svg]:text-destructive">`).
- **Do not load a whole table into the browser to filter or count it.** Payments and the capture log grow without limit. List queries use `.range()` with `count: "exact"` and `placeholderData: keepPreviousData`, filter on the server, and page by 50 through `?page=` (`lib/pagination.ts`, `components/table-pagination.tsx`). Tab counts are separate `head: true` count queries. Reset `page` in the same handler that changes a filter, never in an effect. Lists use `components/list-toolbar.tsx` (search box plus a "Show" filter menu with counts), not a row of tabs, and `hooks/use-list-search.ts` for `?q=`: the box updates on every keystroke, the URL and the query wait for typing to pause. Search runs in the database with `ilikeAny()` from `lib/search-filter.ts`, never by filtering loaded rows.
- **Do not write plans as keyword lists.** `PLAN.md` states decisions, what is done, what is next, and open questions, in sentences someone can act on.
