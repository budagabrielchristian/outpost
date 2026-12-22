-- Outpost 0006: shared lesson board and lesson games from any position.
-- Safe to run more than once.

-- ───────────────────────── live games from a position ─────────────────────────

alter table public.live_games add column if not exists start_fen text;
alter table public.live_games add column if not exists lesson_id uuid references public.lessons (id) on delete set null;
do $$ begin
  alter table public.live_games add constraint live_games_start_fen_len check (start_fen is null or char_length(start_fen) <= 100);
exception when duplicate_object then null; end $$;

-- Same as 0005, but the side to move follows the starting position.
create or replace function public.srv_live_move(game uuid, uci text, ply integer, end_result text, end_reason text, secret text)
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
  if not private.server_ok(secret) then raise exception 'Not allowed'; end if;
  if uci !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then raise exception 'Bad move'; end if;
  if end_result is not null and (end_result not in ('1-0', '0-1', '1/2-1/2')
     or end_reason not in ('checkmate', 'stalemate', 'insufficient material', 'threefold repetition', '50-move rule')) then
    raise exception 'Bad result';
  end if;
  select * into g from public.live_games where id = game for update;
  if g.id is null or g.status <> 'active' then raise exception 'Game is not active'; end if;
  n := coalesce(array_length(g.moves, 1), 0);
  if ply <> n then raise exception 'Out of sync'; end if;
  white_turn := (n % 2 = 0) <> (split_part(coalesce(g.start_fen, ''), ' ', 2) = 'b');
  if auth.uid() is distinct from (case when white_turn then g.white_id else g.black_id end) then raise exception 'Not your turn'; end if;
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
    if n >= 2 then left_ms := left_ms + g.increment_ms; end if;
  end if;
  update public.live_games set
    moves = array_append(moves, uci),
    white_ms = case when white_turn and g.initial_ms > 0 then left_ms else white_ms end,
    black_ms = case when not white_turn and g.initial_ms > 0 then left_ms else black_ms end,
    last_move_at = now(),
    draw_offer = case when draw_offer = auth.uid() then draw_offer else null end,
    status = case when end_result is null then status else 'finished' end,
    result = coalesce(end_result, result),
    reason = coalesce(end_reason, reason)
  where id = game;
end;
$$;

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
  white_turn := (n % 2 = 0) <> (split_part(coalesce(g.start_fen, ''), ' ', 2) = 'b');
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
  else
    raise exception 'Not allowed';
  end if;
end;
$$;

-- The coach starts a game with the student, from the lesson board's position or the start.
create or replace function public.start_lesson_game(lesson uuid, start_fen text, coach_white boolean, initial_ms integer, increment_ms integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.lessons;
  gid uuid;
begin
  select * into l from public.lessons where id = lesson;
  if l.id is null or l.coach_id <> auth.uid() then raise exception 'Only the coach can start a lesson game'; end if;
  if initial_ms not between 0 and 10800000 or increment_ms not between 0 and 180000 then raise exception 'Bad clock'; end if;
  if start_fen is not null and (char_length(start_fen) > 100 or start_fen !~ '^[1-8pnbrqkPNBRQK/]+ [wb] ') then raise exception 'Bad position'; end if;
  insert into public.live_games (created_by, white_id, black_id, initial_ms, increment_ms, white_ms, black_ms, status, last_move_at, start_fen, lesson_id)
  values (
    l.coach_id,
    case when coach_white then l.coach_id else l.student_id end,
    case when coach_white then l.student_id else l.coach_id end,
    start_lesson_game.initial_ms, start_lesson_game.increment_ms, start_lesson_game.initial_ms, start_lesson_game.initial_ms,
    'active', now(), start_lesson_game.start_fen, l.id
  )
  returning id into gid;
  return gid;
end;
$$;
revoke all on function public.start_lesson_game(uuid, text, boolean, integer, integer) from public, anon;
grant execute on function public.start_lesson_game(uuid, text, boolean, integer, integer) to authenticated;

-- ───────────────────────── shared lesson board ─────────────────────────

create table if not exists public.lesson_boards (
  lesson_id  uuid primary key references public.lessons (id) on delete cascade,
  state      jsonb not null,
  v          integer not null default 1,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.lesson_boards enable row level security;
revoke all on public.lesson_boards from anon, authenticated;
grant select on public.lesson_boards to authenticated;

drop policy if exists "lesson people read the board" on public.lesson_boards;
create policy "lesson people read the board" on public.lesson_boards
  for select to authenticated
  using (exists (select 1 from public.lessons l where l.id = lesson_id and auth.uid() in (l.coach_id, l.student_id)));

-- Saves the board. The coach can change anything; the student only moves pieces, and only while
-- the coach has handed them the board. base_v must match, so two quick edits never overwrite each other.
create or replace function public.lesson_board_set(lesson uuid, state jsonb, base_v integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.lessons;
  b public.lesson_boards;
begin
  select * into l from public.lessons where id = lesson;
  if l.id is null or auth.uid() not in (l.coach_id, l.student_id) then raise exception 'Not allowed'; end if;
  if octet_length(lesson_board_set.state::text) > 20000 then raise exception 'Board state too large'; end if;
  select * into b from public.lesson_boards where lesson_id = lesson for update;
  if b.lesson_id is null then
    if auth.uid() <> l.coach_id then raise exception 'Your coach has the board'; end if;
    insert into public.lesson_boards (lesson_id, state, v, updated_by) values (lesson, lesson_board_set.state, 1, auth.uid());
    return 1;
  end if;
  if b.v <> base_v then raise exception 'The board changed' using errcode = '40001'; end if;
  if auth.uid() = l.student_id and auth.uid() <> l.coach_id then
    if coalesce(b.state ->> 'control', 'coach') <> 'student' then raise exception 'Your coach has the board'; end if;
    if (lesson_board_set.state - 'fen' - 'last' - 'trail') is distinct from (b.state - 'fen' - 'last' - 'trail') then raise exception 'Not allowed'; end if;
  end if;
  update public.lesson_boards set state = lesson_board_set.state, v = b.v + 1, updated_by = auth.uid(), updated_at = now()
  where lesson_id = lesson;
  return b.v + 1;
end;
$$;
revoke all on function public.lesson_board_set(uuid, jsonb, integer) from public, anon;
grant execute on function public.lesson_board_set(uuid, jsonb, integer) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'lesson_boards'
  ) then
    alter publication supabase_realtime add table public.lesson_boards;
  end if;
end;
$$;
