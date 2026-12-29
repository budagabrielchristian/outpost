-- Outpost 0012: coach requests.
-- People who sign up from "Get a coach account" carry wants_coach in their sign-up data.
-- That is only a wish: an admin sees the list and grants the role.
-- Safe to run more than once.

create or replace function public.coach_requests()
returns table (id uuid, display_name text, email text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from private.admins a where a.user_id = auth.uid()) then
    raise exception 'Admins only.';
  end if;
  return query
    select p.id, p.display_name::text, u.email::text, u.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.role = 'student'
      and u.email_confirmed_at is not null
      and u.raw_user_meta_data ->> 'wants_coach' = 'true'
    order by u.created_at;
end;
$$;

create or replace function public.approve_coach(member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from private.admins a where a.user_id = auth.uid()) then
    raise exception 'Admins only.';
  end if;
  update public.profiles p
  set role = 'coach', coach_id = null, invite_code = coalesce(p.invite_code, public.new_invite_code())
  where p.id = member
    and p.role = 'student'
    and exists (
      select 1 from auth.users u
      where u.id = member and u.email_confirmed_at is not null and u.raw_user_meta_data ->> 'wants_coach' = 'true'
    );
  if not found then
    raise exception 'No open coach request from this member.';
  end if;
end;
$$;

revoke all on function public.coach_requests() from public, anon;
revoke all on function public.approve_coach(uuid) from public, anon;
grant execute on function public.coach_requests() to authenticated;
grant execute on function public.approve_coach(uuid) to authenticated;
