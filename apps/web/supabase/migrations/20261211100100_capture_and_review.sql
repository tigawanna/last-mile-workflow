-- Capture pipeline (WhatsApp webhook → inbound_messages → payments), tenant directory,
-- and an append-only review log that records what a human changed.

-- ---------------------------------------------------------------------------
-- Access helpers
-- ---------------------------------------------------------------------------

-- Staff = active admin or employee. Tenants have profiles too, so "has a profile"
-- is no longer enough to see the whole workspace.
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
      and role in ('admin', 'employee')
  );
$$;

-- ---------------------------------------------------------------------------
-- Tenants
-- ---------------------------------------------------------------------------

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  -- Null for rows auto-created from an unknown WhatsApp number until a reviewer names them.
  full_name text,
  phone_e164 text not null unique,
  -- Other numbers that pay for this tenant (spouse, employer, relative).
  alternate_phones text[] not null default '{}',
  whatsapp_name text,
  property_name text,
  unit text,
  monthly_rent numeric(12, 2) check (monthly_rent is null or monthly_rent >= 0),
  rent_start_date date,
  active boolean not null default true,
  source text not null default 'manual' check (source in ('manual', 'whatsapp_auto', 'import')),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenants_phone_e164_format check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  constraint tenants_full_name_not_empty check (full_name is null or length(trim(full_name)) > 0)
);

create index tenants_alternate_phones_idx on public.tenants using gin (alternate_phones);
create index tenants_created_by_idx on public.tenants (created_by);

create trigger tenants_set_updated_at
before update on public.tenants
for each row execute function private.set_updated_at();

create trigger tenants_audit
after insert or update or delete on public.tenants
for each row execute function private.audit_trigger();

create or replace function private.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id
  from public.tenants t
  join public.profiles p on p.id = t.auth_user_id
  where t.auth_user_id = (select auth.uid())
    and p.is_active
    and p.role = 'tenant'
  limit 1;
$$;

revoke all on function private.current_tenant_id() from public;
grant execute on function private.current_tenant_id() to authenticated;

alter table public.tenants enable row level security;
revoke all on table public.tenants from anon, authenticated;
grant select, insert, update, delete on table public.tenants to authenticated;
grant select, insert, update, delete on table public.tenants to service_role;

create policy tenants_select_staff_or_self
on public.tenants for select
to authenticated
using ((select private.has_app_access()) or auth_user_id = (select auth.uid()));

create policy tenants_insert_staff
on public.tenants for insert
to authenticated
with check ((select private.has_app_access()));

create policy tenants_update_staff
on public.tenants for update
to authenticated
using ((select private.has_app_access()))
with check ((select private.has_app_access()));

create policy tenants_delete_admin
on public.tenants for delete
to authenticated
using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Inbound messages: every webhook message is stored before any processing.
-- ---------------------------------------------------------------------------

