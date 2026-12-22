-- Outpost 0008: a student's bot game in progress, so their coach can watch it live.
-- One row per player (their current or last game). Safe to run more than once.

create table if not exists public.bot_live_games (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  game_id    text not null,
  bot_id     text not null,
  bot_name   text not null,
  bot_rating integer not null,
  color      text not null check (color in ('w', 'b')),
  mode       text not null check (mode in ('rated', 'training')),
  moves      text[] not null default '{}',
  clock      jsonb,
  status     text not null default 'playing' check (status in ('playing', 'over', 'left')),
  result     text check (result in ('win', 'loss', 'draw')),
  reason     text,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bot_live_sizes check (
    cardinality(moves) <= 800 and char_length(game_id) <= 64 and char_length(bot_id) <= 64
    and char_length(bot_name) <= 80 and char_length(coalesce(reason, '')) <= 80
    and octet_length(coalesce(clock::text, '')) <= 400
  )
);
alter table public.bot_live_games enable row level security;
revoke all on public.bot_live_games from anon;
grant select, insert, update, delete on public.bot_live_games to authenticated;

drop policy if exists "own bot game" on public.bot_live_games;
create policy "own bot game" on public.bot_live_games
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "coach watches students" on public.bot_live_games;
create policy "coach watches students" on public.bot_live_games
  for select to authenticated using (public.is_my_student(user_id));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bot_live_games'
  ) then
    alter publication supabase_realtime add table public.bot_live_games;
  end if;
end;
$$;
