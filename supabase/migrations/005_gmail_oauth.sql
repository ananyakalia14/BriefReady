-- Phase 3: Secure per-user Gmail OAuth connection RPCs.
-- encrypted_refresh_token remains hidden from authenticated SELECT grants (see 003_multi_user_email.sql).
-- All RPCs bind strictly to auth.uid() and revoke anon/public execution.

create or replace function briefready_private.br_upsert_gmail_account(
  p_email_address text,
  p_encrypted_refresh_token text
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(trim(coalesce(p_email_address, '')));
  v_enc text := trim(coalesce(p_encrypted_refresh_token, ''));
begin
  if v_uid is null then
    raise exception 'Unauthorized';
  end if;
  if length(v_email) < 3 or length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Invalid email address';
  end if;
  if v_enc not like 'v1:%' or length(v_enc) < 40 then
    raise exception 'Refresh token must be encrypted before storage';
  end if;

  insert into public.br_email_accounts (
    owner_id,
    provider,
    email_address,
    encrypted_refresh_token,
    connection_status,
    last_synced_at
  )
  values (
    v_uid,
    'gmail',
    v_email,
    v_enc,
    'connected',
    now()
  )
  on conflict (owner_id, provider)
  do update set
    email_address = excluded.email_address,
    encrypted_refresh_token = excluded.encrypted_refresh_token,
    connection_status = 'connected',
    last_synced_at = now(),
    updated_at = now();

  return jsonb_build_object(
    'provider', 'gmail',
    'email_address', v_email,
    'connection_status', 'connected'
  );
end
$$;

create or replace function briefready_private.br_get_gmail_token()
returns jsonb
language sql
security definer
set search_path=''
stable
as $$
  select jsonb_build_object(
    'email_address', a.email_address,
    'encrypted_refresh_token', a.encrypted_refresh_token,
    'connection_status', a.connection_status
  )
  from public.br_email_accounts a
  where a.owner_id = auth.uid()
    and a.provider = 'gmail'
  limit 1
$$;

create or replace function briefready_private.br_mark_gmail_status(
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path=''
as $$
declare
  v_uid uuid := auth.uid();
  v_rows integer;
begin
  if v_uid is null then
    return false;
  end if;
  if p_status not in ('connected', 'needs_reauth', 'disconnected') then
    raise exception 'Invalid connection status';
  end if;

  update public.br_email_accounts
  set
    connection_status = p_status,
    encrypted_refresh_token = case when p_status = 'disconnected' then '' else encrypted_refresh_token end,
    last_synced_at = case when p_status = 'connected' then now() else last_synced_at end,
    updated_at = now()
  where owner_id = v_uid
    and provider = 'gmail';

  get diagnostics v_rows = row_count;
  return v_rows > 0;
end
$$;

revoke all on function
  briefready_private.br_upsert_gmail_account(text, text),
  briefready_private.br_get_gmail_token(),
  briefready_private.br_mark_gmail_status(text)
from public, anon, authenticated;

grant execute on function
  briefready_private.br_upsert_gmail_account(text, text),
  briefready_private.br_get_gmail_token(),
  briefready_private.br_mark_gmail_status(text)
to authenticated;

create or replace function public.br_upsert_gmail_account(
  p_email_address text,
  p_encrypted_refresh_token text
)
returns jsonb
language sql
security invoker
set search_path=''
as $$
  select briefready_private.br_upsert_gmail_account(p_email_address, p_encrypted_refresh_token)
$$;

create or replace function public.br_get_gmail_token()
returns jsonb
language sql
security invoker
set search_path=''
stable
as $$
  select briefready_private.br_get_gmail_token()
$$;

create or replace function public.br_mark_gmail_status(
  p_status text
)
returns boolean
language sql
security invoker
set search_path=''
as $$
  select briefready_private.br_mark_gmail_status(p_status)
$$;

revoke all on function
  public.br_upsert_gmail_account(text, text),
  public.br_get_gmail_token(),
  public.br_mark_gmail_status(text)
from public, anon, authenticated;

grant execute on function
  public.br_upsert_gmail_account(text, text),
  public.br_get_gmail_token(),
  public.br_mark_gmail_status(text)
to authenticated;
