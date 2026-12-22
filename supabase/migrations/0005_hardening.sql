-- Outpost 0005: security hardening.
--  • a server key, so the database can tell checked writes from the Outpost server apart from browser writes
--  • live games: moves and game results only through the server (which checks legality)
--  • ratings and league state only through the server (which checks the change is plausible)
--  • size cap on saved data, picture URLs limited to the user's own uploads, rating column locked
--  • AI usage limits, private lesson notes, account deletion
-- Safe to run more than once.

-- ───────────────────────── server key ─────────────────────────

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.server_key (
  id   integer primary key default 1 check (id = 1),
  hash text not null
);
-- sha256 of OUTPOST_SERVER_SECRET in .env.local (the secret itself is never stored here).
insert into private.server_key (id, hash)
values (1, '541f4dc153fe9de19ea91f451e4e1b58f36fd93d5fc4c8d71501d1e98d7c0487')
on conflict (id) do update set hash = excluded.hash;

create or replace function private.server_ok(secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.server_key
    where hash = encode(pg_catalog.sha256(convert_to(coalesce(secret, ''), 'UTF8')), 'hex')
  );
$$;
revoke all on function private.server_ok(text) from public, anon, authenticated;

-- ───────────────────────── live games ─────────────────────────

-- Moves come only from the server, which replays the game and checks the move is legal.
-- If the move ends the game (mate, stalemate, draw rules), the server passes the result in the same call.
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
  white_turn := n % 2 = 0;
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
revoke all on function public.srv_live_move(uuid, text, integer, text, text, text) from public, anon;
grant execute on function public.srv_live_move(uuid, text, integer, text, text, text) to authenticated;

-- The old browser-callable move function is switched off.
revoke execute on function public.play_live_move(uuid, text, integer) from public, anon, authenticated;

-- Players can still abort, resign and claim a flag (all checked here); results by rule come only with a move.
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
  else
    raise exception 'Not allowed';
  end if;
end;
$$;

-- ───────────────────────── saved data ─────────────────────────

-- Ratings and league state are written only by the server (srv_put_user_data), which checks them first.
create or replace function public.guard_user_data()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.key in ('ratings', 'botLeague') and coalesce(current_setting('outpost.trusted', true), '') <> 'on' then
    raise exception 'This value is saved by the server' using errcode = '42501';
  end if;
  if octet_length(new.value::text) > 300000 then
    raise exception 'That is too much data to save';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_user_data() from public, anon, authenticated;

drop trigger if exists user_data_guard on public.user_data;
create trigger user_data_guard
  before insert or update on public.user_data
  for each row execute function public.guard_user_data();

create or replace function public.srv_put_user_data(k text, v jsonb, t timestamptz, secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.server_ok(secret) then raise exception 'Not allowed'; end if;
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform set_config('outpost.trusted', 'on', true);
  insert into public.user_data (user_id, key, value, updated_at)
  values (auth.uid(), k, v, coalesce(t, now()))
  on conflict (user_id, key) do update set value = excluded.value, updated_at = excluded.updated_at;
  if k = 'ratings' and (v -> 'bots' ->> 'r') is not null then
    update public.profiles set rating = round((v -> 'bots' ->> 'r')::numeric) where id = auth.uid();
  end if;
  perform set_config('outpost.trusted', 'off', true);
end;
$$;
revoke all on function public.srv_put_user_data(text, jsonb, timestamptz, text) from public, anon;
grant execute on function public.srv_put_user_data(text, jsonb, timestamptz, text) to authenticated;

-- ───────────────────────── profiles ─────────────────────────

-- The rating column follows the checked ratings; users can no longer set it themselves.
revoke update on public.profiles from authenticated;
grant update (display_name, username, bio, avatar_url) on public.profiles to authenticated;

-- Pictures must be the user's own upload in the avatars bucket.
update public.profiles set avatar_url = null
where avatar_url is not null
  and avatar_url not like 'https://potcrgsarrxmtgocfxmi.supabase.co/storage/v1/object/public/avatars/' || id::text || '/%';
do $$ begin
  alter table public.profiles add constraint profiles_avatar_own_upload check (
    avatar_url is null
    or avatar_url like 'https://potcrgsarrxmtgocfxmi.supabase.co/storage/v1/object/public/avatars/' || id::text || '/%'
  );
exception when duplicate_object then null; end $$;

-- ───────────────────────── AI usage limits ─────────────────────────

create table if not exists public.ai_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day     date not null default current_date,
  kind    text not null,
  n       integer not null default 0,
  primary key (user_id, day, kind)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Counts one use; raises when today's limit is reached. Limits live here, not in the browser.
create or replace function public.use_ai(kind text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim integer := case kind when 'review' then 30 when 'lesson_plan' then 15 else 0 end;
  used integer;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if lim = 0 then raise exception 'Unknown AI feature'; end if;
  insert into public.ai_usage (user_id, day, kind, n) values (auth.uid(), current_date, use_ai.kind, 1)
  on conflict on constraint ai_usage_pkey do update set n = public.ai_usage.n + 1
  returning n into used;
  if used > lim then
    raise exception 'You''ve used today''s % AI %s. It resets tomorrow.', lim, case kind when 'review' then 'review' else 'lesson plan' end
      using errcode = 'P0429';
  end if;
  return lim - used;
end;
$$;
revoke all on function public.use_ai(text) from public, anon;
grant execute on function public.use_ai(text) to authenticated;

-- ───────────────────────── private lesson notes ─────────────────────────

create table if not exists public.lesson_private_notes (
  lesson_id  uuid primary key references public.lessons (id) on delete cascade,
  coach_id   uuid not null references public.profiles (id) on delete cascade,
  notes      text not null default '' check (char_length(notes) <= 8000),
  updated_at timestamptz not null default now()
);
alter table public.lesson_private_notes enable row level security;
revoke all on public.lesson_private_notes from anon, authenticated;
grant select, insert, update, delete on public.lesson_private_notes to authenticated;

drop policy if exists "coach only" on public.lesson_private_notes;
create policy "coach only" on public.lesson_private_notes
  for all to authenticated
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid() and exists (select 1 from public.lessons l where l.id = lesson_id and l.coach_id = auth.uid()));

-- ───────────────────────── account deletion ─────────────────────────

-- Deletes the signed-in account and everything that belongs to it (all tables cascade from auth.users).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update public.profiles set coach_id = null where coach_id = auth.uid();
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
