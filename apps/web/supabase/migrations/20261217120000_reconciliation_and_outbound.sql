-- Month-end reconciliation against the bank statement, and the messages sent to tenants
-- whose M-Pesa code the bank never received.

-- ---------------------------------------------------------------------------
-- Reconciliation runs
-- ---------------------------------------------------------------------------

create table public.reconciliation_runs (
  id uuid primary key default gen_random_uuid(),
  -- First day of the month the statement covers.
  period date not null check (period = date_trunc('month', period)::date),
  file_path text not null,
  file_name text,
  statement_codes integer not null default 0,
  matched_count integer not null default 0,
  -- Of matched_count: payments nobody had reviewed yet, confirmed by the statement.
  confirmed_unverified_count integer not null default 0,
  disputed_count integer not null default 0,
  unclaimed_count integer not null default 0,
  run_by uuid references auth.users (id) on delete set null,
  run_at timestamptz not null default now()
);

create index reconciliation_runs_period_idx on public.reconciliation_runs (period desc, run_at desc);
create index reconciliation_runs_run_by_idx on public.reconciliation_runs (run_by);

alter table public.reconciliation_runs enable row level security;
revoke all on table public.reconciliation_runs from anon, authenticated;
grant select, insert on table public.reconciliation_runs to authenticated;
grant select, insert, update, delete on table public.reconciliation_runs to service_role;

create policy reconciliation_runs_select_staff
on public.reconciliation_runs for select
to authenticated
using ((select private.has_app_access()));

create policy reconciliation_runs_insert_admin
on public.reconciliation_runs for insert
to authenticated
with check ((select private.is_admin()) and run_by = (select auth.uid()));

alter table public.payments
  add column reconciliation_run_id uuid references public.reconciliation_runs (id) on delete set null,
  add column dispute_notified_at timestamptz;

create index payments_reconciliation_run_id_idx on public.payments (reconciliation_run_id);

alter table public.payment_reviews drop constraint payment_reviews_decision_check;
alter table public.payment_reviews add constraint payment_reviews_decision_check
  check (decision in ('accepted', 'amended', 'rejected', 'disputed', 'reconciled'));

-- ---------------------------------------------------------------------------
-- The matching rule, in one place so the preview and the apply cannot disagree.
--
-- Payments considered: M-Pesa payments with a code, paid during the statement month.
-- - on the statement, approved                    → reconcile
-- - on the statement, unreviewed, tenant named     → reconcile_unverified
-- - on the statement, unreviewed, sender unknown   → identify_first (left alone)
-- - not on the statement, approved                 → dispute
-- Rejected, failed, disputed and reconciled payments are never touched: resolving a
-- dispute is a reviewer's decision, not the importer's.
-- ---------------------------------------------------------------------------

create or replace function private.reconciliation_plan(p_period date, p_codes text[])
returns table (payment_id uuid, from_status text, outcome text)
language sql
stable
security invoker
set search_path = ''
as $$
  with codes as (
    select distinct upper(trim(code)) as code from unnest(p_codes) as code
  )
  select
    p.id,
    p.status,
    case
      when c.code is not null and p.status = 'approved' then 'reconcile'
      when c.code is not null and t.full_name is not null then 'reconcile_unverified'
      when c.code is not null then 'identify_first'
      else 'dispute'
    end
  from public.payments p
  left join public.tenants t on t.id = p.tenant_id
  left join codes c on c.code = upper(p.transaction_reference)
  where p.payment_method in ('m_pesa_paybill', 'm_pesa_confirmation')
    and p.transaction_reference is not null
    and p.payment_date >= date_trunc('month', p_period)::date
    and p.payment_date < (date_trunc('month', p_period) + interval '1 month')::date
    and (
      (c.code is not null and p.status in ('approved', 'received', 'needs_review'))
      or (c.code is null and p.status = 'approved')
    );
$$;

revoke all on function private.reconciliation_plan(date, text[]) from public;
grant execute on function private.reconciliation_plan(date, text[]) to authenticated;

-- Codes on the statement that match no payment at all, in any month or method.
create or replace function private.unclaimed_codes(p_codes text[])
returns setof text
language sql
stable
security invoker
set search_path = ''
as $$
  select distinct upper(trim(code))
  from unnest(p_codes) as code
  where not exists (
    select 1 from public.payments p
    where upper(p.transaction_reference) = upper(trim(code))
  );
$$;

revoke all on function private.unclaimed_codes(text[]) from public;
grant execute on function private.unclaimed_codes(text[]) to authenticated;

-- What applying a statement would do. A read, but it must use exactly the rule the
-- apply uses, which a PostgREST filter cannot share.
create or replace function public.preview_reconciliation(p_period date, p_codes text[])
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'plan', coalesce(
      (select jsonb_agg(jsonb_build_object(
        'payment_id', payment_id, 'from_status', from_status, 'outcome', outcome
      )) from private.reconciliation_plan(p_period, p_codes)),
      '[]'::jsonb
    ),
    'unclaimed', coalesce(
      (select jsonb_agg(code) from private.unclaimed_codes(p_codes) as code),
      '[]'::jsonb
    )
  );
end;
$$;

revoke all on function public.preview_reconciliation(date, text[]) from public;
grant execute on function public.preview_reconciliation(date, text[]) to authenticated;

