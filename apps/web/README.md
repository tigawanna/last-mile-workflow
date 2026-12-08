This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load Inter, a custom Google Font.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## SUPABASE

### Local Supabase

Local dev setup in `apps/web`

```sh
pnpm add supabase --save-dev --allow-build=supabase

#  the experimental new local setup without docer
SUPABASE_EXPERIMENTAL_STACK=1 pnpm dlx supabase init --force

pnpm supabase start
```

#### What `pnpm supabase start` prints / what to click

Open the **Studio URL** (`STUDIO_URL`, sometimes shown as **Supabase Dashboard**) in a browser. That is the local Supabase dashboard for tables, rows, SQL, Auth users, RLS policies, Storage, logs, and project settings. It is usually `http://127.0.0.1:<port>`; use the port printed for your run.

Other useful local URLs printed by `pnpm supabase start`, or shown by `pnpm supabase status --env --output-format text`:

- `API_URL` - local Supabase API base URL; used for `NEXT_PUBLIC_SUPABASE_URL`, not a dashboard page.
- `STUDIO_URL` - local Supabase Studio / dashboard URL.
- `MAILPIT_URL` - local **Mailpit** email emulator; open it to check test emails such as confirmation, password-reset, + magic-link mail.
- `FUNCTIONS_URL` - Edge Functions URL base, if functions are enabled.
- `MCP_URL` - local Supabase MCP endpoint, if needed.
- `DB_URL` - local Postgres connection URL; keep its generated password private.

`.env` values can be filled from local status output:

```sh
NEXT_PUBLIC_SUPABASE_URL=<API_URL>
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY>
SUPABASE_SECRET_KEY=<SECRET_KEY>
```

Do not commit real values. `SUPABASE_SECRET_KEY` is server-only; `NEXT_PUBLIC_*` values are safe for browser clients only when they are publishable local values.

### Review dashboard + database migrations

Local development uses `.env`; copy `.env.example` if `.env` does not exist and fill in the local Supabase values. `SUPABASE_SECRET_KEY` is server-only and must never use a `NEXT_PUBLIC_` prefix or be exposed to browser code.

```sh
pnpm supabase start
pnpm supabase db push
pnpm supabase test db
```

```sh
Supabase Studio / Dashboard: http://127.0.0.1:21349
Direct project page: http://127.0.0.1:21349/project/default
STUDIO_URL=http://127.0.0.1:21349

```

Apply checkpointed migrations in `supabase/migrations` with `pnpm supabase db push`. The initial migration creates `profiles`, `payments`, and `audit_log`; `profiles.role` supports `admin` + `employee`; active members can work with payments, and active admins manage users + roles + payment deletion. RLS policies are enforced in Supabase. Audit events are inserted by database triggers. The dashboard migration adds `get_payment_dashboard`, returning JSON counts + recent payments in one payment-table read. Do not reset an existing local database unless you intend to discard its data.

Bootstrap the first active admin in Supabase Auth + `profiles`, then sign in. Admins can create + manage additional admins + employees in **Settings** or **Users**.
