begin;

select plan(30);

insert into auth.users (id, email)
values
  ('11111111-1111-1111-1111-111111111111', 'admin@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'employee@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'other-admin@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'other-employee@example.com');

select ok(
  has_table_privilege('authenticated', 'public.profiles', 'select,insert,update,delete'),
  'authenticated has table grants; RLS restricts rows'
);
select ok(
  not has_table_privilege('anon', 'public.profiles', 'select,insert,update,delete'),
  'anon has no profile grants'
);
select ok(
  has_table_privilege('authenticated', 'public.payments', 'select,insert,update,delete'),
  'active membership is checked by RLS after payment grants'
);
select ok(
  not has_table_privilege('anon', 'public.payments', 'select,insert,update,delete'),
  'anon has no payment grants'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  'profiles has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.payments'::regclass),
  'payments has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.audit_log'::regclass),
  'audit_log has RLS enabled'
);

insert into public.profiles (id, email, full_name, role, created_by)
values (
  '11111111-1111-1111-1111-111111111111',
  'admin@example.com',
  'Admin User',
  'admin',
  '11111111-1111-1111-1111-111111111111'
);

set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

insert into public.profiles (id, email, full_name, role, created_by)
values (
  '22222222-2222-2222-2222-222222222222',
  'employee@example.com',
  'Employee User',
  'employee',
  '11111111-1111-1111-1111-111111111111'
);

insert into public.profiles (id, email, full_name, role, created_by)
values (
  '33333333-3333-3333-3333-333333333333',
  'other-admin@example.com',
  'Other Admin',
  'admin',
  '11111111-1111-1111-1111-111111111111'
);

select results_eq(
  $$select role::text from public.profiles where id = '33333333-3333-3333-3333-333333333333'$$,
  array['admin'],
  'admin can create an admin'
);
select results_eq(
  $$select role::text from public.profiles where id = '22222222-2222-2222-2222-222222222222'$$,
  array['employee'],
  'admin can create an employee'
);
select ok(
  (select private.is_admin()),
  'active admin passes is_admin'
);

insert into public.payments (
  id,
  tenant_name,
  amount,
  payment_method,
  transaction_reference,
  created_by
)
values (
  '55555555-5555-5555-5555-555555555555',
  'Admin Recorded Tenant',
  100.00,
  'm_pesa_paybill',
  'ADMIN-REF-1',
  '11111111-1111-1111-1111-111111111111'
);

select results_eq(
  $$select count(*)::int from public.payments where id = '55555555-5555-5555-5555-555555555555'$$,
  array[1],
  'admin can create payment'
);
select results_eq(
  $$select count(*)::int from public.audit_log where table_name = 'payments' and record_id = '55555555-5555-5555-5555-555555555555'$$,
  array[1],
  'payment insert is audited'
);
select results_eq(
  $$
    select count(*)::int from public.audit_log
    where table_name = 'payments'
      and record_id = '55555555-5555-5555-5555-555555555555'
      and action = 'INSERT'
      and actor_id = '11111111-1111-1111-1111-111111111111'
  $$,
  array[1],
  'audit event records action + actor'
);

set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

select ok(
  not (select private.is_admin()),
  'employee does not pass is_admin'
);
select ok(
  (select private.has_app_access()),
  'employee has app access'
);
select ok(
  (select count(*) = 1 from public.payments where id = '55555555-5555-5555-5555-555555555555'),
  'employee can read payments'
);

insert into public.payments (
  id,
  tenant_name,
  amount,
  payment_method,
  transaction_reference,
  created_by
)
values (
  '66666666-6666-6666-6666-666666666666',
  'Employee Tenant',
  250.50,
  'direct_bank_transfer',
  'EMPLOYEE-REF-1',
  '22222222-2222-2222-2222-222222222222'
);

select results_eq(
  $$
    select count(*)::int from public.payments
    where id = '66666666-6666-6666-6666-666666666666'
      and tenant_name = 'Employee Tenant'
  $$,
  array[1],
  'employee can create payment'
);

select results_eq(
  $$
    update public.payments
    set tenant_name = 'Employee Tenant Updated'
    where id = '66666666-6666-6666-6666-666666666666'
    returning tenant_name
  $$,
  array['Employee Tenant Updated'],
  'employee can update payment'
);

select throws_ok(
  $$
    insert into public.profiles (id, email, full_name, role)
    values (
      '44444444-4444-4444-4444-444444444444',
      'other-employee@example.com',
      'Escalation Attempt',
      'admin'
    )
  $$,
  '42501',
  null,
  'employee cannot create admin'
);
select throws_ok(
  $$
    insert into public.profiles (id, email, full_name, role)
    values (
      '44444444-4444-4444-4444-444444444444',
      'other-employee@example.com',
      'Employee Attempt',
      'employee'
    )
  $$,
  '42501',
  null,
  'employee cannot create any profile'
);

select is_empty(
  $$
    update public.profiles
    set role = 'admin'
    where id = '22222222-2222-2222-2222-222222222222'
    returning role
  $$,
  'employee cannot promote self to admin'
);

set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select results_eq(
  $$select role::text from public.profiles where id = '22222222-2222-2222-2222-222222222222'$$,
  array['employee'],
  'employee role remains employee'
);

select results_eq(
  $$
    update public.profiles
    set role = 'admin'
    where id = '22222222-2222-2222-2222-222222222222'
    returning role::text
  $$,
  array['admin'],
  'admin can promote employee to admin'
);
select results_eq(
  $$
    update public.profiles
    set role = 'employee'
    where id = '22222222-2222-2222-2222-222222222222'
    returning role::text
  $$,
  array['employee'],
  'admin can demote employee'
);

set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

select is_empty(
  $$
    delete from public.payments
    where id = '55555555-5555-5555-5555-555555555555'
    returning id
  $$,
  'employee cannot delete payment'
);

set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select results_eq(
  $$select count(*)::int from public.payments where id = '55555555-5555-5555-5555-555555555555'$$,
  array[1],
  'employee delete attempt leaves payment intact'
);

select results_eq(
  $$
    delete from public.payments
    where id = '55555555-5555-5555-5555-555555555555'
    returning id::text
  $$,
  array['55555555-5555-5555-5555-555555555555'],
  'admin can delete payment'
);
select results_eq(
  $$select count(*)::int from public.audit_log where table_name = 'payments' and record_id = '55555555-5555-5555-5555-555555555555' and action = 'DELETE'$$,
  array[1],
  'payment delete is audited'
);
select results_eq(
  $$select count(*)::int from public.audit_log where table_name = 'profiles' and record_id = '22222222-2222-2222-2222-222222222222'$$,
  array[3],
  'profile insert + role changes are audited'
);

set local role anon;

select throws_ok(
  $$select * from public.payments$$,
  '42501',
  null,
  'anon cannot read payments'
);

select * from finish();
rollback;
