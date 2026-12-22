-- Outpost 0007: live updates for lessons and assignments (pop-up when a lesson starts, no refreshing).
-- Realtime still follows each table's row-level security. Safe to run more than once.
do $$
declare
  t text;
begin
  foreach t in array array['lessons', 'assignments'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
