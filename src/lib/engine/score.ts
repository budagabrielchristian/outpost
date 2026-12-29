import { Chess, type Square } from "chess.js";
import { winPercent } from "./engine";
import type { MoveClass, ReviewSummary } from "./review";

/**
 * Turns engine evals into move labels, accuracy and a playing-strength estimate.
 * No engine needed, so a saved review can be scored again when the rules change.
 */

/** Bump when the rules below change: older saved reviews are then scored again when opened. */
export const SCORE_VERSION = 2;

/** Within this many centipawns the game is still open. Moves in decided positions say little about strength. */
const OPEN = 400;
/** Fewer moves than this isn't enough to judge a player. */
const MIN_MOVES = 6;

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

export type Phase = "opening" | "middlegame" | "endgame";
export type MoveFact = {
  ply: number;
  color: "w" | "b";
  phase: Phase;
  accuracy: number;
  /** Centipawns lost, evals capped at ±10 pawns. */
  loss: number;
  /** Played while the game was undecided (or it threw a decided game away). */
  open: boolean;
  cls: MoveClass;
};

export function moveAccuracy(winLoss: number) {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * winLoss) - 3.1669));
}

export function combineAccuracy(list: number[]): number | null {
  if (list.length < MIN_MOVES) return null;
  const mean = list.reduce((a, b) => a + b, 0) / list.length;
  const harmonic = list.length / list.reduce((a, b) => a + 1 / Math.max(1, b), 0);
  return Math.round(((mean + harmonic) / 2) * 10) / 10;
}

/** Does this move leave the moved piece hanging (a real sacrifice)? */
function isSacrifice(after: Chess, to: Square, mover: "w" | "b", captured?: string): boolean {
  const piece = after.get(to);
  if (!piece || piece.type === "p" || piece.type === "k") return false;
  const opp = mover === "w" ? "b" : "w";
  const attackers = after.attackers(to, opp);
  if (!attackers.length) return false;
  const value = VALUE[piece.type];
  const gained = captured ? VALUE[captured] : 0;
  if (gained >= value) return false;
  const cheapest = Math.min(...attackers.map((sq) => VALUE[after.get(sq)?.type ?? "k"]));
  const defended = after.attackers(to, mover).length > 0;
  return cheapest < value || !defended;
}

function isOpen(before: number, after: number) {
  return Math.abs(before) <= OPEN || Math.abs(after) <= OPEN;
}

/** Endgame: six or fewer pieces left besides kings and pawns. */
function phaseAt(chess: Chess, ply: number): Phase {
  const pieces = chess.board().flat().filter((p) => p && p.type !== "p" && p.type !== "k").length;
  if (pieces <= 6) return "endgame";
  return ply < 20 ? "opening" : "middlegame";
}

/** Labels every move and measures it. `book[i]` says move i is known theory. */
export function scoreMoves(startFen: string, sans: string[], evals: number[], best: (string | null)[], book: boolean[]): MoveFact[] {
  const chess = new Chess(startFen);
  const facts: MoveFact[] = [];
  let lastCapture: Square | null = null;
  for (let i = 0; i < sans.length; i++) {
    const phase = phaseAt(chess, i);
    const inCheck = chess.isCheck();
    const m = chess.move(sans[i]);
    const sign = m.color === "w" ? 1 : -1;
    const before = winPercent(sign * evals[i]);
    const after = winPercent(sign * evals[i + 1]);
    const drop = Math.max(0, before - after);

    let cls: MoveClass;
    if (book[i]) cls = "book";
    else if (m.from + m.to + (m.promotion ?? "") === best[i]) cls = "best";
    else if (drop < 2) cls = "excellent";
    else if (drop < 5) cls = "good";
    else if (drop < 10) cls = "inaccuracy";
    else if (drop < 20) cls = "mistake";
    else cls = "blunder";

    // Missed punishing the opponent's mistake.
    const prev = facts[i - 1]?.cls;
    if ((cls === "inaccuracy" || cls === "mistake") && (prev === "mistake" || prev === "blunder") && drop >= 7) cls = "miss";

    // Brilliant: a sound sacrifice in a game that isn't won yet. Answering a check or taking back doesn't count.
    const recapture = !!m.captured && m.to === lastCapture;
    if ((cls === "best" || cls === "excellent") && !inCheck && !recapture && before < 90 && after >= 45 && isSacrifice(chess, m.to, m.color, m.captured)) {
      cls = "brilliant";
    }

    const cap = (v: number) => Math.max(-1000, Math.min(1000, v));
    facts.push({
      ply: i,
      color: m.color,
      phase,
      accuracy: cls === "book" ? 100 : moveAccuracy(drop),
      loss: Math.max(0, sign * (cap(evals[i]) - cap(evals[i + 1]))),
      open: isOpen(evals[i], evals[i + 1]),
      cls,
    });
    lastCapture = m.captured ? m.to : null;
  }
  return facts;
}

/** Accuracy per side, from moves that mattered. Null when there were too few to judge. */
export function accuracyOf(facts: MoveFact[]): { w: number | null; b: number | null } {
  const side = (c: "w" | "b") => combineAccuracy(facts.filter((f) => f.color === c && f.open).map((f) => f.accuracy));
  return { w: side("w"), b: side("b") };
}

/**
 * Rough playing strength shown in one game, per side: average centipawn loss over undecided,
 * non-book moves, pulled toward 1500 in short games because a handful of moves says little.
 */
export function strengthOf(facts: MoveFact[]): { w: number | null; b: number | null } {
  const side = (c: "w" | "b") => {
    const list = facts.filter((f) => f.color === c && f.open && f.cls !== "book").map((f) => f.loss);
    if (list.length < MIN_MOVES) return null;
    const acpl = list.reduce((a, b) => a + b, 0) / list.length;
    const raw = 3100 * Math.exp(-0.01 * acpl);
    const blended = 1500 + (raw - 1500) * (list.length / (list.length + 12));
    return Math.round(Math.max(400, Math.min(2800, blended)) / 25) * 25;
  };
  return { w: side("w"), b: side("b") };
}

/** The facts behind a saved review (book moves are remembered in its labels). */
export function factsOf(review: ReviewSummary, startFen: string, sans: string[]): MoveFact[] {
  return scoreMoves(startFen, sans, review.evals, review.best, review.classes.map((c) => c === "book"));
}

/** A saved review under today's rules. */
export function rescore(review: ReviewSummary, startFen: string, sans: string[]): ReviewSummary {
  if (review.version === SCORE_VERSION) return review;
  const facts = factsOf(review, startFen, sans);
  return { ...review, version: SCORE_VERSION, classes: facts.map((f) => f.cls), accuracy: accuracyOf(facts) };
}
