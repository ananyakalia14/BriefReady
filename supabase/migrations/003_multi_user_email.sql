-- Phase 1: Multi-user ownership, email account metadata, clients, conversations,
-- messages, outbox, automation settings, and audit events.
-- Reuses Supabase auth.users(id) and public.br_projects(id). Zero paid infrastructure.

create table if not exists public.br_email_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  provider text not null check (provider in ('gmail')),
  email_address text not null check (length(email_address) between 3 and 254),
  encrypted_refresh_token text not null default '',
  connection_status text not null default 'disconnected' check (connection_status in ('connected', 'needs_reauth', 'disconnected')),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, provider)
);

create table if not exists public.br_clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  email text not null check (length(trim(email)) between 3 and 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  created_at timestamptz not null default now()
);

create unique index if not exists br_clients_owner_email_idx
  on public.br_clients (owner_id, lower(email));

create table if not exists public.br_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null references public.br_clients(id) on delete cascade,
  project_id uuid references public.br_projects(id) on delete set null,
  subject text not null check (length(trim(subject)) between 1 and 240),
  inbound_alias_token text not null unique check (inbound_alias_token ~ '^[a-f0-9]{32,64}$'),
  status text not null default 'new_inquiry' check (
    status in (
      'new_inquiry',
      'questionnaire_prepared',
      'awaiting_approval',
      'questionnaire_sent',
      'awaiting_client_reply',
      'client_replied',
      'in_progress',
      'completed',
      'archived'
    )
  ),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.br_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.br_conversations(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound')),
  sender_email text not null check (length(sender_email) between 3 and 254),
  recipient_email text not null check (length(recipient_email) between 3 and 254),
  subject text not null default '',
  body_text text not null default '',
  body_html text,
  provider_message_id text,
  idempotency_key text unique,
  in_reply_to text,
  references_header text,
  delivery_status text not null default 'pending' check (
    delivery_status in ('pending', 'queued', 'sent', 'received', 'failed', 'retryable_failed')
  ),
  created_at timestamptz not null default now()
);

create table if not exists public.br_email_outbox (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.br_conversations(id) on delete cascade,
  message_id uuid references public.br_messages(id) on delete set null,
  idempotency_key text not null unique,
  status text not null default 'pending' check (status in ('pending', 'sent', 'retryable_failed', 'failed')),
  attempts integer not null default 0 check (attempts >= 0 and attempts <= 10),
  last_error text,
  next_retry_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.br_automation_settings (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  auto_generate_questionnaire boolean not null default true,
  auto_send_enabled boolean not null default false,
  require_approval boolean not null default true,
  default_template text not null default 'new_project' check (
    default_template in ('new_project', 'presentation_modification', 'website_change', 'scope_clarification', 'content_revision')
  ),
  response_delay_minutes integer not null default 0 check (response_delay_minutes >= 0 and response_delay_minutes <= 1440),
  updated_at timestamptz not null default now()
);

create table if not exists public.br_automation_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  conversation_id uuid references public.br_conversations(id) on delete cascade,
  event_type text not null check (length(trim(event_type)) between 1 and 80),
  event_status text not null check (event_status in ('info', 'ok', 'skipped', 'warning', 'error')),
  error_message text,
  metadata jsonb not null default '{}' check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

-- Updated-at trigger helper
create or replace function briefready_private.br_touch_updated_at()
returns trigger
language plpgsql
set search_path=''
as $$
begin
  new.updated_at = now();
  return new;
end
$$;

drop trigger if exists br_email_accounts_touch on public.br_email_accounts;
create trigger br_email_accounts_touch
  before update on public.br_email_accounts
  for each row execute function briefready_private.br_touch_updated_at();

drop trigger if exists br_email_outbox_touch on public.br_email_outbox;
create trigger br_email_outbox_touch
  before update on public.br_email_outbox
  for each row execute function briefready_private.br_touch_updated_at();

drop trigger if exists br_automation_settings_touch on public.br_automation_settings;
create trigger br_automation_settings_touch
  before update on public.br_automation_settings
  for each row execute function briefready_private.br_touch_updated_at();

-- Defense-in-depth cross-table ownership verification triggers
create or replace function briefready_private.br_verify_conversation_owner()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  if not exists (
    select 1 from public.br_clients c
    where c.id = new.client_id and c.owner_id = new.owner_id
  ) then
    raise exception 'Client does not belong to conversation owner';
  end if;
  if new.project_id is not null and not exists (
    select 1 from public.br_projects p
    where p.id = new.project_id and p.owner_id = new.owner_id
  ) then
    raise exception 'Project does not belong to conversation owner';
  end if;
  if tg_op = 'UPDATE' and (new.owner_id <> old.owner_id or new.inbound_alias_token <> old.inbound_alias_token) then
    raise exception 'Conversation owner and inbound alias are immutable';
  end if;
  return new;
end
$$;

drop trigger if exists br_conversations_verify_owner on public.br_conversations;
create trigger br_conversations_verify_owner
  before insert or update on public.br_conversations
  for each row execute function briefready_private.br_verify_conversation_owner();

create or replace function briefready_private.br_verify_message_owner()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  if not exists (
    select 1 from public.br_conversations conv
    where conv.id = new.conversation_id and conv.owner_id = new.owner_id
  ) then
    raise exception 'Conversation does not belong to message owner';
  end if;
  return new;
end
$$;

drop trigger if exists br_messages_verify_owner on public.br_messages;
create trigger br_messages_verify_owner
  before insert or update on public.br_messages
  for each row execute function briefready_private.br_verify_message_owner();

-- Enable RLS on every new table
alter table public.br_email_accounts enable row level security;
alter table public.br_clients enable row level security;
alter table public.br_conversations enable row level security;
alter table public.br_messages enable row level security;
alter table public.br_email_outbox enable row level security;
alter table public.br_automation_settings enable row level security;
alter table public.br_automation_events enable row level security;

-- Owner-scoped RLS policies
drop policy if exists "owner only email accounts" on public.br_email_accounts;
create policy "owner only email accounts" on public.br_email_accounts
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "owner only clients" on public.br_clients;
create policy "owner only clients" on public.br_clients
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "owner only conversations" on public.br_conversations;
create policy "owner only conversations" on public.br_conversations
  for all to authenticated
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and exists (select 1 from public.br_clients c where c.id = client_id and c.owner_id = auth.uid())
    and (project_id is null or exists (select 1 from public.br_projects p where p.id = project_id and p.owner_id = auth.uid()))
  );

