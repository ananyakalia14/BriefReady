-- Phase 1 acceptance tests: multi-user ownership & strict data isolation.
-- Intended ONLY for isolated disposable test databases (never run in production).
\set ON_ERROR_STOP on
begin;

-- Ananya = 10000000-0000-4000-8000-000000000001
-- Raj    = 10000000-0000-4000-8000-000000000002

-- 1. Ananya creates Client A, Project A, Conversation A, Message A, Automation settings
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

insert into public.br_clients (id, name, email)
values ('20000000-0000-4000-8000-000000000001', 'Client A', 'clienta@example.com');

insert into public.br_projects (id, title, original)
values ('20000000-0000-4000-8000-000000000010', 'Ananya Project', 'Need a website with clear deliverables.');

insert into public.br_conversations (id, client_id, project_id, subject, inbound_alias_token)
values (
  '20000000-0000-4000-8000-000000000100',
  '20000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000010',
  'Presentation Modifications',
  repeat('a', 40)
);

insert into public.br_messages (id, conversation_id, direction, sender_email, recipient_email, subject, body_text, delivery_status)
values (
  '20000000-0000-4000-8000-000000001000',
  '20000000-0000-4000-8000-000000000100',
  'inbound',
  'clienta@example.com',
  'ananya@example.com',
  'Presentation Modifications',
  'Please update slide 4.',
  'received'
);

insert into public.br_automation_settings (auto_generate_questionnaire, auto_send_enabled, require_approval)
values (true, false, true);

-- Verify Ananya can read her own Client A, Conversation A, Message A
do $$
begin
  if (select count(*) from public.br_clients) <> 1 then raise exception 'Ananya should see Client A'; end if;
  if (select count(*) from public.br_conversations) <> 1 then raise exception 'Ananya should see Conversation A'; end if;
  if (select count(*) from public.br_messages) <> 1 then raise exception 'Ananya should see Message A'; end if;
end $$;

-- 2. Raj logs in: must NOT see, update, delete, or link against Ananya's records
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);

do $$
begin
  if (select count(*) from public.br_clients) <> 0 then raise exception 'Raj leaked Ananya clients'; end if;
  if (select count(*) from public.br_conversations) <> 0 then raise exception 'Raj leaked Ananya conversations'; end if;
  if (select count(*) from public.br_messages) <> 0 then raise exception 'Raj leaked Ananya messages'; end if;
  if (select count(*) from public.br_automation_settings) <> 0 then raise exception 'Raj leaked Ananya automation settings'; end if;
end $$;

-- Raj cannot update or delete Ananya's client or conversation
update public.br_clients set name = 'Hacked' where id = '20000000-0000-4000-8000-000000000001';
delete from public.br_conversations where id = '20000000-0000-4000-8000-000000000100';

-- Raj cannot create a conversation referencing Ananya's client
do $$
declare
  blocked boolean := false;
begin
  begin
    insert into public.br_conversations (client_id, subject, inbound_alias_token)
    values ('20000000-0000-4000-8000-000000000001', 'Hijacked', repeat('c', 40));
  exception when others then
    blocked := true;
  end;
  if not blocked then raise exception 'Raj created conversation with Ananya client!'; end if;
end $$;

-- Raj cannot insert a message into Ananya's conversation
do $$
declare
  blocked boolean := false;
begin
  begin
    insert into public.br_messages (conversation_id, direction, sender_email, recipient_email, subject, body_text, delivery_status)
    values ('20000000-0000-4000-8000-000000000100', 'outbound', 'raj@example.com', 'clienta@example.com', 'Spoof', 'Hi', 'sent');
  exception when others then
    blocked := true;
  end;
  if not blocked then raise exception 'Raj inserted message into Ananya conversation!'; end if;
end $$;

-- Raj creates his own Client B & Conversation B
insert into public.br_clients (id, name, email)
values ('20000000-0000-4000-8000-000000000002', 'Client B', 'clientb@example.com');

insert into public.br_conversations (id, client_id, subject, inbound_alias_token)
values ('20000000-0000-4000-8000-000000000200', '20000000-0000-4000-8000-000000000002', 'Raj Project', repeat('b', 40));

-- 3. Switch back to Ananya: verify Client A intact AND she cannot see Raj's Client B or Conversation B
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

do $$
begin
  if (select name from public.br_clients where id = '20000000-0000-4000-8000-000000000001') <> 'Client A' then
    raise exception 'Ananya client was altered by Raj!';
  end if;
  if (select count(*) from public.br_clients) <> 1 then raise exception 'Ananya saw Raj client!'; end if;
  if (select count(*) from public.br_conversations) <> 1 then raise exception 'Ananya saw Raj conversation!'; end if;
  if (select count(*) from public.br_conversations where id = '20000000-0000-4000-8000-000000000200') <> 0 then
    raise exception 'Ananya accessed Raj conversation by id!';
  end if;
end $$;

-- 4. Verify encrypted_refresh_token column is NOT selectable by authenticated role
do $$
begin
  if has_column_privilege('authenticated', 'public.br_email_accounts', 'encrypted_refresh_token', 'SELECT') then
    raise exception 'authenticated must not read encrypted_refresh_token!';
  end if;
end $$;

-- 5. Verify anon role has zero access to all Phase 1 tables
reset role;
set local role anon;
do $$
begin
  if has_table_privilege('public.br_email_accounts', 'select') then raise exception 'anon email_accounts grant'; end if;
  if has_table_privilege('public.br_clients', 'select') then raise exception 'anon clients grant'; end if;
  if has_table_privilege('public.br_conversations', 'select') then raise exception 'anon conversations grant'; end if;
  if has_table_privilege('public.br_messages', 'select') then raise exception 'anon messages grant'; end if;
  if has_table_privilege('public.br_email_outbox', 'select') then raise exception 'anon outbox grant'; end if;
  if has_table_privilege('public.br_automation_settings', 'select') then raise exception 'anon settings grant'; end if;
  if has_table_privilege('public.br_automation_events', 'select') then raise exception 'anon events grant'; end if;
end $$;

rollback;
