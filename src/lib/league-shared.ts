// League rules: constants, types and the deterministic standings. Safe for server and client code.

import { levelBotId, rivalName } from "@/lib/engine/bot-data";

/* ───────────────────────── divisions ───────────────────────── */

export const DIVISIONS = [
  { id: "bronze", name: "Bronze", color: "#c08457" },
  { id: "silver", name: "Silver", color: "#aeb7c2" },
  { id: "gold", name: "Gold", color: "#e8b84a" },
  { id: "platinum", name: "Platinum", color: "#6fd0c4" },
  { id: "diamond", name: "Diamond", color: "#8ab4ff" },
  { id: "champion", name: "Champion", color: "#f3703c" },
] as const;

export const TOP = DIVISIONS.length - 1;
/** Eight players a division: you and seven rivals. Everyone plays everyone once a week. */
export const PLAYERS = 8;
export const RIVALS = PLAYERS - 1;
export const PROMOTE = 2; // top 2 move up
export const RELEGATE = 2; // bottom 2 move down
/** League games are rated and always played at this clock. */
export const LEAGUE_TC = { id: "10+0", label: "10 min", initial: 600_000, inc: 0 } as const;

/**
 * Where rivals' ratings sit around yours in each division. Bronze rivals are a little weaker so climbing out
 * feels earned but doable; from Gold up you meet your level, and the top divisions are stronger than you.
 */
const RATING_BAND: [number, number][] = [
  [-240, -40], // Bronze
  [-170, 30], // Silver
  [-110, 90], // Gold
  [-60, 140], // Platinum
  [-10, 190], // Diamond
  [40, 240], // Champion
];

/* ───────────────────────── state ───────────────────────── */

export type LeagueGame = { at: number; rival: number; botId: string; botRating: number; result: "win" | "draw" | "loss"; points: number };
export type WeekResult = { week: string; division: number; place: number; points: number; move: "up" | "down" | "stay" };
export type Trophy = { id: string; title: string; detail: string; division: number; week: string; at: number };

export type LeagueState = {
  week: string;
  division: number;
  /** Rating when the week began: fixes the rivals' strength for the week. */
  ratingAtStart: number;
  games: LeagueGame[];
  history: WeekResult[];
  trophies: Trophy[];
};

/** Win 3, draw 1, loss 0. */
export const leaguePoints = (result: LeagueGame["result"]) => (result === "win" ? 3 : result === "draw" ? 1 : 0);

/* ───────────────────────── rivals (deterministic) ───────────────────────── */

function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const COUNTRIES = ["RO", "DE", "ES", "IT", "FR", "PL", "NL", "HU", "PT", "SE", "CZ", "GR", "HR", "IE", "AT", "BG", "RS", "UA", "GB", "US"];

export type Rival = {
  index: number;
  n: number;
  name: string;
  /** A username, so rivals read like other people on the site. */
  handle: string;
  country: string;
  rating: number;
  botId: string;
  /** The color you play against them. */
  yourColor: "w" | "b";
};

export function rivalsFor(userId: string, state: Pick<LeagueState, "week" | "division" | "ratingAtStart">): Rival[] {
  const rand = rng(`${userId}:${state.week}:${state.division}`);
  const [lo, hi] = RATING_BAND[state.division] ?? RATING_BAND[0];
  const used = new Set<number>();
  const firstColor = rand() < 0.5 ? 0 : 1;
  return Array.from({ length: RIVALS }, (_, i) => {
    let n = Math.floor(rand() * 400);
    while (used.has(n % 20)) n = (n + 1) % 400; // seven different first names
    used.add(n % 20);
    // Spread the seven evenly through the band, with a little noise, so the table has a clear ladder.
    const spot = lo + ((hi - lo) * (i + 0.5)) / RIVALS + (rand() - 0.5) * 30;
    const rating = Math.max(300, Math.round((state.ratingAtStart + spot) / 10) * 10);
    const name = rivalName(n);
    const year = 80 + Math.floor(rand() * 26);
    return {
      index: i,
      n,
      name,
      handle: `${name
        .normalize("NFD")
        .toLowerCase()
        .replace(/[^a-z]/g, "")}${String(year % 100).padStart(2, "0")}`,
      country: COUNTRIES[Math.floor(rand() * COUNTRIES.length)],
      rating,
      botId: levelBotId(rating, n),
      yourColor: (i + firstColor) % 2 === 0 ? "w" : "b",
    };
  });
}

