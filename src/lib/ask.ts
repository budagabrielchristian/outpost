import { Chess } from "chess.js";

/** Shared by the question box and /api/ask. */

export const MAX_QUESTION = 300;

/** An engine line: moves in UCI, score in centipawns for White (mates as ±(10000 − n)). */
export type AskLine = { uci: string[]; score: number };

export type AskBody = {
  gameId?: string | null;
  startFen: string;
  sans: string[];
  /** The move asked about: 1 is the first move of the game. */
  ply: number;
  player: "w" | "b";
  evalBefore: number;
  evalAfter: number;
  best?: AskLine | null;
  reply?: AskLine | null;
  ideas?: AskLine[];
  question: string;
};

/** Legal moves the question names ("why not Nxe5?", "what about d4"), as UCI. */
export function movesMentioned(question: string, fen: string, played: string): string[] {
  const plain = (san: string) => san.replace(/[+#x=]/g, "");
  const legal = new Map(new Chess(fen).moves({ verbose: true }).map((m) => [plain(m.san), m.from + m.to + (m.promotion ?? "")]));
  const words = question.match(/O-O(?:-O)?|0-0(?:-0)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBN])?/g) ?? [];
  const found = words.map((w) => legal.get(plain(w.replace(/0/g, "O")))).filter((u): u is string => !!u && u !== played);
  return [...new Set(found)].slice(0, 2);
}
