-- Outpost 0004: public profiles (username, bio, picture) and a public profile lookup.
-- Safe to run more than once.

alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists avatar_url text;

do $$ begin
  alter table public.profiles add constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,20}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_bio_length check (char_length(bio) <= 280);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_avatar_length check (char_length(avatar_url) <= 500);
exception when duplicate_object then null; end $$;

create unique index if not exists profiles_username_key on public.profiles (username);

-- Users may edit these three themselves (on top of display_name).
grant update (username, bio, avatar_url) on public.profiles to authenticated;

-- A free username built from the display name, e.g. "budagabriel_3f9a".
create or replace function public.make_username(name text, uid uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select left(coalesce(nullif(regexp_replace(lower(name), '[^a-z0-9]', '', 'g'), ''), 'player'), 14)
         || '_' || left(replace(uid::text, '-', ''), 4);
$$;

create or replace function public.set_default_username()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.username is null then
    new.username := public.make_username(new.display_name, new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_default_username on public.profiles;
create trigger profiles_default_username
  before insert on public.profiles
  for each row execute function public.set_default_username();

update public.profiles set username = public.make_username(display_name, id) where username is null;

-- ───────── public profile: only what is meant to be seen by anyone with the link ─────────

create or replace function public.public_profile(handle text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'username', p.username,
    'display_name', p.display_name,
    'role', p.role,
    'bio', p.bio,
    'avatar_url', p.avatar_url,
    'joined', p.created_at,
    'rating', (select round((d.value -> 'bots' ->> 'r')::numeric) from public.user_data d where d.user_id = p.id and d.key = 'ratings'),
    'rating_rd', (select round((d.value -> 'bots' ->> 'rd')::numeric) from public.user_data d where d.user_id = p.id and d.key = 'ratings'),
    'puzzle_rating', (select round((d.value -> 'puzzles' ->> 'r')::numeric) from public.user_data d where d.user_id = p.id and d.key = 'ratings'),
    'games', (select count(*) from public.games g where g.user_id = p.id),
    'wins', (select count(*) from public.games g where g.user_id = p.id and g.result = 'win'),
    'puzzles_solved', (select (d.value ->> 'solved')::int from public.user_data d where d.user_id = p.id and d.key = 'puzzleStats'),
    'division', (select (d.value ->> 'division')::int from public.user_data d where d.user_id = p.id and d.key = 'botLeague'),
    'trophies', coalesce((select d.value -> 'trophies' from public.user_data d where d.user_id = p.id and d.key = 'botLeague'), '[]'::jsonb),
    'league_history', coalesce((select d.value -> 'history' from public.user_data d where d.user_id = p.id and d.key = 'botLeague'), '[]'::jsonb)
  )
  from public.profiles p
  where p.username = lower(handle)
  limit 1;
$$;

revoke all on function public.public_profile(text) from public;
grant execute on function public.public_profile(text) to anon, authenticated;

-- ───────────────────────── profile pictures ─────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars: upload own" on storage.objects;
create policy "avatars: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars: update own" on storage.objects;
create policy "avatars: update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars: delete own" on storage.objects;
create policy "avatars: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars: list own" on storage.objects;
create policy "avatars: list own" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
