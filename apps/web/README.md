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

### Review dashboard + database migrations

Local development uses `.env`; copy `.env.example` if `.env` does not exist and fill in the local Supabase values. `SUPABASE_SECRET_KEY` is server-only and must never use a `NEXT_PUBLIC_` prefix or be exposed to browser code.

```sh
pnpm supabase start
pnpm supabase db push
pnpm supabase test db
```

Apply checkpointed migration `supabase/migrations/20261208121335_init_review_app.sql`. It creates `profiles`, `payments`, and `audit_log`; `profiles.role` supports `admin` + `employee`; active members can work with payments, and active admins manage users + roles + payment deletion. RLS policies are enforced in Supabase. Audit events are inserted by database triggers. Do not reset an existing local database unless you intend to discard its data.

Bootstrap the first active admin in Supabase Auth + `profiles`, then sign in. Admins can create + manage additional admins + employees in **Settings** or **Users**.
