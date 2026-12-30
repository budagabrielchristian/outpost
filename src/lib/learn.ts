import { CHAPTERS } from "@/lib/learn-index";
import type { DailyItem } from "@/lib/daily";
import type { Puzzle } from "@/lib/puzzles";

/** The learning road: chapters of short lessons, with stops made from the player's own mistakes. */

export type Learn = {
  /** Chosen where to begin. */
  placed: boolean;
  /** First chapter of this player's road. The ones before it stay open. */
  start: number;
  /** Finished lessons, with the share found on the first try (0-100). */
  done: Record<string, number>;
  /** Exercises missed on the first try, newest first: "p:<puzzle>" or "s:<lesson>:<step>". */
  missed: string[];
  /** Puzzles already used, newest first. */
  seen: string[];
  /** First-try shares of the latest lessons, to set how hard the next puzzles are. */
  form: number[];
};
export const NO_LEARN: Learn = { placed: false, start: 0, done: {}, missed: [], seen: [], form: [] };

export const TOP = 2000;
const eloOf = (i: number) => CHAPTERS[i]?.elo ?? TOP;

export type Say = { t: "say"; fen: string; text: string; arrows?: string[]; last?: string; note?: string; black?: boolean; link?: [string, string] };
export type Pick = { t: "pick"; fen: string; text: string; options: string[]; answer: number; why: string };
export type Collect = { t: "collect"; fen: string; text: string; best: number };
export type Play = { t: "move"; fen: string; text: string; moves: string[]; why: string } | { t: "line"; fen: string; text: string; line: string[]; why: string };
export type Written = Say | Pick | Collect | Play | { t: "puzzles"; themes: string[]; n: number };
export type Mistake = Extract<DailyItem, { kind: "mistake" }>;
/** One thing on screen. `id` is what gets remembered when it is missed. */
export type Step = (Say | Pick | Collect | Play | { t: "puzzle"; puzzle: Puzzle } | { t: "mistake"; item: Mistake }) & { id?: string; from?: string };

let cache: Promise<Record<string, Written[]>> | null = null;
export function loadLessons() {
  cache ??= fetch("/data/learn.json")
    .then((r) => r.json() as Promise<Record<string, Written[]>>)
    .catch((e) => {
      cache = null;
      throw e;
    });
  return cache;
}

/* ───────────────────────── the road ───────────────────────── */

export type Stop = { id: string; title: string; chapter: number; own?: boolean };

/** Lessons in order, with a stop for the player's own mistakes halfway and at the end of each chapter. */
export const ROAD: Stop[][] = CHAPTERS.map((c, chapter) => {
  const stops: Stop[] = c.lessons.map((l) => ({ ...l, chapter }));
  stops.splice(3, 0, { id: `${c.id}-own1`, title: "Your mistakes", chapter, own: true });
  stops.push({ id: `${c.id}-own2`, title: "Your mistakes", chapter, own: true });
  return stops;
});
const ALL = new Map(ROAD.flat().map((s) => [s.id, s]));
export const ENDLESS: Stop = { id: "endless", title: "Keep climbing", chapter: CHAPTERS.length - 1, own: true };
export const findStop = (id: string) => (id === ENDLESS.id ? ENDLESS : ALL.get(id));

/** The next lesson: the first one not finished, from where this player began. */
export function nextStop(l: Learn): Stop {
  for (const stops of ROAD.slice(l.start)) {
    const s = stops.find((x) => l.done[x.id] === undefined);
    if (s) return s;
  }
  return ENDLESS;
}

export const chapterDone = (l: Learn, i: number) => ROAD[i].filter((s) => l.done[s.id] !== undefined).length;

/** Where the player stands on the road, as a level that climbs with every lesson. */
export function levelOf(l: Learn) {
  const next = nextStop(l);
  if (next === ENDLESS) return TOP;
  const i = next.chapter;
  return Math.round(eloOf(i) + ((eloOf(i + 1) - eloOf(i)) * chapterDone(l, i)) / ROAD[i].length);
}

export const chapterFor = (rating: number) => Math.max(0, CHAPTERS.findLastIndex((c) => c.elo <= rating));

/** Records a finished lesson. */
export function finishStop(l: Learn, id: string, r: { share: number; missed: string[]; fixed: string[]; puzzles: string[] }): Learn {
  const fixed = new Set(r.fixed);
  return {
    ...l,
    placed: true,
    done: { ...l.done, [id]: Math.max(r.share, l.done[id] ?? 0) },
    missed: [...new Set([...r.missed, ...l.missed.filter((m) => !fixed.has(m))])].slice(0, 60),
    seen: [...new Set([...r.puzzles, ...l.seen])].slice(0, 400),
    form: [r.share, ...l.form].slice(0, 3),
  };
}

/* ───────────────────────── building a lesson ───────────────────────── */

const isExercise = (s: { t: string }) => s.t !== "say" && s.t !== "puzzles";

function take(all: Puzzle[], used: Set<string>, target: number, themes?: string[]): Puzzle | null {
  // Early on, one move is enough to find. Longer lines come later.
  const long = themes?.includes("veryLong") ? 99 : target < 800 ? 2 : target < 1300 ? 4 : 6;
  const pool = all.filter((p) => !themes || p.themes.some((t) => themes.includes(t)));
  const fresh = pool.filter((p) => !used.has(p.id));
  const near = (list: Puzzle[]) => [...list].sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 8);
  const short = near(fresh.filter((p) => p.moves.length <= long));
  const list = short.length && Math.abs(short[0].rating - target) < 350 ? short : near(fresh.length ? fresh : pool);
  const p = list[Math.floor(Math.random() * list.length)];
  if (p) used.add(p.id);
  return p ?? null;
}

