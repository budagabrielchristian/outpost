"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useSynced } from "@/lib/data/synced";
import { useSession } from "@/lib/data/session";
import { isoWeek } from "@/lib/data/progress";

import { finalize, type LeagueState } from "./league-shared";
export * from "./league-shared";

function subscribeMinute(cb: () => void) {
  const t = setInterval(cb, 60_000);
  return () => clearInterval(t);
}

/** The signed-in player's league. Rolls the week over on first load of a new week. */
export function useBotLeague(currentRating: number) {
  const { userId } = useSession();
  const [state, setState, loaded] = useSynced<LeagueState | null>("botLeague", null);
  // Read the clock in the browser only (never while prerendering); re-checked every minute.
  const week = useSyncExternalStore(subscribeMinute, () => isoWeek(), () => null);

  useEffect(() => {
    if (!loaded || !userId || !week) return;
    if (!state) setState({ week, division: 0, ratingAtStart: Math.round(currentRating), games: [], history: [], trophies: [] });
    else if (state.week !== week) setState(finalize(userId, state, week, currentRating));
  }, [loaded, userId, state, week, currentRating, setState]);

  const ready = loaded && !!userId && !!state && state.week === week;
  return { state: ready ? state : null, setState, userId: userId ?? null };
}
