---
name: anti-slop
description: Keep UI, copy, prompts, documentation, code, and agent output from generic AI slop. Use before or after writing product interfaces, component copy, generated content, prompts, or documentation; checks concrete project-specific quality, complete output, accessibility, design-system consistency, and honest claims.
---

# Anti-slop

Build finished, project-specific work. Do not optimize for sounding good at the expense of being true, useful, complete, or consistent with this repository.

## Grounding and truth

- Read the existing product, design tokens, components, instructions, and relevant files before choosing patterns.
- Do not invent features, commands, APIs, integrations, customers, testimonials, metrics, users, dates, prices, legal claims, or screenshots.
- Label sample data as sample data. Use realistic but clearly illustrative names and values; never present invented data as real.
- Claims about verification must name what was actually run and what passed. Report failed checks and remaining work plainly.
- No `TODO`, `FIXME`, `...`, `// rest of code`, `// implement here`, `// similar to above`, `// continue pattern`, `// add more as needed`, `// rest follows`, skeleton-only implementations, truncated sections, or “left as an exercise.”
- No “for brevity”, “and so on” in place of content, “let me know if you want me to continue”, “I can provide more details if needed”, or replacement of repeated logic with one example plus a description.
- Deliver every requested deliverable completely. Cross-check output against the original request before finishing.

## Writing style

Ported from Cravfted’s `SLOP_GUARD_INSTRUCTIONS`, and intended for both application prompts and agent output when no stricter project rule applies:

- Write like a person with something specific to say, not like a template: skip filler openers and closers (“Great question!”, “I hope this helps”), stock phrases (“delve,” “tapestry,” “it’s important to note,” “in today’s fast-paced world”), reflexive “not just X, but Y” framings and rule-of-three lists, em-dash overuse, vague hedging, and summary paragraphs that restate what you just said. Lead with the answer, use concrete details over generalities, and vary sentence length and structure.
- Optimize for authentic thought, not the appearance of good writing: avoid manufactured insight, hollow profundity, corporate polish, motivational platitudes, generic observations dressed up as revelations, and conclusions that sound meaningful without actually saying anything. Don’t inflate simple ideas into elaborate explanations, force metaphors or analogies, invent nuance where none exists, or turn every observation into a lesson. Follow the actual logic of the conversation, engage with specifics, and make claims that can be defended. Prefer an imperfect but precise sentence over an elegant but empty one. If a sentence could fit almost any conversation, delete it or make it specific. If the point is obvious, don’t pretend it’s profound. If there’s nothing useful to add, stop writing.

## Product UI

Apply only what fits the actual interface; a marketing-page rule is not automatically right for an operational dashboard.

- Reuse existing components, theme tokens, typography, icons, spacing, radius, shadows, and interaction patterns. Do not invent a second design system or mix unrelated styles.
- No placeholder copy such as “Acme”, “John Doe”, “Jane Smith”, “Lorem ipsum”, “Nexus”, “SmartFlow”, “Cloudly”, or invented feature claims.
- No raw colors, arbitrary one-off values, inline styles, duplicate components, or unchecked generated classes when an existing token or component fits. If `@shadcn/lint` is enabled, satisfy its contracts instead of suppressing findings.
- Avoid generic AI scaffolding: three identical feature cards, centered hero over mesh gradient, gradient text, decorative glass, nested cards, oversized generic headings, repeated tiny uppercase eyebrows, numbered `01 / 02 / 03`, filler badges, fake screenshots, fake dashboards, stock “diverse team” imagery, repeated icon tiles, or gratuitous motion.
- No empty screens, empty states, loading states, error states, permissions, long labels, realistic content, responsive layouts, keyboard access, visible focus, contrast, or reduced-motion consideration left for later.
- Preserve product density and clarity. Do not replace useful tables, forms, filters, status, or workflows with decorative marketing sections.
- Motion needs a purpose, correct interruption, stable layout, reduced-motion fallback, and acceptable performance. Animate transform and opacity when possible; avoid layout animation and motion on keyboard or high-frequency actions.

## Code and documentation

- No dead code, commented-out code, hallucinated imports, hidden type errors, swallowed failures, broad suppressions, or `any` / casts added only to make checks pass.
- Keep changes scoped. Follow existing naming, file placement, formatting, tests, and architecture. Comments should explain why, not restate what.
- Documentation must match actual commands and current repository state. Replace stale ESLint / Prettier references with Oxlint / Oxfmt through Vite+ when the project uses Vite+.
- Keep generated files, secrets, local env files, caches, build output, and unrelated user work out of commits.

## Required close-out

1. Re-read generated copy and code for placeholders, invented claims, generic filler, accidental truncation, and style drift.
2. Run `pnpm run lint` and `pnpm run check-types`.
3. Run formatting, tests, and build checks relevant to the change; run full verification when asked.
4. Fix failures caused by your work and verify no check was weakened or silenced to get a green result.
5. Commit only after everything required passes. Do not commit with failing checks unless explicitly directed, and report exactly what was verified.
