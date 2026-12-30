"use client";

import { send } from "./send";
import { useCallback } from "react";
import { NEW_RATING, type Rating } from "@/lib/rating";
import { useSession } from "./session";
import { readLocal, removeLocal, useSynced, writeLocal } from "./synced";

/* ───────────────────────── ratings ───────────────────────── */

export type Ratings = { bots: Rating; puzzles: Rating };

export function useRatings() {
  return useSynced<Ratings>("ratings", { bots: NEW_RATING, puzzles: { ...NEW_RATING, r: 1000 } });
}

/* ───────────────────────── XP & leagues ───────────────────────── */

/** ISO week label, e.g. "2026-W52" (matches the database's to_char(now(), 'IYYY-"W"IW')). */
export function isoWeek(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export const XP = {
  gameWin: 30,
  gameDraw: 15,
  gameLoss: 8,
  puzzleSolved: 6,
  puzzleFailed: 1,
  drillLine: 5,
  review: 10,
};

/** Adds XP for this week: saved locally, and in the group league when signed in. */
export function useAddXp() {
  const { supabase, userId } = useSession();
  return useCallback(
    (amount: number) => {
      const owner = userId ?? "guest";
      const key = `xp.${isoWeek()}`;
      const current = readLocal<number>(owner, key)?.v ?? 0;
      writeLocal(owner, key, current + amount);
      window.dispatchEvent(new CustomEvent("outpost:xp", { detail: amount }));
      if (supabase && userId) send(supabase.rpc("add_xp", { amount: Math.min(100, Math.max(1, Math.round(amount))) }));
    },
    [supabase, userId],
  );
}

/** On first sign-in, move this week's guest XP to the account (and the group league). */
export async function adoptGuestXp(supabase: import("@supabase/supabase-js").SupabaseClient, userId: string) {
  const key = `xp.${isoWeek()}`;
  const guest = readLocal<number>("guest", key)?.v ?? 0;
  if (guest <= 0 || readLocal<number>(userId, key)) return;
  writeLocal(userId, key, guest);
  removeLocal("guest", key);
  window.dispatchEvent(new CustomEvent("outpost:xp", { detail: 0 }));
  for (let left = Math.round(guest); left > 0; left -= 100) {
    await supabase.rpc("add_xp", { amount: Math.min(100, left) });
  }
}

export function weeklyXpLocal(owner: string) {
  return readLocal<number>(owner, `xp.${isoWeek()}`)?.v ?? 0;
}
