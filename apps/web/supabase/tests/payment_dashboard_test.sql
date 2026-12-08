begin;

select plan(4);

insert into public.payments (id, tenant_name, amount, payment_method, status, created_at)
values
  ('11111111-1111-1111-1111-111111111111', 'Received Tenant', 10, 'other', 'received', now() - interval '3 days'),
  ('22222222-2222-2222-2222-222222222222', 'Review Tenant', 20, 'other', 'needs_review', now() - interval '2 days'),
  ('33333333-3333-3333-3333-333333333333', 'Approved Tenant', 30, 'other', 'approved', now() - interval '1 day');

select is(
  (public.get_payment_dashboard() ->> 'paymentsReceived')::integer,
  3,
  'total payments count'
);
select is(
  (public.get_payment_dashboard() ->> 'needsReview')::integer,
  1,
  'needs review count'
);
select is(
  (public.get_payment_dashboard() ->> 'approved')::integer,
  1,
  'approved count'
);
select results_eq(
  $$
    select jsonb_array_elements(public.get_payment_dashboard()::jsonb -> 'recentPayments') ->> 'tenant_name'
    limit 3
  $$,
  $$values
    ('Approved Tenant'),
    ('Review Tenant'),
    ('Received Tenant')
  $$,
  'recent payments + ordering'
);

select * from finish();
rollback;
