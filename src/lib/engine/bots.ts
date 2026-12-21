"use client";

import { Chess } from "chess.js";
import { getEngine, lineScore } from "./engine";
import { continuations, loadBook } from "@/lib/openings";

import { BOTS, getBot, type Bot, type BotStyle } from "./bot-data";

export { BOTS, getBot };
export type { Bot, BotStyle } from "./bot-data";

/* ───────────────────────── move choice ───────────────────────── */

/** For weak bots: search depth, randomness and how often they blunder outright. */
function weakProfile(rating: number) {
  if (rating <= 450) return { depth: 2, temperature: 260, blunder: 0.2 };
  if (rating <= 750) return { depth: 4, temperature: 160, blunder: 0.1 };
  if (rating <= 1050) return { depth: 6, temperature: 95, blunder: 0.05 };
  return { depth: 8, temperature: 55, blunder: 0.02 };
}

function styleBonus(style: BotStyle, chess: Chess, uci: string): number {
  const move = chess.moves({ verbose: true }).find((m) => m.from + m.to + (m.promotion ?? "") === uci || m.from + m.to === uci);
  if (!move) return 0;
  const check = move.san.includes("+");
  switch (style) {
    case "aggressive":
      return (move.captured ? 35 : 0) + (check ? 45 : 0) + (move.piece === "q" && chess.history().length < 16 ? 30 : 0);
    case "tricky":
      return check ? 30 : 0;
    case "solid":
      return move.flags.includes("k") || move.flags.includes("q") ? 60 : move.piece === "k" ? -40 : 0;
    case "positional":
      return move.piece === "p" && !move.captured ? 10 : 0;
    default:
      return 0;
  }
}

/** Picks the bot's move (UCI). Never throws: falls back to a random legal move. */
export async function chooseBotMove(bot: Bot, fen: string, plies: number): Promise<string | null> {
  try {
    const timeout = new Promise<null>((r) => setTimeout(() => r(null), 20000));
    const move = await Promise.race([pickMove(bot, fen, plies), timeout]);
    if (move) return move;
  } catch {
    /* fall through */
  }
  const legal = new Chess(fen).moves({ verbose: true });
  if (!legal.length) return null;
  const m = legal[Math.floor(Math.random() * legal.length)];
  return m.from + m.to + (m.promotion ?? "");
}

async function pickMove(bot: Bot, fen: string, plies: number): Promise<string | null> {
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true });
  if (!legal.length) return null;

  // Opening book: stronger bots stay in theory longer; style picks the flavor.
  const bookChance = Math.min(0.95, 0.35 + bot.rating / 4000);
  if (plies < 16 && Math.random() < bookChance) {
    const book = await loadBook();
    const options = continuations(book, fen).slice(0, 6);
    if (options.length) {
      const total = options.reduce((s, o) => s + Math.pow(o.lines, 0.7), 0);
      let r = Math.random() * total;
      for (const o of options) {
        r -= Math.pow(o.lines, 0.7);
        if (r <= 0) {
          const m = chess.move(o.san);
          return m.from + m.to + (m.promotion ?? "");
        }
      }
    }
  }

  const engine = getEngine("play");

  if (bot.rating >= 1320) {
    const movetime = bot.rating >= 2900 ? 1200 : 500;
    const { bestmove } = await engine.search(fen, bot.rating >= 2900 ? { movetime } : { movetime, elo: bot.rating });
    return bestmove;
  }

  // Weak bots: look at several candidate moves and pick one with some randomness.
  const p = weakProfile(bot.rating);
  if (Math.random() < p.blunder) {
    const m = legal[Math.floor(Math.random() * legal.length)];
    return m.from + m.to + (m.promotion ?? "");
  }
  const { lines, bestmove } = await engine.search(fen, { depth: p.depth, multipv: 5, skill: 0 });
  if (!lines.length) return bestmove;
  const sign = chess.turn() === "w" ? 1 : -1;
  const scored = lines
    .filter((l) => l.pv[0])
    .map((l) => ({ uci: l.pv[0], score: sign * lineScore(l) + styleBonus(bot.style, chess, l.pv[0]) }));
  const best = Math.max(...scored.map((s) => s.score));
  const weights = scored.map((s) => Math.exp(-(best - s.score) / p.temperature));
  const sum = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * sum;
  for (let i = 0; i < scored.length; i++) {
    r -= weights[i];
    if (r <= 0) return scored[i].uci;
  }
  return scored[0].uci;
}

/** Bots accept a draw offer when they are clearly worse. */
export async function botAcceptsDraw(fen: string, botColor: "w" | "b") {
  const { lines } = await getEngine("play").search(fen, { depth: 12 });
  if (!lines[0]) return false;
  const forBot = (botColor === "w" ? 1 : -1) * lineScore(lines[0]);
  return forBot <= -120;
}
