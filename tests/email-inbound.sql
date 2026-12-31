-- Phase 2 acceptance tests: Resend inbound email routing & idempotency.
-- Intended ONLY for isolated disposable test databases (never run in production).
\set ON_ERROR_STOP on
begin;

-- Setup Ananya & Raj conversations with distinct opaque alias tokens
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
insert into public.br_clients (id, name, email) values ('30000000-0000-4000-8000-000000000001', 'Client A', 'shared@example.com');
insert into public.br_conversations (id, client_id, subject, inbound_alias_token, status)
values ('30000000-0000-4000-8000-000000000100', '30000000-0000-4000-8000-000000000001', 'Ananya Thread', repeat('1', 40), 'awaiting_client_reply');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
insert into public.br_clients (id, name, email) values ('30000000-0000-4000-8000-000000000002', 'Client B', 'shared@example.com');
insert into public.br_conversations (id, client_id, subject, inbound_alias_token, status)
values ('30000000-0000-4000-8000-000000000200', '30000000-0000-4000-8000-000000000002', 'Raj Thread', repeat('2', 40), 'awaiting_client_reply');

-- Webhook runs as anon via verified signature in Next.js route
reset role;
set local role anon;

do $$
declare
  r jsonb;
begin
  -- 1. Ananya receives email on her unique alias (even with shared sender email!)
  r := public.br_record_inbound_message(
    repeat('1', 40), 'resend:evt-1', 'shared@example.com', repeat('1', 40) || '@demo.resend.app',
    'Re: Ananya Thread', 'Here are the updated slides.', null, '<msg-1@example.com>', null, null
  );
  if r->>'status' <> 'recorded' then raise exception 'Expected recorded for Ananya, got %', r; end if;

  -- 2. Duplicate webhook must NOT create a duplicate message
  r := public.br_record_inbound_message(
    repeat('1', 40), 'resend:evt-1', 'shared@example.com', repeat('1', 40) || '@demo.resend.app',
    'Re: Ananya Thread', 'Here are the updated slides.', null, '<msg-1@example.com>', null, null
  );
  if r->>'status' <> 'duplicate' then raise exception 'Expected duplicate, got %', r; end if;

  -- 3. Raj receives email on his unique alias
  r := public.br_record_inbound_message(
    repeat('2', 40), 'resend:evt-2', 'shared@example.com', repeat('2', 40) || '@demo.resend.app',
    'Re: Raj Thread', 'Need 3 extra pages.', null, '<msg-2@example.com>', null, null
  );
  if r->>'status' <> 'recorded' then raise exception 'Expected recorded for Raj, got %', r; end if;

  -- 4. Unknown valid-format alias safely rejected (never assigned by sender email!)
  r := public.br_record_inbound_message(
    repeat('f', 40), 'resend:evt-3', 'shared@example.com', repeat('f', 40) || '@demo.resend.app',
    'Unknown', 'Should not route.', null, '<msg-3@example.com>', null, null
  );
  if r->>'status' <> 'unknown_alias' then raise exception 'Expected unknown_alias, got %', r; end if;

  -- 5. Malformed alias rejected
  r := public.br_record_inbound_message(
    'ananya-not-random', 'resend:evt-4', 'shared@example.com', 'ananya-not-random@demo.resend.app',
    'Invalid', 'Should reject.', null, null, null, null
  );
  if r->>'status' <> 'invalid_alias' then raise exception 'Expected invalid_alias, got %', r; end if;
end $$;

-- Verify strict isolation: Ananya sees ONLY her 1 message & 1 event; status updated to client_replied
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
do $$
begin
  if (select count(*) from public.br_messages) <> 1 then raise exception 'Ananya should see exactly 1 message'; end if;
  if (select count(*) from public.br_automation_events where event_type = 'client_email_received') <> 1 then
    raise exception 'Ananya should see exactly 1 client_email_received event (no duplicate)';
  end if;
  if (select status from public.br_conversations where id = '30000000-0000-4000-8000-000000000100') <> 'client_replied' then
    raise exception 'Ananya conversation status did not update to client_replied';
  end if;
  if (select body_text from public.br_messages) <> 'Here are the updated slides.' then
    raise exception 'Ananya received wrong message body';
  end if;
end $$;

-- Verify Raj sees ONLY his 1 message & 1 event
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
do $$
begin
  if (select count(*) from public.br_messages) <> 1 then raise exception 'Raj should see exactly 1 message'; end if;
  if (select body_text from public.br_messages) <> 'Need 3 extra pages.' then
    raise exception 'Raj received wrong message body';
  end if;
  if (select count(*) from public.br_automation_events where event_type = 'client_email_received') <> 1 then
    raise exception 'Raj should see exactly 1 client_email_received event';
  end if;
end $$;

rollback;
