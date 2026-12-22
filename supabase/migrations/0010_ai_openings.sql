-- Outpost 0010: daily limit for the AI opening study guide. Safe to run more than once.

create or replace function public.use_ai(kind text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim integer := case kind when 'review' then 30 when 'lesson_plan' then 15 when 'opening' then 20 else 0 end;
  used integer;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if lim = 0 then raise exception 'Unknown AI feature'; end if;
  insert into public.ai_usage (user_id, day, kind, n) values (auth.uid(), current_date, use_ai.kind, 1)
  on conflict on constraint ai_usage_pkey do update set n = public.ai_usage.n + 1
  returning n into used;
  if used > lim then
    raise exception 'You''ve used today''s % AI %s. It resets tomorrow.', lim,
      case kind when 'review' then 'review' when 'opening' then 'opening guide' else 'lesson plan' end
      using errcode = 'P0429';
  end if;
  return lim - used;
end;
$$;
revoke all on function public.use_ai(text) from public, anon;
grant execute on function public.use_ai(text) to authenticated;
