"use client";

export type LiveGame = {
  id: string;
  created_by: string;
  white_id: string | null;
  black_id: string | null;
  initial_ms: number;
  increment_ms: number;
  moves: string[];
  white_ms: number;
  black_ms: number;
  last_move_at: string | null;
  status: "waiting" | "active" | "finished" | "aborted";
  result: "1-0" | "0-1" | "1/2-1/2" | null;
  reason: string | null;
  draw_offer: string | null;
  created_at: string;
};

export const LIVE_TIME_CONTROLS = [
  { label: "3 + 2", initial: 180_000, inc: 2_000 },
  { label: "5 + 3", initial: 300_000, inc: 3_000 },
  { label: "10 + 0", initial: 600_000, inc: 0 },
  { label: "15 + 10", initial: 900_000, inc: 10_000 },
  { label: "30 + 0", initial: 1_800_000, inc: 0 },
  { label: "No clock", initial: 0, inc: 0 },
];

export function tcLabel(g: Pick<LiveGame, "initial_ms" | "increment_ms">) {
  if (!g.initial_ms) return "No clock";
  return `${g.initial_ms / 60_000} + ${g.increment_ms / 1000}`;
}

/** Remaining time for both sides right now (the side to move is ticking). */
export function liveClocks(g: LiveGame, now: number, serverOffset = 0) {
  const n = g.moves.length;
  const whiteTurn = n % 2 === 0;
  let w = g.white_ms;
  let b = g.black_ms;
  if (g.status === "active" && g.initial_ms > 0 && n >= 2 && g.last_move_at) {
    const elapsed = now + serverOffset - new Date(g.last_move_at).getTime();
    if (whiteTurn) w -= elapsed;
    else b -= elapsed;
  }
  return { w: Math.max(0, w), b: Math.max(0, b), running: (g.status === "active" && g.initial_ms > 0 && n >= 2 ? (whiteTurn ? "w" : "b") : null) as "w" | "b" | null };
}
