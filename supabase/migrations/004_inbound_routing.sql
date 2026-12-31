-- Phase 2: Idempotent, alias-scoped inbound email routing RPCs.
-- Follows the existing briefready_private SECURITY DEFINER pattern (no service-role key).

create or replace function briefready_private.br_record_inbound_message(
  p_alias_token text,
  p_idempotency_key text,
  p_sender_email text,
  p_recipient_email text,
  p_subject text,
  p_body_text text,
  p_body_html text default null,
  p_provider_message_id text default null,
  p_in_reply_to text default null,
  p_references_header text default null
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_conv public.br_conversations%rowtype;
  v_msg_id uuid;
  v_clean_sender text := lower(trim(coalesce(p_sender_email, '')));
  v_clean_recipient text := lower(trim(coalesce(p_recipient_email, '')));
  v_clean_idem text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_clean_subject text := left(coalesce(p_subject, ''), 240);
  v_clean_text text := left(coalesce(p_body_text, ''), 100000);
  v_clean_html text := case when p_body_html is null then null else left(p_body_html, 200000) end;
begin
  -- Strict opaque token validation (never match by sender email)
  if p_alias_token is null or p_alias_token !~ '^[a-f0-9]{32,64}$' then
    return jsonb_build_object('status', 'invalid_alias');
  end if;

  if length(v_clean_sender) < 3 or length(v_clean_sender) > 254 or v_clean_sender !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return jsonb_build_object('status', 'invalid_sender');
  end if;

  if v_clean_idem is not null and exists (
    select 1 from public.br_messages m where m.idempotency_key = v_clean_idem
  ) then
    return jsonb_build_object('status', 'duplicate');
  end if;

  select * into v_conv
  from public.br_conversations
  where inbound_alias_token = p_alias_token
  for update;

  if not found then
    return jsonb_build_object('status', 'unknown_alias');
  end if;

  insert into public.br_messages (
    conversation_id,
    owner_id,
    direction,
    sender_email,
    recipient_email,
    subject,
    body_text,
    body_html,
    provider_message_id,
    idempotency_key,
    in_reply_to,
    references_header,
    delivery_status
  )
  values (
    v_conv.id,
    v_conv.owner_id,
    'inbound',
    v_clean_sender,
    case when length(v_clean_recipient) between 3 and 254 then v_clean_recipient else 'inbound@resend.app' end,
    v_clean_subject,
    v_clean_text,
    v_clean_html,
    nullif(left(trim(coalesce(p_provider_message_id, '')), 255), ''),
    v_clean_idem,
    nullif(left(trim(coalesce(p_in_reply_to, '')), 500), ''),
    nullif(left(trim(coalesce(p_references_header, '')), 2000), ''),
    'received'
  )
  on conflict (idempotency_key) do nothing
  returning id into v_msg_id;

  if v_msg_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  update public.br_conversations
  set
    last_message_at = now(),
    status = case
      when status in ('completed', 'archived') then status
      else 'client_replied'
    end
  where id = v_conv.id;

  insert into public.br_automation_events (
    owner_id,
    conversation_id,
    event_type,
    event_status,
    metadata
  )
  values (
    v_conv.owner_id,
    v_conv.id,
    'client_email_received',
    'info',
    jsonb_build_object('message_id', v_msg_id, 'provider_message_id', coalesce(p_provider_message_id, ''))
  );

  -- Non-disclosing minimal status payload (no owner email/details leaked)
  return jsonb_build_object('status', 'recorded', 'message_id', v_msg_id, 'conversation_id', v_conv.id);
end
$$;

revoke all on function briefready_private.br_record_inbound_message(
  text, text, text, text, text, text, text, text, text, text
) from public, anon, authenticated;

grant execute on function briefready_private.br_record_inbound_message(
  text, text, text, text, text, text, text, text, text, text
) to anon, authenticated;

create or replace function public.br_record_inbound_message(
  p_alias_token text,
  p_idempotency_key text,
  p_sender_email text,
  p_recipient_email text,
  p_subject text,
  p_body_text text,
  p_body_html text default null,
  p_provider_message_id text default null,
  p_in_reply_to text default null,
  p_references_header text default null
)
returns jsonb
language sql
security invoker
set search_path=''
as $$
  select briefready_private.br_record_inbound_message(
    p_alias_token,
    p_idempotency_key,
    p_sender_email,
    p_recipient_email,
    p_subject,
    p_body_text,
    p_body_html,
    p_provider_message_id,
    p_in_reply_to,
    p_references_header
  )
$$;

revoke all on function public.br_record_inbound_message(
  text, text, text, text, text, text, text, text, text, text
) from public, anon, authenticated;

grant execute on function public.br_record_inbound_message(
  text, text, text, text, text, text, text, text, text, text
) to anon, authenticated;
