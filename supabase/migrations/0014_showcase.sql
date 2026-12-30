-- Boardside 0014: pinned games, favourite openings and the prettiest game on public profiles.
-- Safe to run more than once.

-- Only what the player chose to show. Moves and results, never the names or notes in the saved game:
-- the opponent is named only when it is a bot.
create or replace function public.public_showcase(handle text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with chosen as (
    select p.id as user_id,
           case when jsonb_typeof(d.value -> 'games') = 'array' then d.value -> 'games' else '[]'::jsonb end as games,
           case when jsonb_typeof(d.value -> 'openings') = 'array' then d.value -> 'openings' else '[]'::jsonb end as openings,
           case when jsonb_typeof(d.value -> 'pretty') = 'object' and coalesce(d.value ->> 'hidePretty', 'false') <> 'true' then d.value -> 'pretty' end as pretty
    from public.profiles p
    join public.user_data d on d.user_id = p.id and d.key = 'showcase'
    where p.username = lower(handle)
    limit 1
  ),
  shown as (
    select g.id, g.color, g.result, g.created_at,
           case when g.pgn ~ '\[Event "(Boardside|Outpost) (rated|training) game"\]' then g.opponent end as opponent,
           substring(g.pgn from '\[FEN "([^"]+)"\]') as fen,
           btrim(regexp_replace(g.pgn, '^\[.*\]\s*$', '', 'gn')) as moves
    from public.games g
    join chosen c on g.user_id = c.user_id
    where c.games ? g.id::text or c.pretty ->> 'id' = g.id::text
    order by g.created_at desc
    limit 7
  )
  select jsonb_build_object(
    'pretty', c.pretty,
    'openings', c.openings,
    'games', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'color', s.color, 'result', s.result, 'at', s.created_at, 'opponent', s.opponent, 'fen', s.fen, 'moves', s.moves) order by s.created_at desc)
      from shown s
    ), '[]'::jsonb)
  )
  from chosen c;
$$;

revoke all on function public.public_showcase(text) from public;
grant execute on function public.public_showcase(text) to anon, authenticated;
