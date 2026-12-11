-- Payments whose M-Pesa code does not match the bank statement during month-end
-- reconciliation are marked `disputed`. The dashboard reads counts with plain
-- filtered queries, so the aggregate RPC is no longer used.
alter table public.payments drop constraint payments_status_check;

alter table public.payments add constraint payments_status_check check (
  status in ('received', 'needs_review', 'approved', 'rejected', 'reconciled', 'disputed', 'failed')
);

drop function if exists public.get_payment_dashboard();