drop policy if exists "owner only messages" on public.br_messages;
create policy "owner only messages" on public.br_messages
  for all to authenticated
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and exists (select 1 from public.br_conversations conv where conv.id = conversation_id and conv.owner_id = auth.uid())
  );

drop policy if exists "owner only outbox" on public.br_email_outbox;
create policy "owner only outbox" on public.br_email_outbox
  for all to authenticated
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and exists (select 1 from public.br_conversations conv where conv.id = conversation_id and conv.owner_id = auth.uid())
  );

drop policy if exists "owner only automation settings" on public.br_automation_settings;
create policy "owner only automation settings" on public.br_automation_settings
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "owner only automation events" on public.br_automation_events;
create policy "owner only automation events" on public.br_automation_events
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- Lock down grants: zero public/anon access; hide encrypted_refresh_token from authenticated role!
revoke all on
  public.br_email_accounts,
  public.br_clients,
  public.br_conversations,
  public.br_messages,
  public.br_email_outbox,
  public.br_automation_settings,
  public.br_automation_events
from public, anon, authenticated;

grant select (id, owner_id, provider, email_address, connection_status, last_synced_at, created_at, updated_at),
      delete
on public.br_email_accounts to authenticated;

grant select, insert, update, delete on public.br_clients to authenticated;
grant select, insert, update, delete on public.br_conversations to authenticated;
grant select, insert, update, delete on public.br_messages to authenticated;
grant select, insert, update on public.br_email_outbox to authenticated;
grant select, insert, update on public.br_automation_settings to authenticated;
grant select, insert on public.br_automation_events to authenticated;

-- Indexes for fast owner-scoped queries and inbound alias lookup
create index if not exists br_email_accounts_owner_idx on public.br_email_accounts(owner_id);
create index if not exists br_clients_owner_idx on public.br_clients(owner_id);
create index if not exists br_conversations_owner_idx on public.br_conversations(owner_id, last_message_at desc);
create index if not exists br_conversations_client_idx on public.br_conversations(client_id);
create index if not exists br_conversations_project_idx on public.br_conversations(project_id);
create index if not exists br_messages_conversation_idx on public.br_messages(conversation_id, created_at asc);
create index if not exists br_messages_owner_idx on public.br_messages(owner_id);
create index if not exists br_outbox_owner_status_idx on public.br_email_outbox(owner_id, status, next_retry_at);
create index if not exists br_automation_events_owner_idx on public.br_automation_events(owner_id, created_at desc);