const puzzleStep = (puzzle: Puzzle | null, from?: string): Step[] => (puzzle ? [{ t: "puzzle", puzzle, id: `p:${puzzle.id}`, from }] : []);

/** A little harder after clean lessons, easier after rough ones. */
function nudge(l: Learn) {
  if (l.form.length < 2) return 0;
  const avg = l.form.reduce((a, b) => a + b, 0) / l.form.length;
  return avg >= 90 ? 100 : avg < 60 ? -100 : 0;
}

type Pool = { lessons: Record<string, Written[]>; puzzles: Puzzle[]; learn: Learn };

export function buildLesson(stop: Stop, { lessons, puzzles, learn }: Pool): Step[] {
  const used = new Set(learn.seen);
  const from = eloOf(stop.chapter);
  const to = eloOf(stop.chapter + 1);
  const written = lessons[stop.id] ?? [];
  const total = written.reduce((n, s) => n + (s.t === "puzzles" ? s.n : 0), 0);
  let n = 0;
  return written.flatMap((s, i): Step[] => {
    if (s.t !== "puzzles") return [{ ...s, ...(isExercise(s) ? { id: `s:${stop.id}:${i}` } : { from: stop.title }) }];
    return Array.from({ length: s.n }, () => {
      const target = Math.max(450, from + ((to - from) * n++) / Math.max(1, total) + nudge(learn));
      return puzzleStep(take(puzzles, used, target, s.themes));
    }).flat();
  });
}

export const OWN_SIZE = 6;

/** A lesson only this player gets: moves from their games, exercises they missed, then their weakest theme. */
export function buildOwn(stop: Stop, { lessons, puzzles, learn }: Pool, own: { mistakes: Mistake[]; theme?: { id: string; label: string }; rating: number }): Step[] {
  const used = new Set(learn.seen);
  const out: Step[] = own.mistakes.map((item) => ({ t: "mistake", item }));
  for (const id of learn.missed) {
    if (out.length >= OWN_SIZE - 1) break;
    const [kind, a, b] = id.split(":");
    if (kind === "p") {
      const p = puzzles.find((x) => x.id === a);
      if (p) out.push(...puzzleStep(p, "You missed this one before"));
    } else {
      const s = lessons[a]?.[Number(b)];
      if (s && s.t !== "puzzles" && s.t !== "say") out.push({ ...s, id, from: "You missed this one before" });
    }
  }
  const target = stop === ENDLESS ? Math.max(1800, own.rating) : Math.max(450, (eloOf(stop.chapter) + eloOf(stop.chapter + 1)) / 2 + nudge(learn));
  // The first chapters have no puzzles yet, so they repeat what was just learned.
  if (stop.chapter === 0) {
    const again = CHAPTERS[0].lessons.flatMap((l) => (lessons[l.id] ?? []).map((s, i) => ({ s, id: `s:${l.id}:${i}` })));
    const pool = again.filter((x) => isExercise(x.s) && learn.done[x.id.split(":")[1]] !== undefined && !out.some((o) => o.id === x.id)).sort(() => Math.random() - 0.5);
    for (const { s, id } of pool.slice(0, OWN_SIZE - out.length)) out.push({ ...(s as Pick | Collect | Play), id, from: "Once more" });
    return out;
  }
  const chapterThemes = CHAPTERS[stop.chapter].lessons.flatMap((l) => (lessons[l.id] ?? []).flatMap((s) => (s.t === "puzzles" ? s.themes : [])));
  while (out.length < OWN_SIZE) {
    const weak = own.theme && stop.chapter >= 3 && out.length % 2 === 0;
    const step = puzzleStep(take(puzzles, used, target, stop === ENDLESS && !weak ? undefined : weak ? [own.theme!.id] : chapterThemes), weak ? `Your weak spot: ${own.theme!.label.toLowerCase()}` : undefined);
    if (!step.length) break;
    out.push(...step);
  }
  return out;
}

export const TEST_SIZE = 6;
/** One slip is allowed. */
export const TEST_PASS = 5;

/** Checks that a player can skip to a chapter. */
export function buildTest(chapter: number, { lessons, puzzles, learn }: Pool): Step[] {
  const used = new Set(learn.seen);
  const before = CHAPTERS.slice(Math.max(0, chapter - 2), chapter).flatMap((c) => c.lessons);
  const written = before
    .flatMap((l) => (lessons[l.id] ?? []).map((s, i) => ({ s, id: `s:${l.id}:${i}` })))
    .filter((x) => isExercise(x.s))
    .sort(() => Math.random() - 0.5)
    .slice(0, chapter < 3 ? TEST_SIZE - (chapter > 1 ? 2 : 0) : 2)
    .map((x): Step => ({ ...(x.s as Pick | Collect | Play), id: x.id }));
  const themes = before.flatMap((l) => (lessons[l.id] ?? []).flatMap((s) => (s.t === "puzzles" ? s.themes : [])));
  while (written.length < TEST_SIZE) {
    const step = puzzleStep(take(puzzles, used, Math.max(500, eloOf(chapter)), themes.length ? themes : undefined));
    if (!step.length) break;
    written.push(...step);
  }
  return written;
}

/** The level test: each answer moves the next puzzle up or down, by less each time. */
export const LEVEL_STEPS = [300, 250, 200, 150, 125, 100, 75, 75];
export const LEVEL_START = 900;
export const levelAfter = (results: boolean[]) => results.reduce((r, ok, i) => r + (ok ? 1 : -1) * LEVEL_STEPS[i], LEVEL_START);
export function levelPuzzle(puzzles: Puzzle[], results: boolean[], used: string[]): Step[] {
  return puzzleStep(take(puzzles, new Set(used), Math.max(400, levelAfter(results))));
}
