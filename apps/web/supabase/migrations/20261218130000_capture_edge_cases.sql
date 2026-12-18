-- Capture pipeline edge cases.

-- 1. The webhook dedupes Meta's redeliveries with `on conflict (provider_message_id) do
--    nothing`. A unique constraint treats NULLs as distinct, so a WhatsApp row without a
--    wamid would never conflict and every redelivery would be stored and processed again.
--    The parser already skips messages with no id; this makes the database refuse them too.
--    Manual captures have no wamid by design, so the rule applies to WhatsApp rows only.
alter table public.inbound_messages
  add constraint inbound_messages_whatsapp_provider_id_check
  check (channel <> 'whatsapp' or provider_message_id is not null);

-- 2. A processing claim. The webhook's after() run and a staff retry could process the
--    same message at once; the loser hit the payments unique index and overwrote the
--    winner's `processed` result with `duplicate`. processInboundMessage now sets this in
--    one conditional update before it starts and clears it when it finishes. A claim
--    older than five minutes belongs to a run that died and may be taken over.
alter table public.inbound_messages
  add column processing_started_at timestamptz;

comment on column public.inbound_messages.processing_started_at is
  'Set while a run is processing the message; null when idle. See processInboundMessage.';

-- 3. One webhook POST can carry several messages, stored by one multi-row insert. With
--    now() they all shared a created_at, so "earlier failures in this run" could not see a
--    message from the same batch and both got the automatic reply. clock_timestamp() is
--    read per row, in insert order.
alter table public.inbound_messages
  alter column created_at set default clock_timestamp();
