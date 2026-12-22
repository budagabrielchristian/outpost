"use client";

import { Chess, type Square } from "chess.js";
import { getEngine, lineScore, winPercent } from "./engine";
import { isBookPosition, loadBook, openingFor } from "@/lib/openings";

export type MoveClass =
  | "brilliant"
  | "best"
  | "excellent"
  | "good"
  | "book"
  | "inaccuracy"
  | "mistake"
  | "miss"
  | "blunder";

export const CLASS_META: Record<MoveClass, { label: string; color: string; symbol: string }> = {
  brilliant: { label: "Brilliant", color: "#1fb5a6", symbol: "!!" },
  best: { label: "Best", color: "#6fae3f", symbol: "★" },
  excellent: { label: "Excellent", color: "#88b84f", symbol: "!" },
  good: { label: "Good", color: "#8e9e86", symbol: "✓" },
  book: { label: "Book", color: "#a5835f", symbol: "≡" },
  inaccuracy: { label: "Inaccuracy", color: "#e3b02a", symbol: "?!" },
  mistake: { label: "Mistake", color: "#ec8a2c", symbol: "?" },
  miss: { label: "Miss", color: "#e2685f", symbol: "✕" },
  blunder: { label: "Blunder", color: "#d73f36", symbol: "??" },
};

export const CLASS_ORDER: MoveClass[] = ["brilliant", "best", "excellent", "good", "book", "inaccuracy", "mistake", "miss", "blunder"];

export type ReviewSummary = {
  version: 1;
  depth: number;
  /** Score for White at every position, 0 = start (mates as ±(10000 − n)). */
  evals: number[];
  /** Engine's best move at every position before a move (UCI / SAN). */
  best: (string | null)[];
  bestSan: (string | null)[];
  classes: MoveClass[];
  accuracy: { w: number; b: number };
  opening: { eco: string; name: string } | null;
};

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

function moveAccuracy(winLoss: number) {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * winLoss) - 3.1669));
}

