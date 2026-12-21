-- Optional confirmation to the tenant once staff accept (or amend) a payment.
--
-- The tenant forwarded their M-Pesa message and hears nothing until month end. With this
-- switched on, accepting the payment in review sends one WhatsApp message saying it was
-- received, that the bank statement will confirm it at month end, and what their
-- balance is now. Off by default: each message is billed by Meta.

alter table public.workspace_settings
  add column receipt_reply_enabled boolean not null default false,
  add column receipt_reply_template text not null default
    $default$Hello {tenant_name}, we have received your payment of KES {amount} (M-Pesa code {code}) for {unit}. It is recorded as paid and will be confirmed against our bank statement at the end of the month. Your new balance is KES {balance}. Thank you for being our tenant.$default$
    check (length(trim(receipt_reply_template)) > 0);

alter table public.messages_outbound drop constraint messages_outbound_kind_check;
alter table public.messages_outbound add constraint messages_outbound_kind_check
  check (kind in ('dispute_notice', 'insufficient_notice', 'unreadable_notice', 'receipt_notice'));

-- At most one confirmation per payment, even if two reviewers race or a request is retried.
create unique index messages_outbound_one_receipt_per_payment_idx
  on public.messages_outbound (payment_id)
  where kind = 'receipt_notice';

-- The short-payment notice: say plainly what the message claimed and what the bank got,
-- and ask the tenant to check the message or come to the office. Workspaces that kept
-- the old default get the new one; edited wording is left alone.
alter table public.workspace_settings
  alter column insufficient_template set default
    $default$Hello {tenant_name}, we received your payment message for {code} showing KES {amount}, but the bank statement shows only KES {statement_amount} for that payment on {payment_date}. Kindly check that you sent us the original M-Pesa message, or contact our office so we can sort this out.$default$;

update public.workspace_settings
set insufficient_template =
  $default$Hello {tenant_name}, we received your payment message for {code} showing KES {amount}, but the bank statement shows only KES {statement_amount} for that payment on {payment_date}. Kindly check that you sent us the original M-Pesa message, or contact our office so we can sort this out.$default$
where trim(insufficient_template) = trim($old$
Hello {tenant_name}, your payment message for {code} says KES {amount}, but the amount that reached our account on {payment_date} was KES {statement_amount}. This payment is therefore insufficient. Please check with your bank or M-Pesa to find out what happened and send us the confirmation for the shortfall.
$old$);
