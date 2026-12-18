-- Two capture-side follow-ups:
-- 1. A message that cannot be read gets one automatic reply asking for the original
--    M-Pesa SMS with the code and amount. A second failure in the same run is flagged
--    for staff instead of replying again.
-- 2. Month-end reconciliation compares the amount on the statement with the amount the
--    tenant's message claimed. A missing code is `disputed`; a wrong amount is
--    `insufficient`, with both amounts kept so the tenant can be told what arrived.

-- ---------------------------------------------------------------------------
-- Unreadable message replies
-- ---------------------------------------------------------------------------

alter table public.workspace_settings
  add column unreadable_reply_enabled boolean not null default false,
  add column unreadable_reply_template text not null default $default$
Hello {tenant_name}, we could not read the payment details in the message you sent. Please forward the original M-Pesa confirmation SMS exactly as you received it, without editing or cropping it, so we can see the M-Pesa code and the amount. The message should look like this:

TST1234567 Confirmed. Ksh500.00 sent to ... on 8/12/26 at 10:03 AM.
$default$ check (length(trim(unreadable_reply_template)) > 0),
  add column insufficient_template text not null default $default$
Hello {tenant_name}, your payment message for {code} says KES {amount}, but the amount that reached our account on {payment_date} was KES {statement_amount}. This payment is therefore insufficient. Please check with your bank or M-Pesa to find out what happened and send us the confirmation for the shortfall.
$default$ check (length(trim(insufficient_template)) > 0);

alter table public.inbound_messages
  add column failure_notice_sent_at timestamptz,
  add column escalated_at timestamptz;

create index inbound_messages_tenant_failed_idx
  on public.inbound_messages (tenant_id, received_at desc)
  where processing_status = 'failed';

alter table public.messages_outbound
  add column inbound_message_id uuid references public.inbound_messages (id) on delete set null;

create index messages_outbound_inbound_message_id_idx
  on public.messages_outbound (inbound_message_id);

alter table public.messages_outbound drop constraint messages_outbound_kind_check;
alter table public.messages_outbound add constraint messages_outbound_kind_check
  check (kind in ('dispute_notice', 'insufficient_notice', 'unreadable_notice'));

-- ---------------------------------------------------------------------------
-- Insufficient payments: code found, amount does not match the tenant's message
-- ---------------------------------------------------------------------------

alter table public.payments drop constraint payments_status_check;
alter table public.payments add constraint payments_status_check check (
  status in (
    'received', 'needs_review', 'approved', 'rejected', 'reconciled', 'disputed',
    'insufficient', 'failed'
  )
);

alter table public.payments
  add column statement_amount numeric(14, 2) check (statement_amount is null or statement_amount >= 0);

alter table public.payment_reviews drop constraint payment_reviews_decision_check;
alter table public.payment_reviews add constraint payment_reviews_decision_check
  check (decision in ('accepted', 'amended', 'rejected', 'disputed', 'insufficient', 'reconciled'));

alter table public.reconciliation_runs
  add column insufficient_count integer not null default 0;

comment on column public.reconciliation_runs.insufficient_count is
  'Payments whose code is on the statement but whose statement amount differs from the message amount.';

-- ---------------------------------------------------------------------------
-- Reconciliation matching rule with amounts. Drop the old signatures first:
-- both plan and apply gain an amount map keyed by M-Pesa code.
-- ---------------------------------------------------------------------------

drop function if exists public.preview_reconciliation(date, text[]);
drop function if exists public.reconcile_payments(date, text[], text, text);
drop function if exists private.reconciliation_plan(date, text[]);

