"use client";

import { useCallback, useEffect } from "react";
import { Chess } from "chess.js";
import { savedReview } from "@/lib/engine/review";
import { listLocalGames, type SavedGame } from "./games";
import { useSession } from "./session";
import { useSynced } from "./synced";

/** What a player shows on their profile: games and openings they pinned, and their prettiest win. */
export type Showcase = {
  games: string[];
  openings: string[];
  /** Found from the reviews. `ply` is the best moment. */
  pretty: { id: string; ply: number } | null;
  /** Keep the prettiest game off the public page. */
  hidePretty?: boolean;
};
const EMPTY: Showcase = { games: [], openings: [], pretty: null };
export const MAX_PINS = 6;

/** One game as a profile shows it. */
export type ShownGame = {
  id: string;
  /** Null when the opponent is another person: their name isn't ours to publish. */
  opponent: string | null;
  color: "w" | "b";
  result: "win" | "loss" | "draw";
  pgn: string;
  at: string;
};

export const toShown = (g: SavedGame): ShownGame => ({ id: g.id, opponent: g.opponentName, color: g.color, result: g.result, pgn: g.pgn, at: g.createdAt });

const scores = new Map<string, { score: number; ply: number } | null>();

/** Brilliant moves count most, then mate and few mistakes. Only reviewed wins of a real length count. */
function beauty(g: SavedGame) {
  if (g.result !== "win" || !g.review) return null;
  const known = scores.get(g.id);
  if (known !== undefined) return known;
  let found: { score: number; ply: number } | null = null;
  const review = savedReview(g.review, g.pgn);
  if (review && review.classes.length >= 16) {
    const c = new Chess();
    c.loadPgn(g.pgn);
    const blackFirst = c.getHeaders().FEN?.split(" ")[1] === "b";
    const mine = review.classes.map((cls, i) => ({ cls, ply: i + 1 })).filter((m) => ((m.ply % 2 === 1) !== blackFirst ? "w" : "b") === g.color);
    const count = (...names: string[]) => mine.filter((m) => names.includes(m.cls)).length;
    const score = count("brilliant") * 12 + (c.isCheckmate() ? 8 : 0) + (review.accuracy[g.color] ?? 60) / 5 - count("blunder", "miss") * 4 - count("mistake") * 2;
    found = { score, ply: mine.find((m) => m.cls === "brilliant")?.ply ?? review.classes.length };
  }
  scores.set(g.id, found);
  return found;
}

export function prettiest(games: SavedGame[]): Showcase["pretty"] {
  let best: { id: string; score: number; ply: number } | null = null;
  for (const g of games) {
    const b = beauty(g);
    if (b && (!best || b.score > best.score)) best = { id: g.id, ...b };
  }
  return best && { id: best.id, ply: best.ply };
}

/** The signed-in player's own showcase. `track` also looks for a prettier game than the saved one. */
export function useShowcase({ track = false }: { track?: boolean } = {}) {
  const { userId } = useSession();
  const [showcase, setShowcase, loaded] = useSynced<Showcase>("showcase", EMPTY);

  useEffect(() => {
    if (!track || !loaded || !userId) return;
    const t = setTimeout(() => {
      const games = listLocalGames(userId);
      const next = prettiest(games);
      const old = showcase.pretty;
      if (!next || (old?.id === next.id && old.ply === next.ply)) return;
      // The saved one may have been played on another device: only replace what this browser can compare.
      if (old && !games.some((g) => g.id === old.id)) return;
      setShowcase((s) => ({ ...s, pretty: next }));
    }, 400);
    return () => clearTimeout(t);
  }, [track, loaded, userId, showcase.pretty, setShowcase]);

  const toggle = useCallback(
    (kind: "games" | "openings", id: string) => {
      // Before the account's copy is here, a pin would replace the ones already saved.
      if (!loaded) return;
      setShowcase((s) => {
        if (s[kind].includes(id)) return { ...s, [kind]: s[kind].filter((x) => x !== id) };
        return s[kind].length >= MAX_PINS ? s : { ...s, [kind]: [id, ...s[kind]] };
      });
    },
    [setShowcase, loaded],
  );
  return { showcase, setShowcase, toggle, loaded };
}
