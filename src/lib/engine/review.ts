"use client";

import { Chess } from "chess.js";
import { getEngine, lineScore } from "./engine";
import { SCORE_VERSION, accuracyOf, factsOf, rescore, scoreMoves, strengthOf } from "./score";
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
  /** Which scoring rules made the labels and accuracy (see score.ts). */
  version: number;
  depth: number;
  /** Score for White at every position, 0 = start (mates as ±(10000 − n)). */
  evals: number[];
  /** Engine's best move at every position before a move (UCI / SAN). */
  best: (string | null)[];
  bestSan: (string | null)[];
  classes: MoveClass[];
  /** Over moves played while the game was undecided. Null: too few of them to judge. */
  accuracy: { w: number | null; b: number | null };
  opening: { eco: string; name: string } | null;
};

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

/**
 * A saved review, ready to show: scored under today's rules, or null when it doesn't belong to this game.
 * (Older reviews could be shifted by a move, when an engine answer was taken for the wrong position.)
 */
export function savedReview(review: ReviewSummary | null | undefined, pgn: string): ReviewSummary | null {
  if (!review) return null;
  try {
    const c = new Chess();
    c.loadPgn(pgn);
    const startFen = c.getHeaders().FEN || new Chess().fen();
    const sans = c.history();
    return reviewFits(review, startFen, sans) ? rescore(review, startFen, sans) : null;
  } catch {
    return null;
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
  const chess = new Chess(startFen);
  for (const san of sans) {
    chess.move(san);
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

  let inBook = true;
  const known = sans.map((_, i) => (inBook = inBook && !!book && i < 24 && isBookPosition(book, fens[i + 1])));
  const facts = scoreMoves(startFen, sans, evals, best, known);

  return {
    version: SCORE_VERSION,
    depth,
    evals,
    best,
    bestSan,
    classes: facts.map((f) => f.cls),
    accuracy: accuracyOf(facts),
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

/** Rough playing strength shown in one game, per side (see strengthOf). */
export function estimateRatings(summary: ReviewSummary, startFen: string, sans: string[]) {
  return strengthOf(factsOf(summary, startFen, sans));
}
