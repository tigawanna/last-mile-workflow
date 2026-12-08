create type public.app_role as enum ('admin', 'employee');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  role public.app_role not null default 'employee',
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_email_not_empty check (email is null or length(trim(email)) > 0),
  constraint profiles_full_name_not_empty check (full_name is null or length(trim(full_name)) > 0)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  tenant_name text not null,
  tenant_phone text,
  property_name text,
  unit text,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'KES' check (length(currency) = 3 and currency = upper(currency)),
  payment_method text not null check (
    payment_method in (
      'm_pesa_paybill',
      'direct_bank_transfer',
      'bank_in_person',
      'bank_receipt',
      'transfer_receipt',
      'm_pesa_confirmation',
      'other'
    )
  ),
  transaction_reference text,
  payment_date date not null default current_date,
  rent_period date,
  notes text,
  status text not null default 'received' check (
    status in ('received', 'needs_review', 'approved', 'rejected', 'reconciled', 'failed')
  ),
  original_media_path text,
  created_by uuid references auth.users (id) on delete set null,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payments_tenant_name_not_empty check (length(trim(tenant_name)) > 0),
  constraint payments_transaction_reference_not_empty check (
    transaction_reference is null or length(trim(transaction_reference)) > 0
  )
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_id uuid,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  actor_id uuid references auth.users (id) on delete set null,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

create schema if not exists private;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and is_active
  );
$$;

create or replace function private.has_app_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_active
  );
$$;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function private.audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  audit_record_id uuid;
begin
  if tg_op = 'DELETE' then
    audit_record_id = old.id;
  else
    audit_record_id = new.id;
  end if;

  insert into public.audit_log (
    table_name,
    record_id,
    action,
    actor_id,
    old_data,
    new_data
  )
  values (
    tg_table_name,
    audit_record_id,
    tg_op,
    (select auth.uid()),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

revoke all on function private.is_admin() from public;
revoke all on function private.has_app_access() from public;
revoke all on function private.set_updated_at() from public;
revoke all on function private.audit_trigger() from public;

grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.has_app_access() to authenticated;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

create trigger payments_set_updated_at
before update on public.payments
for each row execute function private.set_updated_at();

create trigger profiles_audit
after insert or update or delete on public.profiles
for each row execute function private.audit_trigger();

create trigger payments_audit
after insert or update or delete on public.payments
for each row execute function private.audit_trigger();

alter table public.profiles enable row level security;
alter table public.payments enable row level security;
alter table public.audit_log enable row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.payments from anon, authenticated;
revoke all on table public.audit_log from anon, authenticated;
revoke all on sequence public.audit_log_id_seq from anon, authenticated;

grant usage on type public.app_role to authenticated;

grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.payments to authenticated;
grant select on table public.audit_log to authenticated;

grant select, insert, update, delete on table public.profiles to service_role;
grant select, insert, update, delete on table public.payments to service_role;
grant select, insert, update, delete on table public.audit_log to service_role;
grant usage, select on sequence public.audit_log_id_seq to service_role;

create policy profiles_select_own_or_admin
on public.profiles for select
to authenticated
using (
  id = (select auth.uid())
  or (select private.is_admin())
);

create policy profiles_insert_admin
on public.profiles for insert
to authenticated
with check ((select private.is_admin()));

create policy profiles_update_admin
on public.profiles for update
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

create policy profiles_delete_admin
on public.profiles for delete
to authenticated
using ((select private.is_admin()));

create policy payments_select_active_member
on public.payments for select
to authenticated
using ((select private.has_app_access()));

create policy payments_insert_active_member
on public.payments for insert
to authenticated
with check (
  (select private.has_app_access())
  and created_by = (select auth.uid())
);

create policy payments_update_active_member
on public.payments for update
to authenticated
using ((select private.has_app_access()))
with check ((select private.has_app_access()));

create policy payments_delete_admin
on public.payments for delete
to authenticated
using ((select private.is_admin()));

create policy audit_log_select_admin
on public.audit_log for select
to authenticated
using ((select private.is_admin()));

create unique index payments_transaction_reference_unique
on public.payments (payment_method, transaction_reference)
where transaction_reference is not null;

create index payments_created_at_idx
on public.payments (created_at desc);

create index payments_status_idx
on public.payments (status);

create index payments_payment_date_idx
on public.payments (payment_date desc);

create index payments_rent_period_idx
on public.payments (rent_period);

create index payments_created_by_idx
on public.payments (created_by);

create index payments_reviewed_by_idx
on public.payments (reviewed_by);

create index payments_property_name_idx
on public.payments (property_name);

create index profiles_role_idx
on public.profiles (role);

create index profiles_is_active_idx
on public.profiles (is_active);

create index profiles_created_by_idx
on public.profiles (created_by);

create index audit_log_actor_id_idx
on public.audit_log (actor_id);

create index audit_log_table_record_idx
on public.audit_log (table_name, record_id);

create index audit_log_created_at_idx
on public.audit_log (created_at desc);
