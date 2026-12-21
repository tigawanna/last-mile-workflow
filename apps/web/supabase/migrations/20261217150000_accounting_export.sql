-- Accounting export: verified payments are POSTed to a webhook the accounting system
-- registers with us. Each batch is recorded with the response we got back.

alter table public.workspace_settings
  add column accounting_webhook_url text check (
    accounting_webhook_url is null or accounting_webhook_url ~ '^https?://'
  );

create table public.accounting_exports (
  id uuid primary key default gen_random_uuid(),
  destination_url text not null,
  payment_count integer not null check (payment_count > 0),
  total_amount numeric(14, 2) not null,
  -- pending: row written, request not answered yet. delivered: 2xx. failed: anything else.
  status text not null default 'pending' check (status in ('pending', 'delivered', 'failed')),
  response_status integer,
  response_body text,
  sent_by uuid references auth.users (id) on delete set null,
  sent_at timestamptz not null default now(),
  finished_at timestamptz
);

create index accounting_exports_sent_at_idx on public.accounting_exports (sent_at desc);
create index accounting_exports_sent_by_idx on public.accounting_exports (sent_by);

alter table public.accounting_exports enable row level security;
revoke all on table public.accounting_exports from anon, authenticated;
grant select on table public.accounting_exports to authenticated;
grant select, insert, update, delete on table public.accounting_exports to service_role;

create policy accounting_exports_select_staff
on public.accounting_exports for select
to authenticated
using ((select private.has_app_access()));

alter table public.payments
  add column accounting_export_id uuid references public.accounting_exports (id) on delete set null;

create index payments_accounting_export_id_idx on public.payments (accounting_export_id);
-- "Ready to export" is verified and not yet exported.
create index payments_ready_to_export_idx on public.payments (payment_date)
  where accounting_export_id is null and status in ('approved', 'reconciled');

alter publication supabase_realtime add table public.accounting_exports;