function combineAccuracy(list: number[]) {
  if (!list.length) return 100;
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

function legalUci(fen: string, uci: string) {
  try {
    new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
    return true;
  } catch {
    return false;
  }
}

/** A saved review belongs to this game: one entry per position, and every best move legal where it was found. */
export function reviewFits(review: ReviewSummary, startFen: string, sans: string[]) {
  if (review.evals.length !== sans.length + 1 || review.classes.length !== sans.length || review.best.length !== sans.length + 1) return false;
  try {
    const chess = new Chess(startFen);
    for (let i = 0; i <= sans.length; i++) {
      const b = review.best[i];
      if (b && !legalUci(chess.fen(), b)) return false;
      if (i < sans.length) chess.move(sans[i]);
    }
    return true;
  } catch {
    return false;
  }
}

export async function reviewGame(
  startFen: string,
  sans: string[],
  onProgress?: (done: number, total: number) => void,
  depth = 16,
  movetime = 450,
): Promise<ReviewSummary> {
  const engine = getEngine("analysis");
  const book = await loadBook().catch(() => null);

  const fens = [startFen];
  const ucis: string[] = [];
  const chess = new Chess(startFen);
  const moveInfo: { to: Square; captured?: string; color: "w" | "b" }[] = [];
  for (const san of sans) {
    const m = chess.move(san);
    ucis.push(m.from + m.to + (m.promotion ?? ""));
    moveInfo.push({ to: m.to, captured: m.captured, color: m.color });
    fens.push(chess.fen());
  }

  const evals: number[] = [];
  const best: (string | null)[] = [];
  const bestSan: (string | null)[] = [];
  for (let i = 0; i < fens.length; i++) {
    const pos = new Chess(fens[i]);
    if (pos.isCheckmate()) {
      evals.push(pos.turn() === "w" ? -10000 : 10000);
      best.push(null);
      bestSan.push(null);
    } else if (pos.isStalemate() || pos.isInsufficientMaterial()) {
      evals.push(0);
      best.push(null);
      bestSan.push(null);
    } else {
      let { bestmove, lines } = await engine.search(fens[i], { depth, movetime });
      // An answer that isn't legal here belongs to another position: ask again.
      if (bestmove && !legalUci(fens[i], bestmove)) ({ bestmove, lines } = await engine.search(fens[i], { depth, movetime }));
      if (bestmove && !legalUci(fens[i], bestmove)) {
        bestmove = null;
        lines = [];
      }
      evals.push(lines[0] ? lineScore(lines[0]) : 0);
      best.push(bestmove);
      let san: string | null = null;
      if (bestmove) {
        try {
          san = new Chess(fens[i]).move({ from: bestmove.slice(0, 2), to: bestmove.slice(2, 4), promotion: bestmove[4] || "q" }).san;
        } catch {
          san = null;
        }
      }
      bestSan.push(san);
    }
    onProgress?.(i + 1, fens.length);
  }

  const classes: MoveClass[] = [];
  const acc: Record<"w" | "b", number[]> = { w: [], b: [] };
  let inBook = true;
  for (let i = 0; i < sans.length; i++) {
    const mover = moveInfo[i].color;
    const sign = mover === "w" ? 1 : -1;
    const before = winPercent(sign * evals[i]);
    const after = winPercent(sign * evals[i + 1]);
    const loss = Math.max(0, before - after);

    let cls: MoveClass;
    inBook = inBook && !!book && i < 24 && isBookPosition(book, fens[i + 1]);
    if (inBook) {
      cls = "book";
    } else if (ucis[i] === best[i]) {
      cls = "best";
    } else if (loss < 2) cls = "excellent";
    else if (loss < 5) cls = "good";
    else if (loss < 10) cls = "inaccuracy";
    else if (loss < 20) cls = "mistake";
    else cls = "blunder";

    // Missed punishing the opponent's mistake.
    const prev = classes[i - 1];
    if ((cls === "inaccuracy" || cls === "mistake") && (prev === "mistake" || prev === "blunder") && loss >= 7) cls = "miss";

    // A sound sacrifice that keeps the position good.
    if ((cls === "best" || cls === "excellent") && after >= 45) {
      const pos = new Chess(fens[i + 1]);
      const big = VALUE[pos.get(moveInfo[i].to)?.type ?? "p"] >= 5;
      // Already-won positions only count for big (rook or queen) sacrifices.
      if ((before < 97 || big) && isSacrifice(pos, moveInfo[i].to, mover, moveInfo[i].captured)) cls = "brilliant";
    }

    classes.push(cls);
    acc[mover].push(cls === "book" ? 100 : moveAccuracy(loss));
  }

  return {
    version: 1,
    depth,
    evals,
    best,
    bestSan,
    classes,
    accuracy: { w: combineAccuracy(acc.w), b: combineAccuracy(acc.b) },
    opening: book ? openingFor(book, fens.slice(1)) : null,
  };
}

export function classCounts(review: ReviewSummary, startsWithBlack: boolean) {
  const counts: Record<"w" | "b", Record<MoveClass, number>> = {
    w: Object.fromEntries(CLASS_ORDER.map((c) => [c, 0])) as Record<MoveClass, number>,
    b: Object.fromEntries(CLASS_ORDER.map((c) => [c, 0])) as Record<MoveClass, number>,
  };
  review.classes.forEach((c, i) => {
    const color = (i % 2 === 0) !== startsWithBlack ? "w" : "b";
    counts[color][c]++;
  });
  return counts;
}

/**
 * Rough playing strength shown in one game, per side.
 * Average centipawn loss (book moves skipped, evals capped at ±10 pawns) maps to a rating,
 * then short games are pulled toward 1500 because a handful of moves says little.
 */
export function estimateRatings(summary: ReviewSummary, startFen: string): { w: number | null; b: number | null } {
  const whiteFirst = startFen.split(" ")[1] !== "b";
  const cap = (v: number) => Math.max(-1000, Math.min(1000, v));
  const loss = { w: [] as number[], b: [] as number[] };
  summary.classes.forEach((cls, i) => {
    if (cls === "book") return;
    const side = (i % 2 === 0) === whiteFirst ? "w" : "b";
    const before = cap(summary.evals[i]);
    const after = cap(summary.evals[i + 1]);
    loss[side].push(Math.max(0, side === "w" ? before - after : after - before));
  });
  const rate = (list: number[]) => {
    if (list.length < 5) return null;
    const acpl = list.reduce((a, b) => a + b, 0) / list.length;
    const raw = 3100 * Math.exp(-0.01 * acpl);
    const weight = list.length / (list.length + 12);
    const blended = 1500 + (raw - 1500) * weight;
    return Math.round(Math.max(400, Math.min(2800, blended)) / 25) * 25;
  };
  return { w: rate(loss.w), b: rate(loss.b) };
}
