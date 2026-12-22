-- Outpost 0011: read-only admin overview (members, activity, coaches).
-- Admins live in private.admins, which no browser can read or write.
-- Add one in the SQL editor:
--   insert into private.admins (user_id) select id from auth.users where email = '<the email>' on conflict do nothing;
-- Safe to run more than once.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.admins enable row level security;
revoke all on private.admins from public, anon, authenticated;

create or replace function public.am_i_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.admins where user_id = auth.uid());
$$;
revoke all on function public.am_i_admin() from public, anon;
grant execute on function public.am_i_admin() to authenticated;

create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not exists (select 1 from private.admins where user_id = auth.uid()) then
    raise exception 'Admins only.';
  end if;

  with
  game_stats as (
    select user_id, count(*) as games, max(created_at) as last_game
    from public.games group by user_id
  ),
  data_stats as (
    select user_id, max(updated_at) as last_data
    from public.user_data group by user_id
  ),
  members as (
    select
      p.id,
      p.display_name,
      p.role,
      p.coach_id,
      c.display_name as coach_name,
      u.email,
      p.created_at,
      round(((r.value -> 'bots' ->> 'r'))::numeric) as bot_rating,
      round(((r.value -> 'puzzles' ->> 'r'))::numeric) as puzzle_rating,
      coalesce((ps.value ->> 'solved')::int, 0) as puzzles_solved,
      coalesce(g.games, 0) as games,
      nullif(greatest(
        coalesce(u.last_sign_in_at, '-infinity'),
        coalesce(g.last_game, '-infinity'),
        coalesce(d.last_data, '-infinity')
      ), '-infinity') as last_active
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.profiles c on c.id = p.coach_id
    left join game_stats g on g.user_id = p.id
    left join data_stats d on d.user_id = p.id
    left join public.user_data r on r.user_id = p.id and r.key = 'ratings'
    left join public.user_data ps on ps.user_id = p.id and ps.key = 'puzzleStats'
  ),
  days as (
    select generate_series((now() at time zone 'utc')::date - 29, (now() at time zone 'utc')::date, interval '1 day')::date as day
  ),
  activity as (
    select user_id, (created_at at time zone 'utc')::date as day from public.games
    union
    select user_id, (updated_at at time zone 'utc')::date from public.user_data
    union
    select id, (last_sign_in_at at time zone 'utc')::date from auth.users where last_sign_in_at is not null
  )
  select jsonb_build_object(
    'now', now(),
    'totals', (
      select jsonb_build_object(
        'users', count(*),
        'students', count(*) filter (where role = 'student'),
        'coaches', count(*) filter (where role = 'coach'),
        'new7', count(*) filter (where created_at > now() - interval '7 days'),
        'new30', count(*) filter (where created_at > now() - interval '30 days'),
        'active1', count(*) filter (where last_active > now() - interval '1 day'),
        'active7', count(*) filter (where last_active > now() - interval '7 days'),
        'active30', count(*) filter (where last_active > now() - interval '30 days'),
        'games', (select count(*) from public.games),
        'games7', (select count(*) from public.games where created_at > now() - interval '7 days'),
        'puzzles', coalesce(sum(puzzles_solved), 0),
        'lessons', (select count(*) from public.lessons)
      )
      from members
    ),
    'daily', (
      select jsonb_agg(jsonb_build_object(
        'day', d.day,
        'signups', (select count(*) from public.profiles p where (p.created_at at time zone 'utc')::date = d.day),
        'active', (select count(distinct a.user_id) from activity a where a.day = d.day),
        'games', (select count(*) from public.games g where (g.created_at at time zone 'utc')::date = d.day)
      ) order by d.day)
      from days d
    ),
    'members', (
      select coalesce(jsonb_agg(to_jsonb(m) order by m.last_active desc nulls last), '[]'::jsonb) from members m
    ),
    'coaches', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id,
        'name', c.display_name,
        'students', (select count(*) from members s where s.coach_id = c.id),
        'active7', (select count(*) from members s where s.coach_id = c.id and s.last_active > now() - interval '7 days'),
        'lessons', (select count(*) from public.lessons l where l.coach_id = c.id),
        'lessons30', (select count(*) from public.lessons l where l.coach_id = c.id and l.scheduled_at > now() - interval '30 days')
      ) order by c.display_name), '[]'::jsonb)
      from members c where c.role = 'coach'
    )
  ) into result;

  return result;
end;
$$;
revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;
