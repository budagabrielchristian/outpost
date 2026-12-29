import { Chess, DEFAULT_POSITION } from "chess.js";
import { savedReview, type ReviewSummary } from "@/lib/engine/review";
import { factsOf, type Phase } from "@/lib/engine/score";
import { GUIDES } from "@/lib/guide-index";
import { openingFor, type loadBook } from "@/lib/openings";
import { OPENING_PICKS, type OpeningPick, type Slot, type Style } from "@/lib/opening-picks";
import { THEMES } from "@/lib/puzzles";

/** What a player is good at, what costs them points, and what to do about it. Everything comes from their own games and puzzles. */

type Book = Awaited<ReturnType<typeof loadBook>>;
type Color = "w" | "b";
type Result = "win" | "loss" | "draw";

export type GameInput = { id: string; pgn: string; color: Color; result: Result; review?: ReviewSummary | null };
export type ThemeStats = Record<string, { s: number; f: number }>;

export type ThemeRow = { id: string; label: string; solved: number; tries: number; rate: number };
export type PhaseRow = { id: Phase; label: string; moves: number; accuracy: number; errors: number };
export type OpeningRow = { name: string; color: Color; slot: Slot | null; win: number; draw: number; loss: number; games: number; score: number; moves: string[] };
export type Suggestion = { slot: Slot; keep: OpeningRow | null; pick: OpeningPick | null; reason: string };
export type Note = { kind: "theme" | "phase" | "opening" | "winning" | "color"; title: string; detail: string; href?: string; action?: string };

export type Strengths = {
  games: number;
  reviewed: number;
  puzzles: number;
  themes: ThemeRow[];
  /** Solve rate over every theme, so each one is compared with the player and not with a fixed bar. */
  usual: number;
  phases: PhaseRow[];
  openings: OpeningRow[];
  winning: { had: number; won: number };
  suggestions: Suggestion[];
  strengths: Note[];
  weaknesses: Note[];
};

/** How much data each part needs before it says anything. */
export const NEEDS = { themeTries: 4, themes: 3, phaseMoves: 12, openingGames: 3, winningGames: 3 };

/** Points of accuracy between the best and worst part of the game before it counts as a weakness. */
export const PHASE_GAP = 5;

const PHASES: { id: Phase; label: string }[] = [
  { id: "opening", label: "Opening" },
  { id: "middlegame", label: "Middlegame" },
  { id: "endgame", label: "Endgame" },
];
const SHARP = ["fork", "sacrifice", "discoveredAttack", "kingsideAttack", "attraction", "deflection", "doubleCheck"];
const SOLID = ["endgame", "rookEndgame", "pawnEndgame", "promotion", "hangingPiece", "trappedPiece"];
const ERRORS = new Set(["mistake", "blunder", "miss"]);

const pc = (x: number) => `${Math.round(x * 100)}%`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Our own guide when the line has one for this side, or the explorer opened on the line. */
export function openingLink(moves: string[], color: Color) {
  const line = moves.join(" ");
  const guide = GUIDES.filter((g) => g.side === color && `${line} `.startsWith(`${g.moves} `)).sort((a, b) => b.moves.length - a.moves.length)[0];
  return guide ? `/openings?open=${guide.slug}` : `/openings?line=${encodeURIComponent(moves.join(","))}&side=${color}`;
}

export function themeRows(themes: ThemeStats | undefined): { rows: ThemeRow[]; usual: number } {
  const all = THEMES.map((t) => {
    const v = themes?.[t.id] ?? { s: 0, f: 0 };
    const tries = v.s + v.f;
    return { id: t.id, label: t.label, solved: v.s, tries, rate: tries ? v.s / tries : 0 };
  });
  const tries = all.reduce((a, t) => a + t.tries, 0);
  const usual = tries ? all.reduce((a, t) => a + t.solved, 0) / tries : 0;
  return { rows: all.filter((t) => t.tries >= NEEDS.themeTries), usual };
}

function slotOf(color: Color, first?: string): Slot | null {
  if (color === "w") return "white";
  return first === "e4" ? "e4" : first === "d4" ? "d4" : null;
}

type Digest = { startFen: string; sans: string[]; fens: string[]; review: ReviewSummary | null; facts: ReturnType<typeof factsOf> };

const digests = new Map<string, Digest | null>();
const digestKey = (g: GameInput) => `${g.review ? `${g.review.version ?? 0}.${g.review.evals.length}` : ""}|${g.pgn}`;

/** Reading a game's moves is the slow part of the report, so each game is read once per visit. */
function digest(g: GameInput): Digest | null {
  const key = digestKey(g);
  let d = digests.get(key);
  if (d !== undefined) return d;
  d = null;
  try {
    const chess = new Chess();
    chess.loadPgn(g.pgn);
    const history = chess.history({ verbose: true });
    if (history.length >= 2) {
      const startFen = chess.getHeaders().FEN || DEFAULT_POSITION;
      const sans = history.map((m) => m.san);
      const review = savedReview(g.review, g.pgn);
      d = { startFen, sans, review, fens: history.slice(0, 24).map((m) => m.after), facts: review ? factsOf(review, startFen, sans) : [] };
    }
  } catch {
    /* unreadable game: leave it out */
  }
  digests.set(key, d);
  return d;
}

