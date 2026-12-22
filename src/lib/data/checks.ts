import "server-only";
import { NEW_RATING, type Rating } from "@/lib/rating";
import { DIVISIONS, TOP, finalize, leaguePoints, rivalsFor, type LeagueGame, type LeagueState } from "@/lib/league-shared";

/** Values the server saves only after checking them (see migration 0005). */
export const CHECKED_KEYS = ["ratings", "botLeague"] as const;
export type CheckedKey = (typeof CHECKED_KEYS)[number];

type Ratings = { bots: Rating; puzzles: Rating };
type Verdict = { ok: true } | { ok: false; why: string };
const yes: Verdict = { ok: true };
const no = (why: string): Verdict => ({ ok: false, why });

const num = (x: unknown, lo: number, hi: number) => typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;
const int = (x: unknown, lo: number, hi: number) => num(x, lo, hi) && Number.isInteger(x);

/** Most a rating can move over these games: new ratings move a lot, settled ones little. */
function maxMove(fromGames: number, toGames: number) {
  let m = 0;
  for (let i = fromGames; i < toGames; i++) m += i < 5 ? 350 : i < 20 ? 150 : 80;
  return m + 0.5;
}

function checkRating(prev: Rating | null, next: unknown, start: number): Verdict {
  const r = next as Rating;
  if (!r || !num(r.r, 100, 3300) || !num(r.rd, 25, 350) || !num(r.vol, 0, 1) || !int(r.games, 0, 1_000_000)) return no("bad rating");
  const isReset = r.games === 0 && Math.abs(r.r - start) < 0.5;
  if (isReset) return yes;
  const from = prev && prev.games <= r.games ? prev : null;
  if (prev && !from) return no("games went down");
  const base = from ? from.r : start;
  const g0 = from ? from.games : 0;
  if (r.games - g0 > 300) return no("too many games at once");
  if (Math.abs(r.r - base) > maxMove(g0, r.games)) return no("rating moved too far");
  return yes;
}

export function checkRatings(prev: Ratings | null, next: unknown): Verdict {
  const n = next as Ratings;
  if (!n || typeof n !== "object") return no("bad ratings");
  const a = checkRating(prev?.bots ?? null, n.bots, NEW_RATING.r);
  if (!a.ok) return a;
  return checkRating(prev?.puzzles ?? null, n.puzzles, 1000);
}

/* ───────────────────────── league ───────────────────────── */

const WEEK = /^\d{4}-W\d{2}$/;
const RESULTS = new Set(["win", "draw", "loss"]);
const strip = (s: LeagueState) => ({
  division: s.division,
  history: s.history,
  trophies: s.trophies.map((t) => ({ ...t, at: 0 })),
});

function shape(s: LeagueState): boolean {
  return (
    !!s &&
    typeof s.week === "string" &&
    WEEK.test(s.week) &&
    int(s.division, 0, TOP) &&
    num(s.ratingAtStart, 100, 3300) &&
    Array.isArray(s.games) &&
    s.games.length <= 300 &&
    Array.isArray(s.history) &&
    s.history.length <= 52 &&
    Array.isArray(s.trophies) &&
    s.trophies.length <= 1000
  );
}

/** Each new league game must be against this week's rivals, with the points the rules give. */
function gamesOk(userId: string, s: LeagueState, fresh: LeagueGame[]): boolean {
  const rivals = rivalsFor(userId, s);
  // Round robin: one game against each rival a week.
  const before = new Set(s.games.slice(0, s.games.length - fresh.length).map((g) => g.rival));
  return fresh.every((g) => {
    const r = rivals[g.rival];
    if (!r || g.botId !== r.botId || g.botRating !== r.rating || !RESULTS.has(g.result) || !num(g.at, 0, 1e14)) return false;
    if (before.has(g.rival)) return false;
    before.add(g.rival);
    return g.points === leaguePoints(g.result);
  });
}

export function checkLeague(userId: string, prev: LeagueState | null, next: unknown, ratingNow: number | null): Verdict {
  const n = next as LeagueState;
  if (!shape(n)) return no("bad league");
  if (!prev || !shape(prev)) {
    // A brand-new league: Bronze, nothing earned yet.
    if (n.division !== 0 || n.history.length || n.trophies.length) return no("new league must start in Bronze");
    return gamesOk(userId, n, n.games) ? yes : no("bad games");
  }
  if (n.week === prev.week) {
    if (n.division !== prev.division || n.ratingAtStart !== prev.ratingAtStart) return no("division changed mid-week");
    if (JSON.stringify(n.history) !== JSON.stringify(prev.history) || JSON.stringify(n.trophies) !== JSON.stringify(prev.trophies))
      return no("history changed mid-week");
    if (n.games.length < prev.games.length || JSON.stringify(n.games.slice(0, prev.games.length)) !== JSON.stringify(prev.games))
      return no("games were rewritten");
    return gamesOk(userId, n, n.games.slice(prev.games.length)) ? yes : no("bad games");
  }
  if (n.week < prev.week) return no("week went backwards");
  // A new week: the server works out the standings itself and the result must match.
  if (ratingNow !== null && Math.abs(n.ratingAtStart - ratingNow) > 200) return no("starting rating doesn't match");
  const expected = finalize(userId, prev, n.week, n.ratingAtStart);
  if (JSON.stringify(strip(expected)) !== JSON.stringify(strip(n))) return no("week result doesn't match the standings");
  if (n.games.length) return gamesOk(userId, n, n.games) ? yes : no("bad games");
  return yes;
}

export const divisionName = (d: number) => DIVISIONS[d]?.name ?? "?";
