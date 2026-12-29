\set ON_ERROR_STOP on
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into public.br_projects(id,title,original) values('10000000-0000-4000-8000-000000000003','Test','Need a website quickly');
insert into public.br_reply_links(project_id,token_hash,questions,expires_at) values('10000000-0000-4000-8000-000000000003',encode(sha256(convert_to(repeat('a',64),'UTF8')),'hex'),'[{"id":"deadline","text":"When?"}]',now()+interval '1 day');
insert into public.br_reply_links(project_id,token_hash,questions,expires_at) values('10000000-0000-4000-8000-000000000003',encode(sha256(convert_to(repeat('b',64),'UTF8')),'hex'),'[{"id":"deadline","text":"When?"}]',now()+interval '1 millisecond');
reset role;
update public.br_reply_links set expires_at=now()-interval '1 day' where token_hash=encode(sha256(convert_to(repeat('b',64),'UTF8')),'hex');
set local role authenticated;
do $$ begin if (select count(*) from public.br_projects)<>1 then raise exception 'owner read failed'; end if; if not public.br_take_analysis_slot() then raise exception 'rate slot failed'; end if; end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin if (select count(*) from public.br_projects)<>0 then raise exception 'cross-owner read'; end if; if (select count(*) from public.br_reply_links)<>0 then raise exception 'cross-owner reply read'; end if;end $$;
reset role;
set local role anon;
do $$ begin
 if has_table_privilege('public.br_projects','select') then raise exception 'anon projects grant';end if;
 if public.br_get_reply(repeat('b',64)) is not null then raise exception 'expired link returned';end if;
 if public.br_get_reply(repeat('c',64)) is not null then raise exception 'invalid link returned';end if;
 if public.br_get_reply(repeat('a',64)) is null then raise exception 'valid link missing';end if;
 if public.br_submit_reply(repeat('a',64),'{"other":"bad"}') then raise exception 'invalid answer accepted';end if;
 if not public.br_submit_reply(repeat('a',64),'{"deadline":"Friday"}') then raise exception 'valid reply failed';end if;
 if public.br_get_reply(repeat('a',64)) is not null or public.br_submit_reply(repeat('a',64),'{"deadline":"Monday"}') then raise exception 'reused link';end if;
end $$;
rollback;