create function private.reconciliation_plan(
  p_period date,
  p_codes text[],
  p_amounts jsonb default '{}'::jsonb
)
returns table (
  payment_id uuid,
  from_status text,
  outcome text,
  statement_amount numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with codes as (
    select distinct upper(trim(code)) as code from unnest(p_codes) as code
  ),
  base as (
    select
      p.id,
      p.status,
      p.amount,
      t.full_name,
      c.code as matched_code,
      case
        when c.code is not null and jsonb_typeof(p_amounts -> c.code) = 'number'
          then (p_amounts ->> c.code)::numeric
        else null
      end as matched_amount
    from public.payments p
    left join public.tenants t on t.id = p.tenant_id
    left join codes c on c.code = upper(p.transaction_reference)
    where p.payment_method in ('m_pesa_paybill', 'm_pesa_confirmation')
      and p.transaction_reference is not null
      and p.payment_date >= date_trunc('month', p_period)::date
      and p.payment_date < (date_trunc('month', p_period) + interval '1 month')::date
  ),
  classified as (
    select
      b.id,
      b.status,
      b.amount,
      b.full_name,
      b.matched_code,
      b.matched_amount,
      case
        when b.matched_code is not null and b.status in ('approved', 'received', 'needs_review') then
          case
            when b.matched_amount is not null and abs(b.matched_amount - b.amount) > 0.01 then
              case
                when b.status = 'approved' or b.full_name is not null then 'amount_mismatch'
                else 'identify_first'
              end
            when b.status = 'approved' then 'reconcile'
            when b.full_name is not null then 'reconcile_unverified'
            else 'identify_first'
          end
        when b.matched_code is not null and b.status = 'disputed' then
          case
            when b.matched_amount is not null and abs(b.matched_amount - b.amount) > 0.01
              then 'amount_mismatch'
            else 'clear_dispute'
          end
        when b.matched_code is not null and b.status = 'insufficient' then
          case
            when b.matched_amount is null or abs(b.matched_amount - b.amount) <= 0.01
              then 'clear_dispute'
            else null
          end
        when b.matched_code is null and b.status = 'approved' then 'dispute'
        else null
      end as outcome
    from base b
  )
  select id, status, outcome, matched_amount
  from classified
  where outcome is not null;
$$;

revoke all on function private.reconciliation_plan(date, text[], jsonb) from public;
grant execute on function private.reconciliation_plan(date, text[], jsonb) to authenticated;

create function public.preview_reconciliation(
  p_period date,
  p_codes text[],
  p_amounts jsonb default '{}'::jsonb
)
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
        'payment_id', payment_id,
        'from_status', from_status,
        'outcome', outcome,
        'statement_amount', statement_amount
      )) from private.reconciliation_plan(p_period, p_codes, p_amounts)),
      '[]'::jsonb
    ),
    'unclaimed', coalesce(
      (select jsonb_agg(code) from private.unclaimed_codes(p_codes) as code),
      '[]'::jsonb
    )
  );
end;
$$;

revoke all on function public.preview_reconciliation(date, text[], jsonb) from public;
grant execute on function public.preview_reconciliation(date, text[], jsonb) to authenticated;

create function public.reconcile_payments(
  p_period date,
  p_codes text[],
  p_file_path text,
  p_file_name text default null,
  p_amounts jsonb default '{}'::jsonb
)
returns public.reconciliation_runs
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_run public.reconciliation_runs;
  v_row record;
  v_payment public.payments;
  v_to_status text;
  v_decision text;
  v_matched integer := 0;
  v_unverified integer := 0;
  v_cleared integer := 0;
  v_disputed integer := 0;
  v_insufficient integer := 0;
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
    select plan.payment_id, plan.from_status, plan.outcome, plan.statement_amount
    from private.reconciliation_plan(p_period, p_codes, p_amounts) as plan
    where plan.outcome <> 'identify_first'
  loop
    -- Re-check under lock: a reviewer may have acted since the plan was read.
    select * into v_payment
    from public.payments
    where id = v_row.payment_id and status = v_row.from_status
    for update;
    if not found then
      continue;
    end if;

    if v_row.outcome = 'dispute' then
      v_to_status := 'disputed';
      v_decision := 'disputed';
      v_disputed := v_disputed + 1;
    elsif v_row.outcome = 'amount_mismatch' then
      v_to_status := 'insufficient';
      v_decision := 'insufficient';
      v_insufficient := v_insufficient + 1;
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
      statement_amount = case
        when v_row.outcome = 'dispute' then statement_amount
        else v_row.statement_amount
      end,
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
        when v_row.outcome = 'amount_mismatch' then 'Amount on the bank statement (KES '
          || v_row.statement_amount::text || ') does not match the payment message (KES '
          || v_payment.amount::text || ') for ' || to_char(v_run.period, 'FMMonth YYYY') || '.'
        when v_row.outcome = 'clear_dispute' and v_row.from_status = 'insufficient' then
          'Was insufficient; the bank statement for ' || to_char(v_run.period, 'FMMonth YYYY')
          || ' lists the full amount (KES ' || coalesce(v_row.statement_amount, v_payment.amount)::text || ').'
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
    insufficient_count = v_insufficient,
    unclaimed_count = (select count(*) from private.unclaimed_codes(p_codes))
  where id = v_run.id
  returning * into v_run;

  return v_run;
end;
$$;

revoke all on function public.reconcile_payments(date, text[], text, text, jsonb) from public;
grant execute on function public.reconcile_payments(date, text[], text, text, jsonb) to authenticated;