create table public.inbound_messages (
  id uuid primary key default gen_random_uuid(),
  channel text not null default 'whatsapp' check (channel in ('whatsapp', 'manual')),
  -- WhatsApp message id (wamid). Unique so Meta's retried deliveries are ignored.
  provider_message_id text unique,
  business_phone_number_id text,
  from_phone text not null,
  from_name text,
  message_type text not null,
  body text,
  media_id text,
  is_forwarded boolean not null default false,
  received_at timestamptz not null,
  raw jsonb not null default '{}'::jsonb,
  processing_status text not null default 'pending' check (
    processing_status in ('pending', 'processed', 'duplicate', 'ignored', 'failed')
  ),
  processing_error text,
  attempts integer not null default 0,
  last_attempt_at timestamptz,
  tenant_id uuid references public.tenants (id) on delete set null,
  payment_id uuid references public.payments (id) on delete set null,
  captured_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index inbound_messages_received_at_idx on public.inbound_messages (received_at desc);
create index inbound_messages_status_idx on public.inbound_messages (processing_status);
create index inbound_messages_tenant_id_idx on public.inbound_messages (tenant_id);
create index inbound_messages_payment_id_idx on public.inbound_messages (payment_id);
create index inbound_messages_captured_by_idx on public.inbound_messages (captured_by);

alter table public.inbound_messages enable row level security;
revoke all on table public.inbound_messages from anon, authenticated;
-- Staff read; writes go through the server (service role) so the pipeline stays the only writer.
grant select on table public.inbound_messages to authenticated;
grant select, insert, update, delete on table public.inbound_messages to service_role;

create policy inbound_messages_select_staff
on public.inbound_messages for select
to authenticated
using ((select private.has_app_access()));

-- ---------------------------------------------------------------------------
-- Payments: link to tenant + source message, keep the machine-extracted values.
-- ---------------------------------------------------------------------------

alter table public.payments
  add column tenant_id uuid references public.tenants (id) on delete set null,
  add column inbound_message_id uuid references public.inbound_messages (id) on delete set null,
  -- Values exactly as the parser produced them. Never updated after capture, so a
  -- reviewer's amendment can always be compared with what was captured.
  add column extracted jsonb,
  add column extraction_method text check (extraction_method in ('regex', 'model', 'manual'));

create index payments_tenant_id_idx on public.payments (tenant_id);
create index payments_inbound_message_id_idx on public.payments (inbound_message_id);

create policy payments_select_own_tenant
on public.payments for select
to authenticated
using (tenant_id is not null and tenant_id = (select private.current_tenant_id()));

-- ---------------------------------------------------------------------------
-- Review log
-- ---------------------------------------------------------------------------

create table public.payment_reviews (
  id bigint generated always as identity primary key,
  payment_id uuid not null references public.payments (id) on delete cascade,
  reviewer_id uuid references auth.users (id) on delete set null,
  decision text not null check (decision in ('accepted', 'amended', 'rejected', 'disputed')),
  from_status text not null,
  to_status text not null,
  -- For 'amended': {"amount": {"from": 500, "to": 5000}, ...}
  changes jsonb not null default '{}'::jsonb,
  note text,
  created_at timestamptz not null default now()
);

create index payment_reviews_payment_id_idx on public.payment_reviews (payment_id, created_at desc);
create index payment_reviews_reviewer_id_idx on public.payment_reviews (reviewer_id);

alter table public.payment_reviews enable row level security;
revoke all on table public.payment_reviews from anon, authenticated;
revoke all on sequence public.payment_reviews_id_seq from anon, authenticated;
grant select, insert on table public.payment_reviews to authenticated;
grant select, insert, update, delete on table public.payment_reviews to service_role;
grant usage, select on sequence public.payment_reviews_id_seq to service_role;

create policy payment_reviews_select_staff
on public.payment_reviews for select
to authenticated
using ((select private.has_app_access()));

create policy payment_reviews_insert_self
on public.payment_reviews for insert
to authenticated
with check ((select private.has_app_access()) and reviewer_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- review_payment: the one write path for a human decision. Atomic: the payment
-- update and its review-log row succeed or fail together.
-- ---------------------------------------------------------------------------

create or replace function public.review_payment(
  p_payment_id uuid,
  p_decision text,
  p_expected_status text,
  p_changes jsonb default '{}'::jsonb,
  p_note text default null
)
returns public.payments
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_from_status text;
  v_diff jsonb := '{}'::jsonb;
  v_key text;
  v_amount numeric(12, 2);
  v_reference text;
  v_payment_date date;
  v_rent_period date;
  v_to_status text;
  v_logged_decision text;
begin
  if not (select private.has_app_access()) then
    raise exception 'Staff access required.' using errcode = '42501';
  end if;

  if p_decision not in ('accept', 'reject', 'dispute') then
    raise exception 'Unknown decision: %', p_decision using errcode = '22023';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;

  -- Optimistic concurrency: two reviewers working the same queue.
  if v_payment.status is distinct from p_expected_status then
    raise exception 'Someone else already changed this payment (it is now %). Reload to continue.',
      v_payment.status using errcode = '40001';
  end if;

  v_from_status := v_payment.status;

  if p_decision = 'accept' then
    for v_key in select jsonb_object_keys(coalesce(p_changes, '{}'::jsonb)) loop
      if v_key not in ('amount', 'transaction_reference', 'payment_date', 'rent_period') then
        raise exception 'Field % cannot be amended here.', v_key using errcode = '22023';
      end if;
    end loop;

    if p_changes ? 'amount' then
      v_amount := (p_changes ->> 'amount')::numeric(12, 2);
      if v_amount is null or v_amount <= 0 then
        raise exception 'Amount must be greater than zero.' using errcode = '22023';
      end if;
      if v_amount is distinct from v_payment.amount then
        v_diff := v_diff || jsonb_build_object(
          'amount', jsonb_build_object('from', v_payment.amount, 'to', v_amount)
        );
        v_payment.amount := v_amount;
      end if;
    end if;

    if p_changes ? 'transaction_reference' then
      v_reference := nullif(upper(trim(p_changes ->> 'transaction_reference')), '');
      if v_reference is distinct from v_payment.transaction_reference then
        v_diff := v_diff || jsonb_build_object(
          'transaction_reference',
          jsonb_build_object('from', v_payment.transaction_reference, 'to', v_reference)
        );
        v_payment.transaction_reference := v_reference;
      end if;
    end if;

    if p_changes ? 'payment_date' then
      v_payment_date := (p_changes ->> 'payment_date')::date;
      if v_payment_date is null then
        raise exception 'Payment date is required.' using errcode = '22023';
      end if;
      if v_payment_date is distinct from v_payment.payment_date then
        v_diff := v_diff || jsonb_build_object(
          'payment_date', jsonb_build_object('from', v_payment.payment_date, 'to', v_payment_date)
        );
        v_payment.payment_date := v_payment_date;
      end if;
    end if;

    if p_changes ? 'rent_period' then
      v_rent_period := nullif(p_changes ->> 'rent_period', '')::date;
      if v_rent_period is distinct from v_payment.rent_period then
        v_diff := v_diff || jsonb_build_object(
          'rent_period', jsonb_build_object('from', v_payment.rent_period, 'to', v_rent_period)
        );
        v_payment.rent_period := v_rent_period;
      end if;
    end if;

    if v_payment.tenant_id is null or not exists (
      select 1 from public.tenants where id = v_payment.tenant_id and full_name is not null
    ) then
      raise exception 'Attach or name the tenant before accepting.' using errcode = '22023';
    end if;

    v_to_status := 'approved';
    v_logged_decision := case when v_diff = '{}'::jsonb then 'accepted' else 'amended' end;
  elsif p_decision = 'reject' then
    v_to_status := 'rejected';
    v_logged_decision := 'rejected';
  else
    v_to_status := 'disputed';
    v_logged_decision := 'disputed';
  end if;

  update public.payments
  set
    amount = v_payment.amount,
    transaction_reference = v_payment.transaction_reference,
    payment_date = v_payment.payment_date,
    rent_period = v_payment.rent_period,
    status = v_to_status,
    reviewed_by = (select auth.uid()),
    reviewed_at = now()
  where id = p_payment_id
  returning * into v_payment;

  insert into public.payment_reviews (
    payment_id, reviewer_id, decision, from_status, to_status, changes, note
  )
  values (
    p_payment_id, (select auth.uid()), v_logged_decision, v_from_status, v_to_status, v_diff,
    nullif(trim(p_note), '')
  );

  return v_payment;
end;
$$;

revoke all on function public.review_payment(uuid, text, text, jsonb, text) from public;
grant execute on function public.review_payment(uuid, text, text, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------
-- attach_payment_tenant: point a payment at a tenant. Optionally remember the
-- sender's number for that tenant and drop the unnamed placeholder row the
-- webhook created for it. Security definer because removing the placeholder is
-- a delete, which employees cannot do directly.
-- ---------------------------------------------------------------------------

create or replace function public.attach_payment_tenant(
  p_payment_id uuid,
  p_tenant_id uuid,
  p_remember_phone boolean default true
)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_tenant public.tenants;
  v_sender text;
begin
  if not (select private.has_app_access()) then
    raise exception 'Staff access required.' using errcode = '42501';
  end if;

  select * into v_tenant from public.tenants where id = p_tenant_id;
  if not found then
    raise exception 'Tenant not found.' using errcode = 'P0002';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;

  select m.from_phone into v_sender
  from public.inbound_messages m
  where m.id = v_payment.inbound_message_id;
  v_sender := coalesce(v_sender, v_payment.tenant_phone);

  update public.payments
  set
    tenant_id = v_tenant.id,
    tenant_name = coalesce(v_tenant.full_name, v_tenant.whatsapp_name, v_payment.tenant_name),
    property_name = coalesce(v_tenant.property_name, v_payment.property_name),
    unit = coalesce(v_tenant.unit, v_payment.unit)
  where id = p_payment_id
  returning * into v_payment;

  update public.inbound_messages
  set tenant_id = v_tenant.id
  where id = v_payment.inbound_message_id;

  -- Never remember a number that already belongs to another named tenant: that
  -- would make their next message match two people. Reassigning one payment
  -- from a known tenant is a correction, not a new alternate number.
  if p_remember_phone
    and v_sender is not null
    and v_sender <> v_tenant.phone_e164
    and not exists (
      select 1 from public.tenants other
      where other.id <> v_tenant.id
        and other.full_name is not null
        and (other.phone_e164 = v_sender or v_sender = any (other.alternate_phones))
    )
  then
    update public.tenants
    set alternate_phones = array_append(alternate_phones, v_sender)
    where id = v_tenant.id and not (v_sender = any (alternate_phones));

    delete from public.tenants t
    where t.phone_e164 = v_sender
      and t.id <> v_tenant.id
      and t.source = 'whatsapp_auto'
      and t.full_name is null
      and not exists (select 1 from public.payments p where p.tenant_id = t.id);
  end if;

  return v_payment;
end;
$$;

revoke all on function public.attach_payment_tenant(uuid, uuid, boolean) from public;
grant execute on function public.attach_payment_tenant(uuid, uuid, boolean) to authenticated;
