create extension if not exists pgcrypto with schema extensions;
-- Dedicated BriefReady namespace and owner-scoped API tables. Existing app tables and auth roles remain unchanged.
create schema briefready_private;
revoke all on schema briefready_private from public;
grant usage on schema briefready_private to anon,authenticated;
create table public.br_projects (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null check(length(title) between 1 and 160), client_name text not null default '', client_email text not null default '',
 original text not null check(length(original) between 10 and 12000),
 points jsonb not null default '[]' check(jsonb_typeof(points)='array'), questions jsonb not null default '[]' check(jsonb_typeof(questions)='array' and jsonb_array_length(questions)<=20), brief text not null default '', mode text not null default 'draft',
 version integer not null default 1, updated_at timestamptz not null default now()
);
create table public.br_reply_links (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.br_projects(id) on delete cascade,
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'), questions jsonb not null check(jsonb_typeof(questions)='array' and jsonb_array_length(questions) between 1 and 20),
 expires_at timestamptz not null, used_at timestamptz, answers jsonb
);
create table briefready_private.br_analysis_slots (owner_id uuid not null references auth.users(id) on delete cascade, day date not null, count integer not null default 0, primary key(owner_id,day));
alter table public.br_projects enable row level security;
alter table public.br_reply_links enable row level security;
alter table briefready_private.br_analysis_slots enable row level security;
create policy "owner only" on public.br_projects for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy "owner read replies" on public.br_reply_links for select to authenticated using(exists(select 1 from public.br_projects p where p.id=project_id and p.owner_id=auth.uid()));
create policy "owner create links" on public.br_reply_links for insert to authenticated with check(exists(select 1 from public.br_projects p where p.id=project_id and p.owner_id=auth.uid()) and used_at is null and answers is null and expires_at between now() and now()+interval '14 days 1 minute');
revoke all on public.br_projects,public.br_reply_links from public,anon,authenticated;
grant select,insert,update,delete on public.br_projects to authenticated;
grant select,insert on public.br_reply_links to authenticated;
revoke all on briefready_private.br_analysis_slots from public,anon,authenticated;
revoke update,delete on public.br_reply_links from authenticated;
create or replace function public.br_protect_original() returns trigger language plpgsql set search_path='' as $$ begin if new.original<>old.original or new.owner_id<>old.owner_id or new.id<>old.id then raise exception 'Original request is immutable'; end if; if new.version<>old.version+1 then raise exception 'Version conflict'; end if; new.updated_at=now(); return new; end $$;
create trigger br_protect_original before update on public.br_projects for each row execute function public.br_protect_original();
create or replace function briefready_private.br_get_reply(p_token text) returns jsonb language sql security definer set search_path='' stable as $$ select jsonb_build_object('questions',l.questions,'expiresAt',l.expires_at) from public.br_reply_links l where p_token ~ '^[a-f0-9]{64}$' and l.token_hash=encode(extensions.digest(p_token,'sha256'),'hex') and used_at is null and expires_at>now() $$;
create or replace function briefready_private.br_submit_reply(p_token text,p_answers jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare l public.br_reply_links%rowtype; q jsonb; k text; begin
 select * into l from public.br_reply_links where p_token ~ '^[a-f0-9]{64}$' and token_hash=encode(extensions.digest(p_token,'sha256'),'hex') and used_at is null and expires_at>now() for update;
 if not found or jsonb_typeof(p_answers) is distinct from 'object' then return false; end if;
 if jsonb_array_length(l.questions)>20 then return false; end if;
 for k in select jsonb_object_keys(p_answers) loop if not exists(select 1 from jsonb_array_elements(l.questions) x where x->>'id'=k) then return false; end if; end loop;
 for q in select value from jsonb_array_elements(l.questions) loop
 if jsonb_typeof(p_answers->(q->>'id')) is distinct from 'string' or length(trim(coalesce(p_answers->>(q->>'id'),''))) not between 1 and 3000 then return false; end if; end loop;
 update public.br_reply_links set answers=p_answers,used_at=now() where id=l.id; return true; end $$;
create or replace function briefready_private.br_take_analysis_slot() returns boolean language plpgsql security definer set search_path='' as $$
declare n integer; u uuid:=auth.uid(); begin if u is null then return false; end if;
 insert into briefready_private.br_analysis_slots as slot(owner_id,day,count) values(u,current_date,1) on conflict(owner_id,day) do update set count=slot.count+1 where slot.count<20 returning count into n;return n is not null; end $$;
revoke all on function briefready_private.br_get_reply(text),briefready_private.br_submit_reply(text,jsonb),briefready_private.br_take_analysis_slot() from public,anon,authenticated;
grant execute on function briefready_private.br_get_reply(text),briefready_private.br_submit_reply(text,jsonb) to anon,authenticated;
grant execute on function briefready_private.br_take_analysis_slot() to authenticated;
create function public.br_get_reply(p_token text) returns jsonb language sql security invoker set search_path='' stable as $$select briefready_private.br_get_reply(p_token)$$;
create function public.br_submit_reply(p_token text,p_answers jsonb) returns boolean language sql security invoker set search_path='' as $$select briefready_private.br_submit_reply(p_token,p_answers)$$;
create function public.br_take_analysis_slot() returns boolean language sql security invoker set search_path='' as $$select briefready_private.br_take_analysis_slot()$$;
revoke all on function public.br_get_reply(text),public.br_submit_reply(text,jsonb),public.br_take_analysis_slot() from public,anon,authenticated;
grant execute on function public.br_get_reply(text),public.br_submit_reply(text,jsonb) to anon,authenticated;
grant execute on function public.br_take_analysis_slot() to authenticated;
create index br_projects_owner_idx on public.br_projects(owner_id);
create index br_reply_links_project_idx on public.br_reply_links(project_id);
