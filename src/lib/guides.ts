"use client";

import { Chess, DEFAULT_POSITION, type Square } from "chess.js";
import { getEngine, lineScore } from "@/lib/engine/engine";
import { toPlayed, type PlayedMove } from "@/lib/chess/useGame";
import { positionKey } from "@/lib/openings";
import { GUIDES, type GuideCard } from "@/lib/guide-index";

/**
 * Our own opening guides. The text lives in content/openings; scripts/build-guides.mjs checks every
 * line with Stockfish and writes the files read here.
 */

export type Lesson = { name: string; moves: string[]; notes: string[] };
/** `bad` is the index of the mistake; everything after it is the punishment. */
export type Trap = { name: string; moves: string[]; bad: number; idea: string };
/** `notes` are keyed by move index, counted from 0. */
export type ModelGame = { white: string; black: string; year: number; result: string; moves: string[]; about: string; notes: Record<string, string> };
export type Guide = Omit<GuideCard, "moves" | "lessons" | "traps" | "game"> & {
  moves: string[];
  structure: string;
  white: string[];
  black: string[];
  mistakes: string[];
  lessons: Lesson[];
  traps: Trap[];
  game?: ModelGame;
  reading: { title: string; site: string; url: string }[];
  videos: { id: string; title: string; channel: string }[];
  studies: { id: string; title: string }[];
  books: { title: string; author: string }[];
};

export { GUIDES, type GuideCard };

const loading = new Map<string, Promise<Guide>>();
export function loadGuide(slug: string): Promise<Guide> {
  let p = loading.get(slug);
  if (!p) {
    p = fetch(`/data/guides/${slug}.json`).then((r) => {
      if (!r.ok) throw new Error("No such guide");
      return r.json() as Promise<Guide>;
    });
    loading.set(slug, p);
    p.catch(() => loading.delete(slug));
  }
  return p;
}

let byPosition: Map<string, GuideCard> | null = null;
/** The deepest guide along a sequence of positions (FENs after each move, oldest first). */
export function guideAt(fens: string[]): GuideCard | null {
  if (!byPosition) {
    byPosition = new Map();
    for (const g of GUIDES) {
      const c = new Chess();
      for (const m of g.moves.split(" ")) c.move(m);
      byPosition.set(positionKey(c.fen()), g);
    }
  }
  for (let i = fens.length - 1; i >= 0; i--) {
    const g = byPosition.get(positionKey(fens[i]));
    if (g) return g;
  }
  return null;
}

/* ───────────────────────── what people play ───────────────────────── */

export type Source = "masters" | "club";
export type MoveStat = { san: string; games: number; share: number; white: number; draw: number; black: number };
export type Stats = Record<Source, { games: number; pos: Record<string, string> }>;

let statsPromise: Promise<Stats> | null = null;
/** Counted from Lichess's public game files by scripts/build-stats.mjs. */
export function loadStats(): Promise<Stats> {
  statsPromise ??= fetch("/data/stats.json")
    .then((r) => r.json() as Promise<Stats>)
    .catch((e) => {
      statsPromise = null;
      throw e;
    });
  return statsPromise;
}

/** The moves played from a position, most popular first. Empty when there are too few games to say. */
export function movesPlayed(stats: Stats, source: Source, fen: string): MoveStat[] {
  const row = stats[source].pos[positionKey(fen)];
  if (!row) return [];
  const p = row.split(" ");
  const out: MoveStat[] = [];
  for (let i = 0; i < p.length; i += 4) {
    const white = Number(p[i + 2]);
    const draw = Number(p[i + 3]);
    out.push({ san: p[i], games: Number(p[i + 1]), share: 0, white, draw, black: Math.max(0, 100 - white - draw) });
  }
  const all = out.reduce((a, m) => a + m.games, 0);
  for (const m of out) m.share = m.games / all;
  return out;
}

/* ───────────────────────── moves ───────────────────────── */

export function replay(sans: string[], startFen = DEFAULT_POSITION): PlayedMove[] {
  const c = new Chess(startFen);
  return sans.map((san) => toPlayed(c.move(san), c));
}

/** "1.e4 e5 2.Nf3" */
export function lineText(sans: string[]) {
  return sans.map((m, i) => (i % 2 ? m : `${i / 2 + 1}.${m}`)).join(" ");
}

/** "5.c3" or "5...Nf6" for the move at this index. */
export function moveText(sans: string[], i: number) {
  return `${Math.floor(i / 2) + 1}${i % 2 ? "..." : "."}${sans[i]}`;
}

export function squaresOf(fen: string, san: string): { from: Square; to: Square } | null {
  try {
    const m = new Chess(fen).move(san);
    return { from: m.from, to: m.to };
  } catch {
    return null;
  }
}

/* ───────────────────────── engine ───────────────────────── */

export type Verdict = { cp: number; best: string | null };

/** Stockfish's view of a position, in centipawns for White. Null when the search was stopped. */
export async function judge(fen: string, movetime: number): Promise<Verdict | null> {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { cp: c.turn() === "w" ? -10000 : 10000, best: null };
  if (c.isDraw()) return { cp: 0, best: null };
  const r = await getEngine("openings").search(fen, { movetime });
  if (!r.lines[0] || !r.bestmove) return null;
  const m = c.move({ from: r.bestmove.slice(0, 2), to: r.bestmove.slice(2, 4), promotion: r.bestmove[4] });
  return { cp: lineScore(r.lines[0]), best: m.san };
}

/** Throws out lines Stockfish disagrees with: key lines with a bad move, and traps that don't win anything. */
export async function soundLines<T extends { moves: string[] }>(start: string[], lines: T[], trap: boolean): Promise<T[]> {
  const base = replay(start).at(-1)?.fen ?? DEFAULT_POSITION;
  const kept: T[] = [];
  for (const l of lines) {
    if (!l.moves.length) continue;
    const played = replay(l.moves, base);
    const evals: number[] = [];
    for (const fen of [base, ...played.map((m) => m.fen)]) {
      const v = await judge(fen, 120);
      if (!v) break;
      evals.push(Math.max(-1000, Math.min(1000, v.cp)));
    }
    if (evals.length !== played.length + 1) continue;
    const loss = played.map((m, i) => (m.color === "w" ? evals[i] - evals[i + 1] : evals[i + 1] - evals[i]));
    if (!trap) {
      if (loss.every((x) => x < 120)) kept.push(l);
      continue;
    }
    const bad = loss.findIndex((x) => x >= 80);
    const end = evals.at(-1)!;
    if (bad >= 0 && (played[bad].color === "w" ? -end : end) >= 120) kept.push(l);
  }
  return kept;
}
