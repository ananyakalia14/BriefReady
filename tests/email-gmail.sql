-- Phase 3 acceptance tests: per-user Gmail OAuth storage & isolation.
-- Intended ONLY for isolated disposable test databases (never run in production).
\set ON_ERROR_STOP on
begin;

-- 1. Ananya connects her Gmail account
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

do $$
declare
  r jsonb;
begin
  r := public.br_upsert_gmail_account('ananya@gmail.com', 'v1:' || repeat('a', 24) || ':' || repeat('b', 32) || ':' || repeat('c', 32));
  if r->>'email_address' <> 'ananya@gmail.com' or r->>'connection_status' <> 'connected' then
    raise exception 'Ananya Gmail connect failed: %', r;
  end if;
end $$;

-- Plaintext refresh token must be rejected
do $$
declare
  rejected boolean := false;
begin
  begin
    perform public.br_upsert_gmail_account('ananya@gmail.com', 'plaintext-not-encrypted-token');
  exception when others then
    rejected := true;
  end;
  if not rejected then raise exception 'Plaintext token must be rejected!'; end if;
end $$;

-- 2. Raj connects his own Gmail account
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

do $$
declare
  r jsonb;
begin
  r := public.br_upsert_gmail_account('raj@gmail.com', 'v1:' || repeat('d', 24) || ':' || repeat('e', 32) || ':' || repeat('f', 32));
  if r->>'email_address' <> 'raj@gmail.com' then raise exception 'Raj Gmail connect failed'; end if;

  -- Raj's token lookup returns ONLY Raj's email
  r := public.br_get_gmail_token();
  if r->>'email_address' <> 'raj@gmail.com' then raise exception 'Raj read wrong Gmail account!'; end if;

  -- Raj cannot see Ananya's email_accounts row via table SELECT
  if (select count(*) from public.br_email_accounts) <> 1 then raise exception 'Raj saw Ananya email account!'; end if;
end $$;

-- 3. Switch back to Ananya: verify isolation + disconnect clears encrypted token
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

do $$
declare
  r jsonb;
begin
  r := public.br_get_gmail_token();
  if r->>'email_address' <> 'ananya@gmail.com' then raise exception 'Ananya read wrong Gmail account!'; end if;

  if not public.br_mark_gmail_status('disconnected') then raise exception 'Disconnect failed'; end if;

  r := public.br_get_gmail_token();
  if r->>'connection_status' <> 'disconnected' or r->>'encrypted_refresh_token' <> '' then
    raise exception 'Disconnect did not wipe refresh token: %', r;
  end if;
end $$;

-- 4. Verify anon cannot execute any Gmail token RPC
reset role;
set local role anon;
do $$
begin
  if has_function_privilege('anon', 'public.br_upsert_gmail_account(text, text)', 'EXECUTE') then
    raise exception 'anon must not execute br_upsert_gmail_account';
  end if;
  if has_function_privilege('anon', 'public.br_get_gmail_token()', 'EXECUTE') then
    raise exception 'anon must not execute br_get_gmail_token';
  end if;
  if has_function_privilege('anon', 'public.br_mark_gmail_status(text)', 'EXECUTE') then
    raise exception 'anon must not execute br_mark_gmail_status';
  end if;
end $$;

rollback;
