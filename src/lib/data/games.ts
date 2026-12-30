"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { send } from "./send";
import { useCallback, useEffect, useState } from "react";
import { useSession } from "./session";
import { readLocal, removeLocal, writeLocal } from "./synced";
import type { ReviewSummary } from "@/lib/engine/review";

export type SavedGame = {
  id: string;
  opponent: string; // bot id or player name
  opponentName: string;
  opponentRating: number;
  color: "w" | "b";
  result: "win" | "loss" | "draw";
  reason: string;
  pgn: string;
  ratingAfter?: number;
  ratingDelta?: number;
  createdAt: string;
  review?: ReviewSummary;
};

const KEY = "games";
const MAX = 100;

function owner(userId: string | null | undefined) {
  return userId ?? "guest";
}

export function listLocalGames(userId: string | null | undefined): SavedGame[] {
  return readLocal<SavedGame[]>(owner(userId), KEY)?.v ?? [];
}

export function useGames() {
  const { supabase, userId } = useSession();
  const [games, setGames] = useState<SavedGame[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (userId === undefined) return;
    // First sign-in on this browser: move games played as a guest to the account.
    if (userId && listLocalGames(userId).length === 0) {
      const guest = listLocalGames(null);
      if (guest.length > 0) {
        writeLocal(userId, KEY, guest);
        removeLocal("guest", KEY);
        if (supabase) send(supabase.from("games").upsert(guest.map((g) => toRow(g, userId))));
      }
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read from storage once the session is known
    setGames(listLocalGames(userId));
    setLoaded(true);
    if (supabase && userId) void uploadMissing(supabase, userId);
  }, [userId, supabase]);

  const save = useCallback(
    (game: SavedGame) => {
      const list = [game, ...listLocalGames(userId).filter((g) => g.id !== game.id)].slice(0, MAX);
      writeLocal(owner(userId), KEY, list);
      setGames(list);
      if (supabase && userId) send(supabase.from("games").upsert(toRow(game, userId)));
    },
    [supabase, userId],
  );

  const get = useCallback((id: string) => listLocalGames(userId).find((g) => g.id === id) ?? null, [userId]);

  return { games, loaded, save, get };
}

function toRow(game: SavedGame, userId: string) {
  return {
    id: game.id,
    user_id: userId,
    opponent: game.opponentName,
    color: game.color,
    result: game.result,
    pgn: game.pgn,
    rating_after: game.ratingAfter != null ? Math.round(game.ratingAfter) : null,
    accuracy: game.review ? (game.color === "w" ? game.review.accuracy.w : game.review.accuracy.b) : null,
    review: game.review ?? null,
    created_at: game.createdAt,
  };
}

const uploaded = new Set<string>();

/** Sends the games (and reviews) this browser has and the account doesn't, once per visit. */
async function uploadMissing(supabase: SupabaseClient, userId: string) {
  if (uploaded.has(userId)) return;
  uploaded.add(userId);
  const local = listLocalGames(userId).filter((g) => /^[0-9a-f-]{36}$/i.test(g.id));
  if (!local.length) return;
  const { data, error } = await supabase
    .from("games")
    .select("id, accuracy, reviewed:review->version")
    .eq("user_id", userId)
    .in("id", local.map((g) => g.id));
  if (error) return console.error("Games not checked:", error.message);
  const reviewed = new Map(data.map((r) => [r.id as string, r.reviewed != null || r.accuracy != null]));
  const missing = local.filter((g) => !reviewed.has(g.id) || (g.review && !reviewed.get(g.id)));
  for (let i = 0; i < missing.length; i += 10) send(supabase.from("games").upsert(missing.slice(i, i + 10).map((g) => toRow(g, userId))));
}

export function newGameId() {
  return crypto.randomUUID();
}