/** The first moves of a game and the position after each, for comparing with theory. */
export function openingSteps(g: GameInput): { startFen: string; sans: string[]; fens: string[] } | null {
  return digest(g);
}

/** Reads the games a few milliseconds at a time, so the page stays smooth. Resolves false if stopped. */
export async function readGames(games: GameInput[], stopped: () => boolean): Promise<boolean> {
  let since = performance.now();
  for (const g of games) {
    if (digests.has(digestKey(g))) continue;
    if (performance.now() - since > 8) {
      await new Promise((r) => setTimeout(r));
      since = performance.now();
    }
    if (stopped()) return false;
    digest(g);
  }
  return !stopped();
}

export function buildStrengths(input: { games: GameInput[]; themes?: ThemeStats; puzzles?: number; rating?: number; book: Book | null }): Strengths {
  const { rows: themes, usual } = themeRows(input.themes);
  const puzzles = input.puzzles ?? 0;

  const phase: Record<Phase, { sum: number; n: number; errors: number }> = {
    opening: { sum: 0, n: 0, errors: 0 },
    middlegame: { sum: 0, n: 0, errors: 0 },
    endgame: { sum: 0, n: 0, errors: 0 },
  };
  const groups = new Map<string, OpeningRow>();
  const winning = { had: 0, won: 0 };
  let games = 0;
  let reviewed = 0;

  for (const g of input.games) {
    const d = digest(g);
    if (!d) continue;
    games++;
    const { startFen, sans, fens, review } = d;

    if (review) {
      reviewed++;
      for (const f of d.facts) {
        // Known theory is always 100%, so it would make every opening look strong.
        if (f.color !== g.color || !f.open || f.cls === "book") continue;
        const p = phase[f.phase];
        p.sum += f.accuracy;
        p.n++;
        if (ERRORS.has(f.cls)) p.errors++;
      }
      // Clearly winning (three pawns or more) at some point before the last move.
      const sign = g.color === "w" ? 1 : -1;
      if (review.evals.slice(0, -1).some((e) => sign * e >= 300)) {
        winning.had++;
        if (g.result === "win") winning.won++;
      }
    }

    if (input.book && startFen === DEFAULT_POSITION) {
      const name = openingFor(input.book, fens)?.name.split(":")[0].split(",")[0];
      if (name) {
        const slot = slotOf(g.color, sans[0]);
        const key = `${g.color}|${slot}|${name}`;
        let row = groups.get(key);
        if (!row) {
          // The shortest run of moves that already has this name.
          const cut = fens.findIndex((_, i) => openingFor(input.book!, fens.slice(0, i + 1))?.name.split(":")[0].split(",")[0] === name);
          row = { name, color: g.color, slot, win: 0, draw: 0, loss: 0, games: 0, score: 0, moves: sans.slice(0, cut + 1) };
          groups.set(key, row);
        }
        row[g.result]++;
        row.games++;
        row.score = (row.win + row.draw / 2) / row.games;
      }
    }
  }

  const phases = PHASES.map(({ id, label }) => ({
    id,
    label,
    moves: phase[id].n,
    accuracy: phase[id].n ? phase[id].sum / phase[id].n : 0,
    errors: phase[id].errors,
  })).filter((p) => p.moves >= NEEDS.phaseMoves);
  const openings = [...groups.values()].sort((a, b) => b.games - a.games || b.score - a.score);

  const base = { games, reviewed, puzzles, themes, usual, phases, openings, winning };
  return { ...base, suggestions: suggest(openings, input.themes, input.rating ?? 1200), ...notes(base) };
}

/* ───────────────────────── strengths and weaknesses ───────────────────────── */

