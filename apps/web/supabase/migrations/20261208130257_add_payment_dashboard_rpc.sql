create or replace function public.get_payment_dashboard()
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  with payment_rows as materialized (
    select *
    from public.payments
  ),
  summary as (
    select
      count(*)::integer as payments_received,
      (count(*) filter (where status = 'needs_review'))::integer as needs_review,
      (count(*) filter (where status = 'approved'))::integer as approved
    from payment_rows
  ),
  recent_payments as (
    select *
    from payment_rows
    order by created_at desc
    limit 5
  )
  select json_build_object(
    'paymentsReceived', summary.payments_received,
    'needsReview', summary.needs_review,
    'approved', summary.approved,
    'recentPayments', coalesce((
      select json_agg(to_jsonb(recent_payments) order by created_at desc)
      from recent_payments
    ), '[]'::json)
  )
  from summary;
$$;

revoke all on function public.get_payment_dashboard() from public;
grant execute on function public.get_payment_dashboard() to authenticated;
grant execute on function public.get_payment_dashboard() to service_role;
