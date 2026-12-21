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
      const { bestmove, lines } = await engine.search(fens[i], { depth, movetime });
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
