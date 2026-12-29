"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchOnline, type LinkedAccounts, type OnlineGame, type OnlineSite } from "@/lib/online";
import { loadBook } from "@/lib/openings";
import { usePuzzleStats } from "@/lib/puzzles";
import { buildStrengths, readGames, type GameInput, type ThemeStats } from "@/lib/strengths";
import { useGames } from "./games";
import { useRatings } from "./progress";
import { useSynced } from "./synced";

type Book = Awaited<ReturnType<typeof loadBook>>;
type Raw = { games: GameInput[]; /** False while the games are still coming, so the report never shows a half answer. */ gamesLoaded?: boolean; themes?: ThemeStats; puzzles: number; rating?: number; linked?: LinkedAccounts };

const NO_GAMES: OnlineGame[] = [];
const NO_READ: GameInput[] = [];

/** Linked games are asked for once per visit, not on every page. */
const onlineCache = new Map<string, Promise<OnlineGame[]>>();
function onlineGames(site: OnlineSite, user: string) {
  const key = `${site}:${user}`;
  let p = onlineCache.get(key);
  if (!p) {
    p = fetchOnline(site, user).then((r) => r.games);
    onlineCache.set(key, p);
    p.catch(() => onlineCache.delete(key));
  }
  return p;
}

/** Turns raw games and puzzles into the report, adding recent games from linked Chess.com and Lichess accounts. */
export function useStrengthsFrom({ games, gamesLoaded = true, themes, puzzles, rating, linked }: Raw) {
  const [book, setBook] = useState<Book | null>(null);
  const [online, setOnline] = useState<Record<string, OnlineGame[]>>({});
  useEffect(() => {
    void loadBook().then(setBook, () => {});
  }, []);

  const chesscom = linked?.chesscom;
  const lichess = linked?.lichess;
  useEffect(() => {
    let live = true;
    const load = (site: OnlineSite, user?: string) => {
      if (!user) return;
      void onlineGames(site, user).then(
        (list) => live && setOnline((o) => ({ ...o, [`${site}:${user}`]: list })),
        () => {}, // The report still works without them.
      );
    };
    load("chesscom", chesscom);
    load("lichess", lichess);
    return () => {
      live = false;
    };
  }, [chesscom, lichess]);

  const extra = useMemo(
    () => [...(online[`chesscom:${chesscom}`] ?? NO_GAMES), ...(online[`lichess:${lichess}`] ?? NO_GAMES)],
    [online, chesscom, lichess],
  );
  const all = useMemo<GameInput[]>(() => [...games, ...extra], [games, extra]);
  // Only games that have been read go into the report; new ones join when they're done.
  const [read, setRead] = useState<GameInput[] | null>(null);
  useEffect(() => {
    if (!gamesLoaded) return;
    let stop = false;
    void readGames(all, () => stop).then((done) => done && setRead(all));
    return () => {
      stop = true;
    };
  }, [all, gamesLoaded]);
  const data = useMemo(() => buildStrengths({ games: read ?? [], themes, puzzles, rating, book }), [read, themes, puzzles, rating, book]);
  return { data, games: read ?? NO_READ, onlineGames: extra.length, ready: read !== null && (book !== null || !read.length) };
}

/** The signed-in player's (or guest's) own report. */
export function useStrengths() {
  const { games, loaded: gamesLoaded } = useGames();
  const [stats, , , statsShown] = usePuzzleStats();
  const [ratings, , , ratingsShown] = useRatings();
  const [linked] = useSynced<LinkedAccounts>("linkedAccounts", {});
  const report = useStrengthsFrom({ games, gamesLoaded, themes: stats.themes, puzzles: stats.solved + stats.failed, rating: ratings.bots.r, linked });
  return { ...report, ready: report.ready && statsShown && ratingsShown };
}
