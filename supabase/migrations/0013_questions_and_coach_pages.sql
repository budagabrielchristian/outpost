-- Outpost 0013: questions about a move ("Ask why"), public coach pages and coaching requests.
-- Run this once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Safe to run more than once.

-- ───────────────────────── daily AI limits ─────────────────────────

create or replace function public.use_ai(kind text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim integer := case kind when 'review' then 30 when 'lesson_plan' then 15 when 'opening' then 20 when 'ask' then 20 else 0 end;
  used integer;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if lim = 0 then raise exception 'Unknown AI feature'; end if;
  insert into public.ai_usage (user_id, day, kind, n) values (auth.uid(), current_date, use_ai.kind, 1)
  on conflict on constraint ai_usage_pkey do update set n = public.ai_usage.n + 1
  returning n into used;
  if used > lim then
    raise exception 'You''ve used today''s % AI %s. It resets tomorrow.', lim,
      case kind when 'review' then 'review' when 'opening' then 'opening guide' when 'ask' then 'question' else 'lesson plan' end
      using errcode = 'P0429';
  end if;
  return lim - used;
end;
$$;
revoke all on function public.use_ai(text) from public, anon;
grant execute on function public.use_ai(text) to authenticated;

-- ───────────────────────── questions about a move ─────────────────────────
-- The student and their coach read them. Only the server writes them, so an answer is always what the AI said.

create table if not exists public.move_questions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  -- Null when the game was pasted in and not saved.
  game_id    uuid references public.games (id) on delete set null,
  -- The move asked about: its place in the game, its name ("14... Nf6") and the position before it.
  ply        integer not null check (ply between 1 and 1000),
  move       text not null check (char_length(move) between 2 and 20),
  fen        text not null check (char_length(fen) between 10 and 120),
  question   text not null check (char_length(question) between 1 and 500),
  answer     text not null check (char_length(answer) between 1 and 6000),
  created_at timestamptz not null default now()
);

create index if not exists move_questions_user_idx on public.move_questions (user_id, created_at desc);
create index if not exists move_questions_game_idx on public.move_questions (game_id);
alter table public.move_questions enable row level security;
revoke all on public.move_questions from anon, authenticated;
grant select on public.move_questions to authenticated;

drop policy if exists "own questions" on public.move_questions;
create policy "own questions" on public.move_questions
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "coach reads student questions" on public.move_questions;
create policy "coach reads student questions" on public.move_questions
  for select to authenticated using (public.is_my_student(user_id));

