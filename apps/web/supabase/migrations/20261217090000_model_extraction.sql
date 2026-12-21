-- Model extraction: when the paybill regex cannot read a message (other M-Pesa formats,
-- screenshots), an OpenRouter model reads it instead. Off until an admin turns it on.

-- ---------------------------------------------------------------------------
-- Workspace settings: one row per deployment.
-- ---------------------------------------------------------------------------

create table public.workspace_settings (
  id uuid primary key default gen_random_uuid(),
  -- Exactly one row: the unique check on a constant true.
  singleton boolean not null default true unique check (singleton),
  model_extraction_enabled boolean not null default false,
  -- OpenRouter model id, e.g. "provider/model". Chosen from the live model list.
  model_id text check (model_id is null or length(trim(model_id)) > 0),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint workspace_settings_model_required check (
    not model_extraction_enabled or model_id is not null
  )
);

create index workspace_settings_updated_by_idx on public.workspace_settings (updated_by);

insert into public.workspace_settings default values;

create trigger workspace_settings_set_updated_at
before update on public.workspace_settings
for each row execute function private.set_updated_at();

create trigger workspace_settings_audit
after insert or update or delete on public.workspace_settings
for each row execute function private.audit_trigger();

alter table public.workspace_settings enable row level security;
revoke all on table public.workspace_settings from anon, authenticated;
grant select, update on table public.workspace_settings to authenticated;
grant select, insert, update, delete on table public.workspace_settings to service_role;

create policy workspace_settings_select_staff
on public.workspace_settings for select
to authenticated
using ((select private.has_app_access()));

create policy workspace_settings_update_admin
on public.workspace_settings for update
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()) and updated_by = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Model runs: every model call, so the operator can see what it read and what it cost.
-- ---------------------------------------------------------------------------

create table public.model_runs (
  id uuid primary key default gen_random_uuid(),
  inbound_message_id uuid references public.inbound_messages (id) on delete set null,
  model_id text not null,
  input_kind text not null check (input_kind in ('text', 'image')),
  -- ok: valid fields; not_payment: the model says it is not an M-Pesa confirmation;
  -- invalid: answered but the fields failed validation; error: the call itself failed.
  outcome text not null check (outcome in ('ok', 'not_payment', 'invalid', 'error')),
  input_tokens integer,
  output_tokens integer,
  -- USD, from the model's listed per-token prices at the time of the call.
  cost_usd numeric(12, 6),
  latency_ms integer,
  output jsonb,
  error text,
  created_at timestamptz not null default now()
);

create index model_runs_created_at_idx on public.model_runs (created_at desc);
create index model_runs_inbound_message_id_idx on public.model_runs (inbound_message_id);

alter table public.model_runs enable row level security;
revoke all on table public.model_runs from anon, authenticated;
grant select on table public.model_runs to authenticated;
grant select, insert, update, delete on table public.model_runs to service_role;

create policy model_runs_select_staff
on public.model_runs for select
to authenticated
using ((select private.has_app_access()));

-- ---------------------------------------------------------------------------
-- Inbound media: where the downloaded image is kept, so reviewers can see it.
-- ---------------------------------------------------------------------------

alter table public.inbound_messages
  add column media_path text,
  add column media_mime_type text;

alter publication supabase_realtime add table
  public.workspace_settings,
  public.model_runs;
