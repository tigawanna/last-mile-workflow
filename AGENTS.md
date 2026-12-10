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
