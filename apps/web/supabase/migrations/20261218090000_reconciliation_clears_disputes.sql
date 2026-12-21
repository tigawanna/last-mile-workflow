-- A statement import also clears disputes. A payment disputed last time (its code was
-- missing from the statement) is moved to reconciled when a later or corrected
-- statement for the same month lists its code.

alter table public.reconciliation_runs
  add column cleared_dispute_count integer not null default 0;

comment on column public.reconciliation_runs.cleared_dispute_count is
  'Of matched_count: payments that were disputed and that this statement lists.';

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
      when c.code is not null and p.status = 'disputed' then 'clear_dispute'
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
      (c.code is not null and p.status in ('approved', 'received', 'needs_review', 'disputed'))
      or (c.code is null and p.status = 'approved')
    );
$$;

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
  v_cleared integer := 0;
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
      elsif v_row.outcome = 'clear_dispute' then
        v_cleared := v_cleared + 1;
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
        when v_row.outcome = 'clear_dispute' then 'Was disputed; found on the bank statement for '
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
    cleared_dispute_count = v_cleared,
    disputed_count = v_disputed,
    unclaimed_count = (select count(*) from private.unclaimed_codes(p_codes))
  where id = v_run.id
  returning * into v_run;

  return v_run;
end;
$$;