create or replace function public.srv_save_question(game uuid, ply integer, move text, fen text, question text, answer text, secret text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved uuid;
begin
  if not private.server_ok(secret) then raise exception 'Not allowed'; end if;
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.move_questions (user_id, game_id, ply, move, fen, question, answer)
  values (
    auth.uid(),
    -- Only the player's own saved game is linked.
    (select g.id from public.games g where g.id = game and g.user_id = auth.uid()),
    srv_save_question.ply, srv_save_question.move, srv_save_question.fen, srv_save_question.question, left(srv_save_question.answer, 6000)
  )
  returning id into saved;
  return saved;
end;
$$;
revoke all on function public.srv_save_question(uuid, integer, text, text, text, text, text) from public, anon;
grant execute on function public.srv_save_question(uuid, integer, text, text, text, text, text) to authenticated;

-- ───────────────────────── coach pages ─────────────────────────
-- A coach is public only after switching the page on. Contact happens through a request, never by email or phone.

create table if not exists public.coach_pages (
  coach_id   uuid primary key references public.profiles (id) on delete cascade,
  listed     boolean not null default false,
  headline   text not null default '' check (char_length(headline) <= 90),
  about      text not null default '' check (char_length(about) <= 1200),
  languages  text not null default '' check (char_length(languages) <= 80),
  price      text not null default '' check (char_length(price) <= 60),
  updated_at timestamptz not null default now()
);

alter table public.coach_pages enable row level security;
revoke all on public.coach_pages from anon, authenticated;
grant select on public.coach_pages to authenticated;

drop policy if exists "own coach page" on public.coach_pages;
create policy "own coach page" on public.coach_pages
  for select to authenticated using (coach_id = auth.uid());

create or replace function public.save_coach_page(listed boolean, headline text, about text, languages text, price text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  everything text := concat_ws(' ', headline, about, languages, price);
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'coach') then
    raise exception 'Only coaches have a coach page.';
  end if;
  if save_coach_page.listed and char_length(trim(headline)) < 3 then
    raise exception 'Add a headline before you switch your page on.';
  end if;
  if save_coach_page.listed and char_length(trim(about)) < 30 then
    raise exception 'Write a few words about your lessons before you switch your page on.';
  end if;
  if everything ~ '[^\s@]+@[^\s@]+\.[^\s@]+' or everything ~ '(\d[\s().-]*){9,}' then
    raise exception 'Leave out email addresses and phone numbers. Players write to you through Outpost.';
  end if;
  insert into public.coach_pages as c (coach_id, listed, headline, about, languages, price, updated_at)
  values (auth.uid(), coalesce(save_coach_page.listed, false), trim(headline), trim(about), trim(languages), trim(price), now())
  on conflict (coach_id) do update
    set listed = excluded.listed, headline = excluded.headline, about = excluded.about,
        languages = excluded.languages, price = excluded.price, updated_at = now();
end;
$$;
revoke all on function public.save_coach_page(boolean, text, text, text, text) from public, anon;
grant execute on function public.save_coach_page(boolean, text, text, text, text) to authenticated;

-- What anyone may see: only coaches who are approved right now and switched their page on.
create or replace function public.find_coaches()
returns table (username text, display_name text, avatar_url text, headline text, about text, languages text, price text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.username::text, p.display_name::text, p.avatar_url::text, c.headline, c.about, c.languages, c.price
  from public.coach_pages c
  join public.profiles p on p.id = c.coach_id
  where c.listed and p.role = 'coach' and p.username is not null
  order by c.updated_at desc
  limit 200;
$$;
revoke all on function public.find_coaches() from public;
grant execute on function public.find_coaches() to anon, authenticated;

-- ───────────────────────── coaching requests ─────────────────────────

create table if not exists public.coaching_requests (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles (id) on delete cascade,
  coach_id    uuid not null references public.profiles (id) on delete cascade,
  message     text not null check (char_length(message) between 1 and 600),
  reply       text check (char_length(reply) <= 600),
  status      text not null default 'open' check (status in ('open', 'accepted', 'declined', 'withdrawn')),
  created_at  timestamptz not null default now(),
  answered_at timestamptz
);

create unique index if not exists coaching_requests_one_open on public.coaching_requests (student_id, coach_id) where status = 'open';
create index if not exists coaching_requests_coach_idx on public.coaching_requests (coach_id, status, created_at desc);
alter table public.coaching_requests enable row level security;
-- Read and changed only through the functions below.
revoke all on public.coaching_requests from anon, authenticated;

create or replace function public.ask_coach(handle text, message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  coach uuid;
begin
  -- One request at a time per player, so the limits below can't be raced.
  select * into me from public.profiles where id = auth.uid() for update;
  if me.id is null then raise exception 'Sign in first'; end if;
  if me.role = 'coach' then raise exception 'Coach accounts can''t ask for coaching.'; end if;
  if me.coach_id is not null then
    raise exception 'You already have a coach. To change coach, leave them first on your Account page.';
  end if;
  if char_length(trim(coalesce(message, ''))) < 10 then raise exception 'Write a sentence or two about what you want to work on.'; end if;
  if char_length(trim(message)) > 600 then raise exception 'Keep your message under 600 characters.'; end if;

  select p.id into coach
  from public.coach_pages c join public.profiles p on p.id = c.coach_id
  where p.username = lower(handle) and p.role = 'coach' and c.listed;
  if coach is null then raise exception 'This coach isn''t taking requests right now.'; end if;

  if exists (select 1 from public.coaching_requests r where r.student_id = me.id and r.coach_id = coach and r.status = 'open') then
    raise exception 'You already wrote to this coach. Their answer will show up here.';
  end if;
  if exists (select 1 from public.coaching_requests r where r.student_id = me.id and r.coach_id = coach
             and r.status = 'declined' and r.answered_at > now() - interval '30 days') then
    raise exception 'This coach can''t take you on right now. You can ask again a month after their answer.';
  end if;
  if (select count(*) from public.coaching_requests r where r.student_id = me.id and r.status = 'open') >= 3 then
    raise exception 'You have three open requests. Wait for an answer or withdraw one first.';
  end if;
  if (select count(*) from public.coaching_requests r where r.student_id = me.id and r.created_at > now() - interval '1 day') >= 5 then
    raise exception 'That''s enough requests for today. Try again tomorrow.';
  end if;

  insert into public.coaching_requests (student_id, coach_id, message) values (me.id, coach, trim(message));
end;
$$;

-- The player takes an unanswered request back.
create or replace function public.withdraw_request(request uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.coaching_requests set status = 'withdrawn', answered_at = now()
  where id = request and student_id = auth.uid() and status = 'open';
$$;

-- The coach answers. Accepting links the two accounts, as an invite code does.
create or replace function public.answer_request(request uuid, accept boolean, reply text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.coaching_requests;
begin
  select * into r from public.coaching_requests q where q.id = request and q.coach_id = auth.uid() for update;
  if r.id is null or r.status <> 'open' then raise exception 'This request is no longer open.'; end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'coach') then
    raise exception 'Only coaches can answer requests.';
  end if;
  if char_length(coalesce(answer_request.reply, '')) > 600 then raise exception 'Keep your reply under 600 characters.'; end if;

  if accept then
    update public.profiles p set coach_id = auth.uid()
    where p.id = r.student_id and p.role = 'student' and p.coach_id is null;
    if not found then raise exception 'This player has joined another coach.'; end if;
    -- They have a coach now, so their other open requests close.
    update public.coaching_requests q set status = 'withdrawn', answered_at = now()
    where q.student_id = r.student_id and q.id <> r.id and q.status = 'open';
  end if;

  update public.coaching_requests q
  set status = case when accept then 'accepted' else 'declined' end,
      reply = nullif(trim(coalesce(answer_request.reply, '')), ''),
      answered_at = now()
  where q.id = r.id;
end;
$$;

-- A coach's open requests, with who is asking.
create or replace function public.requests_for_me()
returns table (id uuid, display_name text, username text, avatar_url text, rating integer, message text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, p.display_name::text, p.username::text, p.avatar_url::text, p.rating, r.message, r.created_at
  from public.coaching_requests r
  join public.profiles p on p.id = r.student_id
  where r.coach_id = auth.uid() and r.status = 'open'
  order by r.created_at;
$$;

-- A player's own requests and the answers.
create or replace function public.my_requests()
returns table (id uuid, coach_name text, coach_username text, message text, reply text, status text, created_at timestamptz, answered_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, p.display_name::text, p.username::text, r.message, r.reply, r.status, r.created_at, r.answered_at
  from public.coaching_requests r
  join public.profiles p on p.id = r.coach_id
  where r.student_id = auth.uid() and r.status <> 'withdrawn'
  order by r.created_at desc
  limit 20;
$$;

revoke all on function public.ask_coach(text, text) from public, anon;
revoke all on function public.withdraw_request(uuid) from public, anon;
revoke all on function public.answer_request(uuid, boolean, text) from public, anon;
revoke all on function public.requests_for_me() from public, anon;
revoke all on function public.my_requests() from public, anon;
grant execute on function public.ask_coach(text, text) to authenticated;
grant execute on function public.withdraw_request(uuid) to authenticated;
grant execute on function public.answer_request(uuid, boolean, text) to authenticated;
grant execute on function public.requests_for_me() to authenticated;
grant execute on function public.my_requests() to authenticated;
