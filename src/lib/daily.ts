import { savedReview } from "@/lib/engine/review";
import { factsOf } from "@/lib/engine/score";
import type { SavedGame } from "@/lib/data/games";
import { pickPuzzle, type Puzzle } from "@/lib/puzzles";
import type { Strengths } from "@/lib/strengths";
import { Chess } from "chess.js";

/** Five positions a day: homework from the coach, the player's own mistakes, then their weakest theme. */

export const DAILY_SIZE = 5;
const MAX_HOMEWORK = 3;
const MAX_MISTAKES = 2;

export type DailyItem =
  | { kind: "puzzle"; id: string; from: "homework" | "weak" | "mixed"; assignment?: string }
  | {
      kind: "mistake";
      /** `game:ply`, so a position the player has found doesn't come back. */
      key: string;
      gameId: string;
      ply: number;
      fen: string;
      best: string;
      played: string;
      /** Score for White before the move, to judge other good answers. */
      eval: number;
      opponent: string;
    };

export type Daily = {
  /** The day `items` belong to (YYYY-MM-DD, the player's own clock). */
  date: string;
  items: DailyItem[];
  /** One per finished item: solved on the first try? */
  results: boolean[];
  streak: number;
  /** Last day a session was finished. */
  last: string | null;
  /** Puzzles already done from each assigned set. */
  homework: Record<string, string[]>;
  /** Own mistakes the player has since found. */
  found: string[];
};

export const NO_DAILY: Daily = { date: "", items: [], results: [], streak: 0, last: null, homework: {}, found: [] };

export type PuzzleHomework = { id: string; ids: string[] };

export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dayBefore(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return dayKey(new Date(y, m - 1, d - 1));
}

/** Days in a row, still alive if the last one was today or yesterday. */
export function streakNow(d: Pick<Daily, "streak" | "last">, today = dayKey()) {
  return d.last === today || d.last === dayBefore(today) ? d.streak : 0;
}

export function doneToday(d: Daily, today = dayKey()) {
  return d.date === today && d.items.length > 0 && d.results.length >= d.items.length;
}

/** Positions where the player went wrong while the game was still open, newest games first. */
export function ownMistakes(games: SavedGame[], found: string[], max = MAX_MISTAKES): Extract<DailyItem, { kind: "mistake" }>[] {
  const skip = new Set(found);
  const out: Extract<DailyItem, { kind: "mistake" }>[] = [];
  for (const g of games) {
    if (out.length >= max) break;
    const review = savedReview(g.review, g.pgn);
    if (!review) continue;
    const c = new Chess();
    c.loadPgn(g.pgn);
    const startFen = c.getHeaders().FEN || new Chess().fen();
    const moves = c.history({ verbose: true });
    const worst = factsOf(review, startFen, moves.map((m) => m.san))
      .filter((f) => f.color === g.color && f.open && (f.cls === "blunder" || f.cls === "mistake" || f.cls === "miss"))
      .filter((f) => review.best[f.ply] && !skip.has(`${g.id}:${f.ply}`))
      .sort((a, b) => b.loss - a.loss)[0];
    if (!worst) continue;
    const m = moves[worst.ply];
    out.push({
      kind: "mistake",
      key: `${g.id}:${worst.ply}`,
      gameId: g.id,
      ply: worst.ply + 1,
      fen: m.before,
      best: review.best[worst.ply]!,
      played: m.san,
      eval: review.evals[worst.ply],
      opponent: g.opponentName,
    });
  }
  return out;
}

/** The puzzle theme behind the player's biggest weakness, if one points at a theme. */
export function weakTheme(weaknesses: Strengths["weaknesses"]) {
  for (const w of weaknesses) {
    const theme = /[?&]theme=(\w+)/.exec(w.href ?? "")?.[1];
    if (theme) return theme;
  }
  return undefined;
}

export function buildDaily(input: {
  state: Daily;
  today: string;
  games: SavedGame[];
  homework: PuzzleHomework[];
  puzzles: Puzzle[];
  rating: number;
  recent: string[];
  theme?: string;
}): Daily {
  const { state, today, puzzles } = input;
  const known = new Set(puzzles.map((p) => p.id));
  const items: DailyItem[] = [];

  for (const h of input.homework) {
    const done = new Set(state.homework[h.id] ?? []);
    for (const id of h.ids) {
      if (items.length >= MAX_HOMEWORK) break;
      if (known.has(id) && !done.has(id) && !items.some((i) => i.kind === "puzzle" && i.id === id)) items.push({ kind: "puzzle", id, from: "homework", assignment: h.id });
    }
  }
  items.push(...ownMistakes(input.games, state.found));

  const exclude = new Set([...input.recent, ...items.flatMap((i) => (i.kind === "puzzle" ? [i.id] : []))]);
  while (items.length < DAILY_SIZE) {
    const p = pickPuzzle(puzzles, input.rating, { theme: input.theme, exclude });
    if (!p) break;
    exclude.add(p.id);
    items.push({ kind: "puzzle", id: p.id, from: input.theme ? "weak" : "mixed" });
  }
  // Homework that is finished or gone no longer needs its record.
  const open = new Set(input.homework.map((h) => h.id));
  const homework = Object.fromEntries(Object.entries(state.homework).filter(([id]) => open.has(id)));
  return { ...state, date: today, items, results: [], homework };
}

/** Any training counts for the day: a lesson on the road moves the same streak. */
export function keepStreak(d: Daily, today = dayKey()): Daily {
  return d.last === today ? d : { ...d, streak: d.last === dayBefore(today) ? d.streak + 1 : 1, last: today };
}

/** Records one finished item. The last one of the day moves the streak. */
export function finishItem(d: Daily, solved: boolean): Daily {
  const item = d.items[d.results.length];
  if (!item) return d;
  const results = [...d.results, solved];
  const next: Daily = { ...d, results };
  if (item.kind === "puzzle" && item.assignment) {
    next.homework = { ...d.homework, [item.assignment]: [...new Set([...(d.homework[item.assignment] ?? []), item.id])] };
  }
  if (item.kind === "mistake" && solved) next.found = [item.key, ...d.found].slice(0, 300);
  return results.length >= d.items.length ? keepStreak(next, d.date) : next;
}
