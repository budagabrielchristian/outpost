-- Outpost 0003: coach lessons (scheduled or immediate, with an optional AI plan).
-- Safe to run more than once.

create table if not exists public.lessons (
  id            uuid primary key default gen_random_uuid(),
  coach_id      uuid not null references public.profiles (id) on delete cascade,
  student_id    uuid not null references public.profiles (id) on delete cascade,
  scheduled_at  timestamptz not null default now(),
  duration_min  integer not null check (duration_min between 15 and 180),
  focus         text check (char_length(focus) <= 300),
  status        text not null default 'planned' check (status in ('planned', 'live', 'done')),
  plan          jsonb,
  notes         text check (char_length(notes) <= 8000),
  homework      text check (char_length(homework) <= 4000),
  started_at    timestamptz,
  finished_at   timestamptz,
  created_at    timestamptz not null default now()
);

create index if not exists lessons_student_idx on public.lessons (student_id, scheduled_at desc);
create index if not exists lessons_coach_idx on public.lessons (coach_id, scheduled_at desc);

alter table public.lessons enable row level security;
revoke all on public.lessons from anon, authenticated;
grant select, insert, update, delete on public.lessons to authenticated;

drop policy if exists "coach manages lessons" on public.lessons;
create policy "coach manages lessons" on public.lessons
  for all to authenticated
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid() and public.is_my_student(student_id));

drop policy if exists "student reads own lessons" on public.lessons;
create policy "student reads own lessons" on public.lessons
  for select to authenticated using (student_id = auth.uid());
