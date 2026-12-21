-- Outpost: profiles, roles (student / coach) and coach ↔ student links.
-- Run this once in the Supabase dashboard: SQL Editor → New query → paste → Run.

-- ───────────────────────── profiles ─────────────────────────

create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  role         text not null default 'student' check (role in ('student', 'coach')),
  coach_id     uuid references public.profiles (id) on delete set null,
  invite_code  text unique,
  rating       integer not null default 1200,
  created_at   timestamptz not null default now()
);

create index if not exists profiles_coach_id_idx on public.profiles (coach_id);

alter table public.profiles enable row level security;

-- Signed-in users may only change their display name. Role, coach link,
-- invite code and rating change only through the functions below.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

-- The current user's coach, read without tripping row-level security.
create or replace function public.my_coach_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coach_id from public.profiles where id = auth.uid();
$$;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles
  for select to authenticated using (id = auth.uid());

drop policy if exists "coach reads own students" on public.profiles;
create policy "coach reads own students" on public.profiles
  for select to authenticated using (coach_id = auth.uid());

drop policy if exists "student reads own coach" on public.profiles;
create policy "student reads own coach" on public.profiles
  for select to authenticated using (id = public.my_coach_id());

drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ─────────────── create a profile for every new account ───────────────

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)), 40)
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── coaching ─────────────────────────

create or replace function public.new_invite_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select upper(substr(md5(gen_random_uuid()::text), 1, 6));
$$;

-- Student joins a coach with the coach's invite code. Returns the coach's name.
create or replace function public.join_coach(code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  coach public.profiles;
begin
  select * into coach from public.profiles
  where invite_code = upper(trim(code)) and role = 'coach';

  if coach.id is null then
    raise exception 'No coach has that invite code.';
  end if;
  if coach.id = auth.uid() then
    raise exception 'You can''t join yourself.';
  end if;

  update public.profiles set coach_id = coach.id where id = auth.uid();
  return coach.display_name;
end;
$$;

create or replace function public.leave_coach()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set coach_id = null where id = auth.uid();
$$;

-- Coach gets a fresh invite code (the old one stops working).
create or replace function public.regenerate_invite_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  code text;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'coach') then
    raise exception 'Only coaches have invite codes.';
  end if;
  code := public.new_invite_code();
  update public.profiles set invite_code = code where id = auth.uid();
  return code;
end;
$$;

-- Coach removes a student from their group.
create or replace function public.remove_student(student uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set coach_id = null where id = student and coach_id = auth.uid();
$$;

-- Make an account a coach. Not callable from the app: run it in the SQL editor,
--   select public.promote_to_coach('you@example.com');
create or replace function public.promote_to_coach(user_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
begin
  select id into uid from auth.users where email = lower(trim(user_email));
  if uid is null then
    raise exception 'No account with email %', user_email;
  end if;
  update public.profiles
  set role = 'coach', coach_id = null, invite_code = coalesce(invite_code, public.new_invite_code())
  where id = uid;
end;
$$;

revoke execute on function public.promote_to_coach(text) from public, anon, authenticated;
revoke execute on function public.new_invite_code() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.join_coach(text) from public, anon;
revoke execute on function public.leave_coach() from public, anon;
revoke execute on function public.regenerate_invite_code() from public, anon;
revoke execute on function public.remove_student(uuid) from public, anon;
grant execute on function public.join_coach(text) to authenticated;
grant execute on function public.leave_coach() to authenticated;
grant execute on function public.regenerate_invite_code() to authenticated;
grant execute on function public.remove_student(uuid) to authenticated;