/** Monday 00:00 local of the current week, as ms. */
function weekStart(now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export function weekProgress(now = new Date()) {
  return Math.min(1, Math.max(0, (now.getTime() - weekStart(now)) / (7 * 86_400_000)));
}

/** A game between two rivals: when in the week it's played, and how it ends (from their ratings). */
export type RivalGame = { a: number; b: number; at: number; result: "a" | "b" | "draw" };

export function rivalGames(userId: string, state: Pick<LeagueState, "week" | "division">, rivals: Rival[]): RivalGame[] {
  const out: RivalGame[] = [];
  for (let a = 0; a < rivals.length; a++)
    for (let b = a + 1; b < rivals.length; b++) {
      const rand = rng(`${userId}:${state.week}:${state.division}:${a}-${b}`);
      const at = 0.02 + rand() * 0.93;
      const expA = 1 / (1 + 10 ** ((rivals[b].rating - rivals[a].rating) / 400));
      const draw = 0.16;
      const u = rand();
      const result = u < draw ? "draw" : u < draw + (1 - draw) * expA ? "a" : "b";
      out.push({ a, b, at, result });
    }
  return out.sort((x, y) => x.at - y.at);
}

/** Your games that count: the first one against each rival. */
export function countedGames(state: Pick<LeagueState, "games">) {
  const seen = new Set<number>();
  return state.games.filter((g) => (seen.has(g.rival) ? false : (seen.add(g.rival), true)));
}

export type StandingRow = {
  kind: "me" | "rival";
  name: string;
  rating: number;
  rival?: Rival;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number;
  /** Your result against this rival, once played. */
  vsMe?: LeagueGame["result"];
};

export function standings(userId: string, state: LeagueState, rivals: Rival[], progress: number, myName: string): StandingRow[] {
  const row = (kind: StandingRow["kind"], name: string, rating: number, rival?: Rival): StandingRow => ({
    kind,
    name,
    rating,
    rival,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    points: 0,
  });
  const rows = rivals.map((r) => row("rival", r.name, r.rating, r));
  const me = row("me", myName, state.ratingAtStart);
  const add = (x: StandingRow, res: "w" | "d" | "l") => {
    x.played++;
    if (res === "w") {
      x.won++;
      x.points += 3;
    } else if (res === "d") {
      x.drawn++;
      x.points += 1;
    } else x.lost++;
  };
  for (const g of rivalGames(userId, state, rivals)) {
    if (g.at > progress) break;
    add(rows[g.a], g.result === "a" ? "w" : g.result === "draw" ? "d" : "l");
    add(rows[g.b], g.result === "b" ? "w" : g.result === "draw" ? "d" : "l");
  }
  for (const g of countedGames(state)) {
    const r = rows[g.rival];
    if (!r) continue;
    add(me, g.result === "win" ? "w" : g.result === "draw" ? "d" : "l");
    add(r, g.result === "win" ? "l" : g.result === "draw" ? "d" : "w");
    r.vsMe = g.result;
  }
  // Ties: more wins first; then the rival goes first, so you have to beat the number, not match it.
  return [...rows, me].sort((a, b) => b.points - a.points || b.won - a.won || (a.kind === "me" ? 1 : b.kind === "me" ? -1 : 0));
}

/** Next rival to face: the first one in this week's order you haven't played. */
export function nextRival(state: LeagueState, rivals: Rival[]) {
  const done = new Set(state.games.map((g) => g.rival));
  return rivals.find((r) => !done.has(r.index)) ?? null;
}

/* ───────────────────────── week rollover ───────────────────────── */

export function finalize(userId: string, s: LeagueState, nextWeek: string, rating: number): LeagueState {
  const fresh = { week: nextWeek, ratingAtStart: Math.round(rating), games: [] as LeagueGame[] };
  if (!s.games.length) return { ...s, ...fresh }; // sat the week out: stay put
  const table = standings(userId, s, rivalsFor(userId, s), 1, "me");
  const place = table.findIndex((r) => r.kind === "me") + 1;
  const points = table.find((r) => r.kind === "me")!.points;
  const up = place <= PROMOTE && s.division < TOP;
  const down = place > table.length - RELEGATE && s.division > 0;
  const division = s.division + (up ? 1 : down ? -1 : 0);
  const trophies = [...s.trophies];
  const at = Date.now();
  const div = DIVISIONS[s.division].name;
  if (place === 1) {
    trophies.push({
      id: `${s.week}-won`,
      title: s.division === TOP ? "Champion of the week" : `${div} winner`,
      detail: `1st of ${PLAYERS} with ${points} points`,
      division: s.division,
      week: s.week,
      at,
    });
  }
  const reached = Math.max(s.division, ...s.history.map((h) => h.division + (h.move === "up" ? 1 : 0)));
  if (up && division > reached) {
    trophies.push({ id: `${s.week}-reach-${division}`, title: `Reached ${DIVISIONS[division].name}`, detail: `Promoted from ${div}`, division, week: s.week, at });
  }
  const counted = countedGames(s);
  if (counted.length === RIVALS && counted.every((g) => g.result === "win")) {
    trophies.push({ id: `${s.week}-perfect`, title: "Perfect week", detail: `Beat all ${RIVALS} rivals`, division: s.division, week: s.week, at });
  }
  return {
    ...fresh,
    division,
    history: [{ week: s.week, division: s.division, place, points, move: up ? "up" : down ? "down" : "stay" } as WeekResult, ...s.history].slice(0, 52),
    trophies,
  };
}