-- Apply a statement: one transaction for the run row, every status change and every
-- review-log row.
create or replace function public.reconcile_payments(
  p_period date,
  p_codes text[],
  p_file_path text,
  p_file_name text default null
)
returns public.reconciliation_runs
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_run public.reconciliation_runs;
  v_row record;
  v_to_status text;
  v_decision text;
  v_matched integer := 0;
  v_unverified integer := 0;
  v_disputed integer := 0;
begin
  if not (select private.is_admin()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  insert into public.reconciliation_runs (period, file_path, file_name, statement_codes, run_by)
  values (
    date_trunc('month', p_period)::date,
    p_file_path,
    p_file_name,
    (select count(distinct upper(trim(code))) from unnest(p_codes) as code),
    (select auth.uid())
  )
  returning * into v_run;

  for v_row in
    select plan.payment_id, plan.from_status, plan.outcome
    from private.reconciliation_plan(p_period, p_codes) as plan
    where plan.outcome <> 'identify_first'
  loop
    -- Re-check under lock: a reviewer may have acted since the plan was read.
    perform 1 from public.payments
    where id = v_row.payment_id and status = v_row.from_status
    for update;
    if not found then
      continue;
    end if;

    if v_row.outcome = 'dispute' then
      v_to_status := 'disputed';
      v_decision := 'disputed';
      v_disputed := v_disputed + 1;
    else
      v_to_status := 'reconciled';
      v_decision := 'reconciled';
      v_matched := v_matched + 1;
      if v_row.outcome = 'reconcile_unverified' then
        v_unverified := v_unverified + 1;
      end if;
    end if;

    update public.payments
    set
      status = v_to_status,
      reconciliation_run_id = v_run.id,
      reviewed_by = (select auth.uid()),
      reviewed_at = now()
    where id = v_row.payment_id;

    insert into public.payment_reviews (
      payment_id, reviewer_id, decision, from_status, to_status, note
    )
    values (
      v_row.payment_id,
      (select auth.uid()),
      v_decision,
      v_row.from_status,
      v_to_status,
      case
        when v_row.outcome = 'dispute' then 'M-Pesa code not on the bank statement for '
          || to_char(v_run.period, 'FMMonth YYYY') || '.'
        when v_row.outcome = 'reconcile_unverified' then 'Confirmed by the bank statement for '
          || to_char(v_run.period, 'FMMonth YYYY') || ' before anyone reviewed it.'
        else 'On the bank statement for ' || to_char(v_run.period, 'FMMonth YYYY') || '.'
      end
    );
  end loop;

  update public.reconciliation_runs
  set
    matched_count = v_matched,
    confirmed_unverified_count = v_unverified,
    disputed_count = v_disputed,
    unclaimed_count = (select count(*) from private.unclaimed_codes(p_codes))
  where id = v_run.id
  returning * into v_run;

  return v_run;
end;
$$;

revoke all on function public.reconcile_payments(date, text[], text, text) from public;
grant execute on function public.reconcile_payments(date, text[], text, text) to authenticated;

-- reconciliation_runs has no update grant for authenticated; the function's own update
-- of the counters runs as the caller, so allow admins to update their run.
grant update on table public.reconciliation_runs to authenticated;

create policy reconciliation_runs_update_admin
on public.reconciliation_runs for update
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Outbound messages: every message sent (or simulated) to a tenant.
-- ---------------------------------------------------------------------------

create table public.messages_outbound (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants (id) on delete set null,
  payment_id uuid references public.payments (id) on delete set null,
  kind text not null check (kind in ('dispute_notice')),
  to_phone text not null,
  -- The template as the sender left it, and the text it rendered to for this tenant.
  template text not null,
  body text not null,
  -- simulated: no WhatsApp token configured, nothing left this machine.
  status text not null check (status in ('simulated', 'sent', 'failed')),
  provider_message_id text,
  error text,
  sent_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index messages_outbound_tenant_id_idx on public.messages_outbound (tenant_id, created_at desc);
create index messages_outbound_payment_id_idx on public.messages_outbound (payment_id);
create index messages_outbound_sent_by_idx on public.messages_outbound (sent_by);

alter table public.messages_outbound enable row level security;
revoke all on table public.messages_outbound from anon, authenticated;
grant select on table public.messages_outbound to authenticated;
grant select, insert, update, delete on table public.messages_outbound to service_role;

create policy messages_outbound_select_staff
on public.messages_outbound for select
to authenticated
using ((select private.has_app_access()));

create policy messages_outbound_select_own_tenant
on public.messages_outbound for select
to authenticated
using (tenant_id is not null and tenant_id = (select private.current_tenant_id()));

-- ---------------------------------------------------------------------------
-- Dispute template, editable by admins in the disputes screen.
-- ---------------------------------------------------------------------------

alter table public.workspace_settings
  add column dispute_template text not null default
    'Hello {tenant_name}, we received a payment message from you with code {code} for KES {amount} on {payment_date}, but we could not find that code on the bank statement for {period}. Kindly contact us, come to the office to confirm this, or check your records and send the correct confirmation message.'
    check (length(trim(dispute_template)) > 0);

alter publication supabase_realtime add table
  public.reconciliation_runs,
  public.messages_outbound;
