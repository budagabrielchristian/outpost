"use client";

import { send } from "@/lib/data/send";
import { useEffect, useRef } from "react";
import { useSession } from "@/lib/data/session";

/** A student's bot game as their coach sees it (table bot_live_games). */
export type BotLiveGame = {
  user_id: string;
  game_id: string;
  bot_id: string;
  bot_name: string;
  bot_rating: number;
  color: "w" | "b";
  mode: "rated" | "training";
  /** Moves in SAN, from start_fen (or the normal start). */
  moves: string[];
  /** Set when the game began from another position (a lesson game). Column from migration 0009. */
  start_fen?: string | null;
  /** Remaining time when the row was written; `running` side keeps ticking from `at`. */
  clock: { w: number; b: number; running: "w" | "b" | null; at: number } | null;
  status: "playing" | "over" | "left";
  result: "win" | "loss" | "draw" | null;
  reason: string | null;
  started_at: string;
  updated_at: string;
};

/** A game nobody has touched for this long is treated as abandoned (closed tab). */
export const BOT_LIVE_STALE_MS = 15 * 60_000;

export const isPlayingNow = (g: Pick<BotLiveGame, "status" | "updated_at"> | null | undefined) =>
  !!g && g.status === "playing" && Date.now() - new Date(g.updated_at).getTime() < BOT_LIVE_STALE_MS;

type Snapshot = {
  gameId: string;
  botId: string;
  botName: string;
  botRating: number;
  color: "w" | "b";
  mode: "rated" | "training";
  moves: string[];
  /** Null for the normal start. */
  startFen?: string | null;
  status: "playing" | "over" | "left";
  result?: "win" | "loss" | "draw" | null;
  reason?: string | null;
  /** Read when sending, so clock ticks alone don't trigger writes. */
  clock: () => BotLiveGame["clock"];
};

/**
 * Sends a student's bot game to their coach as it happens. Only for signed-in students with a coach.
 * Writes are queued so they arrive in order; a newer snapshot replaces one still waiting.
 */
export function useBroadcastBotGame(snapshot: Snapshot | null) {
  const { supabase, userId, profile } = useSession();
  const enabled = !!supabase && !!userId && profile?.role === "student" && !!profile.coach_id;
  const waiting = useRef<Snapshot | null>(null);
  const busy = useRef(false);
  const startedAt = useRef<{ id: string; at: string } | null>(null);
  const last = useRef<Snapshot | null>(null);
  const key = snapshot ? `${snapshot.gameId}|${snapshot.moves.length}|${snapshot.moves.at(-1) ?? ""}|${snapshot.status}|${snapshot.result ?? ""}` : "";

  useEffect(() => {
    if (!enabled || !snapshot) return;
    if (startedAt.current?.id !== snapshot.gameId) startedAt.current = { id: snapshot.gameId, at: new Date().toISOString() };
    waiting.current = snapshot;
    last.current = snapshot;
    const started = startedAt.current.at;
    const flush = async () => {
      if (busy.current) return;
      busy.current = true;
      while (waiting.current) {
        const s = waiting.current;
        waiting.current = null;
        await supabase!.from("bot_live_games").upsert({
          user_id: userId,
          game_id: s.gameId,
          bot_id: s.botId,
          bot_name: s.botName,
          bot_rating: s.botRating,
          color: s.color,
          mode: s.mode,
          moves: s.moves.slice(0, 800),
          clock: s.clock(),
          status: s.status,
          result: s.result ?? null,
          reason: s.reason ? s.reason.slice(0, 80) : null,
          started_at: started,
          updated_at: new Date().toISOString(),
          start_fen: s.startFen ?? null,
        });
      }
      busy.current = false;
    };
    void flush();
    // Only re-send when the game actually changed (key), not on every clock tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);

  // Leaving the page mid-game: tell the coach the game was left.
  useEffect(() => {
    if (!enabled) return;
    return () => {
      const s = last.current;
      if (s?.status === "playing" && userId) {
        send(supabase!.from("bot_live_games").update({ status: "left", updated_at: new Date().toISOString() }).eq("user_id", userId).eq("game_id", s.gameId));
      }
    };
  }, [enabled, supabase, userId]);

  return enabled;
}
