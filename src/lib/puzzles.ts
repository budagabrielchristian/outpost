"use client";

import { useSynced } from "@/lib/data/synced";

/** One puzzle from the Lichess database (CC0). The first move is the opponent's; the player answers. */
export type Puzzle = { id: string; fen: string; moves: string[]; rating: number; themes: string[] };

let cache: Promise<Puzzle[]> | null = null;

export function loadPuzzles(): Promise<Puzzle[]> {
  cache ??= fetch("/data/puzzles.json")
    .then((r) => r.json() as Promise<[string, string, string, number, string][]>)
    .then((rows) => rows.map(([id, fen, moves, rating, themes]) => ({ id, fen, moves: moves.split(" "), rating, themes: themes.split(" ") })))
    .catch((e) => {
      cache = null;
      throw e;
    });
  return cache;
}

export const THEMES: { id: string; label: string }[] = [
  { id: "mateIn1", label: "Mate in 1" },
  { id: "mateIn2", label: "Mate in 2" },
  { id: "mateIn3", label: "Mate in 3" },
  { id: "fork", label: "Fork" },
  { id: "pin", label: "Pin" },
  { id: "skewer", label: "Skewer" },
  { id: "discoveredAttack", label: "Discovered attack" },
  { id: "doubleCheck", label: "Double check" },
  { id: "hangingPiece", label: "Hanging piece" },
  { id: "trappedPiece", label: "Trapped piece" },
  { id: "sacrifice", label: "Sacrifice" },
  { id: "deflection", label: "Deflection" },
  { id: "attraction", label: "Attraction" },
  { id: "backRankMate", label: "Back-rank mate" },
  { id: "kingsideAttack", label: "Kingside attack" },
  { id: "promotion", label: "Promotion" },
  { id: "endgame", label: "Endgame" },
  { id: "rookEndgame", label: "Rook endgame" },
  { id: "pawnEndgame", label: "Pawn endgame" },
  { id: "opening", label: "Opening" },
];

export type PuzzleStats = {
  solved: number;
  failed: number;
  bestStreak: number;
  /** Recently seen puzzle ids (to avoid repeats). */
  recent: string[];
  /** Per-theme results. */
  themes: Record<string, { s: number; f: number }>;
};

export function usePuzzleStats() {
  return useSynced<PuzzleStats>("puzzleStats", { solved: 0, failed: 0, bestStreak: 0, recent: [], themes: {} });
}

/** Picks an unseen puzzle near the target rating, widening the window if needed. */
export function pickPuzzle(all: Puzzle[], target: number, opts: { theme?: string; exclude: Set<string> }): Puzzle | null {
  const pool = opts.theme ? all.filter((p) => p.themes.includes(opts.theme!)) : all;
  for (const width of [75, 150, 300, 600, 5000]) {
    const near = pool.filter((p) => Math.abs(p.rating - target) <= width && !opts.exclude.has(p.id));
    if (near.length) return near[Math.floor(Math.random() * near.length)];
  }
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}

export function uciToMove(uci: string) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as "q" | "r" | "b" | "n" | undefined };
}