function notes(s: Omit<Strengths, "suggestions" | "strengths" | "weaknesses">): { strengths: Note[]; weaknesses: Note[] } {
  const good: (Note & { w: number })[] = [];
  const bad: (Note & { w: number })[] = [];

  if (s.themes.length >= NEEDS.themes) {
    // Few tries pull a theme toward the player's usual rate, so one unlucky puzzle isn't a weakness.
    const gap = (t: ThemeRow) => ((t.rate - s.usual) * t.tries) / (t.tries + 4);
    const sorted = [...s.themes].sort((a, b) => gap(a) - gap(b));
    for (const t of sorted.slice(0, 2)) {
      if (gap(t) > -0.06) continue;
      bad.push({ w: -gap(t) * 2, kind: "theme", title: t.label, detail: `${pc(t.rate)} of these puzzles solved, against ${pc(s.usual)} overall.`, href: `/puzzles?theme=${t.id}`, action: "Train this theme" });
    }
    for (const t of sorted.slice(-2).reverse()) {
      if (gap(t) < 0.06) continue;
      good.push({ w: gap(t) * 2, kind: "theme", title: t.label, detail: `${pc(t.rate)} of these puzzles solved, against ${pc(s.usual)} overall.` });
    }
  }

  if (s.phases.length >= 2) {
    const sorted = [...s.phases].sort((a, b) => a.accuracy - b.accuracy);
    const low = sorted[0];
    const high = sorted.at(-1)!;
    const gap = high.accuracy - low.accuracy;
    if (gap >= PHASE_GAP) {
      const train = {
        opening: { href: "/openings", action: "Study openings" },
        middlegame: { href: "/puzzles", action: "Solve puzzles" },
        endgame: { href: "/puzzles?theme=endgame", action: "Train endgames" },
      }[low.id];
      bad.push({ w: gap / 20, kind: "phase", title: `The ${low.label.toLowerCase()}`, detail: `${low.accuracy.toFixed(0)}% accurate here, against ${high.accuracy.toFixed(0)}% in the ${high.label.toLowerCase()}.`, ...train });
      good.push({ w: gap / 20, kind: "phase", title: `The ${high.label.toLowerCase()}`, detail: `${high.accuracy.toFixed(0)}% accurate, the best part of the game.` });
    }
  }

  const known = s.openings.filter((o) => o.games >= NEEDS.openingGames);
  const as = (o: OpeningRow) => (o.color === "w" ? "White" : "Black");
  const worst = [...known].sort((a, b) => a.score - b.score)[0];
  if (worst && worst.score < 0.45) {
    bad.push({ w: (0.5 - worst.score) * 1.4, kind: "opening", title: worst.name, detail: `Scores ${pc(worst.score)} in ${plural(worst.games, "game")} as ${as(worst)}.`, href: openingLink(worst.moves, worst.color), action: "Study this opening" });
  }
  const top = [...known].sort((a, b) => b.score - a.score)[0];
  if (top && top.score > 0.55) good.push({ w: (top.score - 0.5) * 1.4, kind: "opening", title: top.name, detail: `Scores ${pc(top.score)} in ${plural(top.games, "game")} as ${as(top)}.` });

  if (s.winning.had >= NEEDS.winningGames) {
    const rate = s.winning.won / s.winning.had;
    const detail = `Won ${s.winning.won} of ${s.winning.had} reviewed games that were clearly winning.`;
    if (rate < 0.7) bad.push({ w: 0.9 - rate, kind: "winning", title: "Finishing won games", detail, href: "/puzzles?theme=endgame", action: "Train endgames" });
    else if (rate >= 0.85) good.push({ w: rate - 0.6, kind: "winning", title: "Finishing won games", detail });
  }

  const clean = (list: (Note & { w: number })[]) =>
    list
      .sort((a, b) => b.w - a.w)
      // Two notes that send you to the same exercise are one weakness.
      .filter((n, i, all) => !n.href || all.findIndex((x) => x.href === n.href) === i)
      .slice(0, 3)
      .map((n): Note => ({ kind: n.kind, title: n.title, detail: n.detail, href: n.href, action: n.action }));
  return { strengths: clean(good), weaknesses: clean(bad) };
}

/* ───────────────────────── openings to learn ───────────────────────── */

function styleOf(themes: ThemeStats | undefined): { style: Style; reason: string } | null {
  const rate = (ids: string[]) => {
    const s = ids.reduce((a, id) => a + (themes?.[id]?.s ?? 0), 0);
    const n = ids.reduce((a, id) => a + (themes?.[id]?.s ?? 0) + (themes?.[id]?.f ?? 0), 0);
    return n >= 6 ? s / n : null;
  };
  const sharp = rate(SHARP);
  const solid = rate(SOLID);
  if (sharp === null || solid === null || Math.abs(sharp - solid) < 0.03) return null;
  return sharp > solid
    ? { style: "sharp", reason: `Solves ${pc(sharp)} of attacking puzzles and ${pc(solid)} of technical ones, so open positions fit.` }
    : { style: "solid", reason: `Solves ${pc(solid)} of technical puzzles and ${pc(sharp)} of attacking ones, so steady positions fit.` };
}

export function suggest(openings: OpeningRow[], themes: ThemeStats | undefined, rating: number): Suggestion[] {
  const taste = styleOf(themes);
  return (["white", "e4", "d4"] as Slot[]).map((slot) => {
    const played = openings.filter((o) => o.slot === slot && o.games >= NEEDS.openingGames);
    const keep = [...played].sort((a, b) => b.score - a.score || b.games - a.games)[0];
    if (keep && keep.score >= 0.5) return { slot, keep, pick: null, reason: `It works: ${pc(keep.score)} in ${plural(keep.games, "game")}.` };

    const fits = OPENING_PICKS.filter((p) => p.slot === slot && p.from <= Math.max(rating, 900) && !played.some((o) => o.name === p.name));
    const pick = fits.find((p) => p.style === (taste?.style ?? "solid")) ?? fits[0] ?? null;
    const reason = keep ? `The ${keep.name} scores only ${pc(keep.score)}, so try something else here.` : (taste?.reason ?? "A sound first choice until there are more games and puzzles to go on.");
    return { slot, keep: null, pick, reason };
  });
}
