-- Optional migration: raise per-user daily AI analysis limit from 20 to 60
-- so evaluators testing analyze + reply evaluation + plan generation do not
-- hit an early rate limit. Safe to run on top of 001_briefready.sql.
create or replace function briefready_private.br_take_analysis_slot()
returns boolean
language plpgsql
security definer
set search_path=''
as $$
declare
  n integer;
  u uuid := auth.uid();
begin
  if u is null then
    return false;
  end if;
  insert into briefready_private.br_analysis_slots as slot(owner_id, day, count)
  values (u, current_date, 1)
  on conflict (owner_id, day)
  do update set count = slot.count + 1
  where slot.count < 60
  returning count into n;
  return n is not null;
end
$$;
