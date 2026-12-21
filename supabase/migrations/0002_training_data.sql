-- Outpost: training data (progress, games), coach assignments, leagues, live games.
-- Run after 0001: SQL Editor → New query → paste → Run.

-- ───────────────────────── groups ─────────────────────────
-- A "group" is a coach plus their students.

create or replace function public.my_group_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select id, role, coach_id from public.profiles where id = auth.uid()),
       head as (select case when role = 'coach' then id else coach_id end as coach from me)
  select p.id from public.profiles p, head
  where head.coach is not null and (p.id = head.coach or p.coach_id = head.coach)
  union
  select auth.uid();
$$;

create or replace function public.is_my_student(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = uid and coach_id = auth.uid());
$$;

-- Group members can see each other's names (for leagues and live games).
drop policy if exists "group members read each other" on public.profiles;
create policy "group members read each other" on public.profiles
  for select to authenticated using (id in (select public.my_group_ids()));

-- Ratings are kept by the app.
grant update (display_name, rating) on public.profiles to authenticated;

-- ───────────────────────── user_data ─────────────────────────
-- Key/value progress (repertoires, puzzle stats, ratings), synced from the browser.

create table if not exists public.user_data (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  key        text not null check (char_length(key) <= 80),
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.user_data enable row level security;
-- Supabase grants every table to anon and authenticated by default: start from nothing.
revoke all on public.user_data from anon, authenticated;
grant select, insert, update, delete on public.user_data to authenticated;

drop policy if exists "own data" on public.user_data;
create policy "own data" on public.user_data
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "coach reads student data" on public.user_data;
create policy "coach reads student data" on public.user_data
  for select to authenticated using (public.is_my_student(user_id));

-- ───────────────────────── games ─────────────────────────

create table if not exists public.games (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  opponent    text not null,
  color       text not null check (color in ('w', 'b')),
  result      text not null check (result in ('win', 'loss', 'draw')),
  pgn         text not null,
  accuracy    real,
  rating_after integer,
  review      jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists games_user_idx on public.games (user_id, created_at desc);
alter table public.games enable row level security;
revoke all on public.games from anon, authenticated;
grant select, insert, update, delete on public.games to authenticated;

drop policy if exists "own games" on public.games;
create policy "own games" on public.games
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "coach reads student games" on public.games;
create policy "coach reads student games" on public.games
  for select to authenticated using (public.is_my_student(user_id));

-- ───────────────────────── assignments ─────────────────────────

create table if not exists public.assignments (
  id           uuid primary key default gen_random_uuid(),
  coach_id     uuid not null references public.profiles (id) on delete cascade,
  student_id   uuid not null references public.profiles (id) on delete cascade,
  kind         text not null check (kind in ('puzzles', 'opening', 'bot', 'note')),
  title        text not null check (char_length(title) between 1 and 120),
  payload      jsonb not null default '{}'::jsonb,
  due_date     date,
  completed_at timestamptz,
  created_at   timestamptz not null default now()
);

create index if not exists assignments_student_idx on public.assignments (student_id, created_at desc);
alter table public.assignments enable row level security;
revoke all on public.assignments from anon, authenticated;
grant select, insert, delete on public.assignments to authenticated;
grant update (completed_at) on public.assignments to authenticated;

drop policy if exists "coach manages assignments" on public.assignments;
create policy "coach manages assignments" on public.assignments
  for all to authenticated
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid() and public.is_my_student(student_id));

drop policy if exists "student reads own assignments" on public.assignments;
create policy "student reads own assignments" on public.assignments
  for select to authenticated using (student_id = auth.uid());

drop policy if exists "student completes own assignments" on public.assignments;
create policy "student completes own assignments" on public.assignments
  for update to authenticated using (student_id = auth.uid()) with check (student_id = auth.uid());

-- ───────────────────────── leagues ─────────────────────────
-- Weekly XP inside each coach's group. week = ISO week, e.g. '2026-W52'.

create table if not exists public.league_scores (
  user_id uuid not null references public.profiles (id) on delete cascade,
  week    text not null,
  xp      integer not null default 0,
  primary key (user_id, week)
);

alter table public.league_scores enable row level security;
revoke all on public.league_scores from anon, authenticated;
grant select on public.league_scores to authenticated;

drop policy if exists "group reads league" on public.league_scores;
create policy "group reads league" on public.league_scores
  for select to authenticated using (user_id in (select public.my_group_ids()));

create or replace function public.add_xp(amount integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  wk text := to_char(now(), 'IYYY-"W"IW');
  total integer;
begin
  if amount is null or amount < 1 or amount > 100 then
    raise exception 'XP amount must be 1–100';
  end if;
  insert into public.league_scores (user_id, week, xp) values (auth.uid(), wk, amount)
  on conflict (user_id, week) do update set xp = public.league_scores.xp + excluded.xp
  returning xp into total;
  return total;
end;
$$;

revoke execute on function public.add_xp(integer) from public, anon;
grant execute on function public.add_xp(integer) to authenticated;

-- ───────────────────────── live games ─────────────────────────
-- Real-time games between members of the same group.

create table if not exists public.live_games (
  id          uuid primary key default gen_random_uuid(),
  created_by  uuid not null references public.profiles (id) on delete cascade,
  white_id    uuid references public.profiles (id) on delete set null,
  black_id    uuid references public.profiles (id) on delete set null,
  initial_ms  integer not null default 600000,
  increment_ms integer not null default 0,
  moves       text[] not null default '{}',
  white_ms    integer not null default 600000,
  black_ms    integer not null default 600000,
  last_move_at timestamptz,
  status      text not null default 'waiting' check (status in ('waiting', 'active', 'finished', 'aborted')),
  result      text check (result in ('1-0', '0-1', '1/2-1/2')),
  reason      text,
  draw_offer  uuid,
  created_at  timestamptz not null default now()
);

alter table public.live_games add column if not exists draw_offer uuid;
create index if not exists live_games_status_idx on public.live_games (status, created_at desc);
alter table public.live_games enable row level security;
-- Inserts are direct; every change after that goes through the functions below.
revoke all on public.live_games from anon, authenticated;
grant select, insert on public.live_games to authenticated;

drop policy if exists "group sees live games" on public.live_games;
create policy "group sees live games" on public.live_games
  for select to authenticated using (created_by in (select public.my_group_ids()));

drop policy if exists "create own live game" on public.live_games;
create policy "create own live game" on public.live_games
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and auth.uid() in (white_id, black_id)
    and status = 'waiting'
    and moves = '{}'
    and result is null
    and initial_ms between 0 and 10800000
    and increment_ms between 0 and 180000
  );

drop policy if exists "players update live game" on public.live_games;

-- Join an open challenge from your group.
create or replace function public.join_live_game(game uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare g public.live_games;
begin
  select * into g from public.live_games where id = game for update;
  if g.id is null or g.status <> 'waiting' then raise exception 'This game is no longer open'; end if;
  if g.created_by = auth.uid() then raise exception 'You can''t join your own game'; end if;
  if g.created_by not in (select public.my_group_ids()) then raise exception 'Not in your group'; end if;
  update public.live_games set
    white_id = coalesce(white_id, auth.uid()),
    black_id = coalesce(black_id, auth.uid()),
    status = 'active',
    white_ms = initial_ms,
    black_ms = initial_ms,
    last_move_at = now()
  where id = game;
end;
$$;

-- Play a move (UCI). ply = number of moves the client has seen, to reject stale moves.
-- Legality is checked by both clients; the server checks turn order and the clock.
create or replace function public.play_live_move(game uuid, uci text, ply integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.live_games;
  n integer;
  white_turn boolean;
  elapsed integer;
  left_ms integer;
begin
  if uci !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then raise exception 'Bad move'; end if;
  select * into g from public.live_games where id = game for update;
  if g.id is null or g.status <> 'active' then raise exception 'Game is not active'; end if;
  n := coalesce(array_length(g.moves, 1), 0);
  if ply <> n then raise exception 'Out of sync'; end if;
  white_turn := n % 2 = 0;
  if auth.uid() <> (case when white_turn then g.white_id else g.black_id end) then raise exception 'Not your turn'; end if;

  -- Clocks start after each side's first move.
  elapsed := case when n < 2 then 0 else (extract(epoch from now() - g.last_move_at) * 1000)::integer end;

  if g.initial_ms > 0 then
    left_ms := (case when white_turn then g.white_ms else g.black_ms end) - elapsed;
    if left_ms <= 0 then
      update public.live_games set
        status = 'finished',
        result = case when white_turn then '0-1' else '1-0' end,
        reason = 'timeout',
        white_ms = case when white_turn then 0 else white_ms end,
        black_ms = case when white_turn then black_ms else 0 end
      where id = game;
      return;
    end if;
    -- No increment for the opening move of each side (the clock isn't running yet).
    if n >= 2 then left_ms := left_ms + g.increment_ms; end if;
  end if;

  update public.live_games set
    moves = array_append(moves, uci),
    white_ms = case when white_turn and g.initial_ms > 0 then left_ms else white_ms end,
    black_ms = case when not white_turn and g.initial_ms > 0 then left_ms else black_ms end,
    last_move_at = now(),
    draw_offer = case when draw_offer = auth.uid() then draw_offer else null end
  where id = game;
end;
$$;

-- Offer (or accept) a draw.
create or replace function public.offer_live_draw(game uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare g public.live_games;
begin
  select * into g from public.live_games where id = game for update;
  if g.id is null or g.status <> 'active' or auth.uid() not in (g.white_id, g.black_id) then raise exception 'Not allowed'; end if;
  if g.draw_offer is not null and g.draw_offer <> auth.uid() then
    update public.live_games set status = 'finished', result = '1/2-1/2', reason = 'agreement' where id = game;
  else
    update public.live_games set draw_offer = auth.uid() where id = game;
  end if;
end;
$$;

-- End a game: resign, abort, flag the opponent, or report a finished position.
create or replace function public.finish_live_game(game uuid, kind text, claimed text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.live_games;
  n integer;
  white_turn boolean;
  left_ms integer;
  me_white boolean;
begin
  select * into g from public.live_games where id = game for update;
  if g.id is null then raise exception 'No such game'; end if;
  n := coalesce(array_length(g.moves, 1), 0);
  white_turn := n % 2 = 0;

  if kind = 'abort' then
    if not (auth.uid() in (g.white_id, g.black_id) or auth.uid() = g.created_by) then raise exception 'Not allowed'; end if;
    if g.status = 'waiting' or (g.status = 'active' and n < 2) then
      update public.live_games set status = 'aborted', reason = 'aborted' where id = game;
      return;
    end if;
    raise exception 'Too late to abort';
  end if;

  if g.status <> 'active' or auth.uid() not in (g.white_id, g.black_id) then raise exception 'Not allowed'; end if;
  me_white := auth.uid() = g.white_id;

  if kind = 'resign' then
    update public.live_games set status = 'finished', result = case when me_white then '0-1' else '1-0' end, reason = 'resignation' where id = game;
  elsif kind = 'timeout' then
    if g.initial_ms = 0 or n < 2 then raise exception 'No clock running'; end if;
    left_ms := (case when white_turn then g.white_ms else g.black_ms end) - (extract(epoch from now() - g.last_move_at) * 1000)::integer;
    if left_ms > 0 then raise exception 'Time is not up'; end if;
    update public.live_games set
      status = 'finished',
      result = case when white_turn then '0-1' else '1-0' end,
      reason = 'timeout',
      white_ms = case when white_turn then 0 else white_ms end,
      black_ms = case when white_turn then black_ms else 0 end
    where id = game;
  elsif kind in ('checkmate', 'stalemate', 'insufficient material', 'threefold repetition', '50-move rule') then
    if claimed not in ('1-0', '0-1', '1/2-1/2') then raise exception 'Bad result'; end if;
    update public.live_games set status = 'finished', result = claimed, reason = kind where id = game;
  else
    raise exception 'Unknown kind';
  end if;
end;
$$;

revoke execute on function public.join_live_game(uuid) from public, anon;
revoke execute on function public.play_live_move(uuid, text, integer) from public, anon;
revoke execute on function public.offer_live_draw(uuid) from public, anon;
revoke execute on function public.finish_live_game(uuid, text, text) from public, anon;
grant execute on function public.join_live_game(uuid) to authenticated;
grant execute on function public.play_live_move(uuid, text, integer) to authenticated;
grant execute on function public.offer_live_draw(uuid) to authenticated;
grant execute on function public.finish_live_game(uuid, text, text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_games'
  ) then
    alter publication supabase_realtime add table public.live_games;
  end if;
end;
$$;
