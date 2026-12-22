-- Outpost 0009: bot games can start from a lesson position, so the coach's view needs the start.
-- Safe to run more than once.

alter table public.bot_live_games add column if not exists start_fen text;

alter table public.bot_live_games drop constraint if exists bot_live_start_fen_size;
alter table public.bot_live_games add constraint bot_live_start_fen_size
  check (start_fen is null or char_length(start_fen) <= 100);
