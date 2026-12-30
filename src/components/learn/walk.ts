import { CHAPTERS } from "@/lib/learn-index";
import { ROAD } from "@/lib/learn";
import type { Preset } from "@/lib/preset-avatar";

export type Code = Preset["code"];
type Kind = "P" | "N" | "B" | "R" | "Q" | "K";
type Move = [across: number, down: number];

/**
 * Every chapter is walked by one piece, and the road bends the way that piece moves:
 * pawns go straight and take on the diagonal, knights jump, bishops slant, rooks slide.
 */
const WALKS: { kind: Kind; moves: Move[] }[] = [
  { kind: "P", moves: [[0, 1], [0, 1], [1, 1]] },
  { kind: "P", moves: [[0, 1], [1, 1]] },
  { kind: "N", moves: [[2, 1], [2, 1], [1, 2]] },
  { kind: "N", moves: [[1, 2], [2, 1], [2, 1]] },
  { kind: "B", moves: [[1, 1]] },
  { kind: "B", moves: [[1, 1], [2, 2]] },
  { kind: "R", moves: [[9, 0], [0, 1]] },
  { kind: "R", moves: [[2, 0], [0, 1]] },
  { kind: "R", moves: [[0, 2], [9, 0]] },
  { kind: "Q", moves: [[1, 1], [2, 0], [0, 1]] },
  { kind: "Q", moves: [[2, 0], [1, 1], [2, 2]] },
  { kind: "K", moves: [[1, 0], [1, 1], [0, 1]] },
];

export const pieceOf = (chapter: number): Code => `w${WALKS[chapter].kind}`;

export type Point = [col: number, row: number];
export type Walk = {
  at: Point[];
  /** The corner of a knight's jump on the way to each stop. */
  via: (Point | null)[];
  rows: number;
};

function walk(chapter: number, from: number, cols: number): Walk {
  const { kind, moves } = WALKS[chapter];
  let col = from;
  let row = 0;
  let way = col < cols / 2 ? 1 : -1;
  const at: Point[] = [[col, row]];
  const via: Walk["via"] = [null];
  const room = () => (way > 0 ? cols - 1 - col : col);
  for (let i = 1; i < ROAD[chapter].length; i++) {
    let [across, down] = moves[(i - 1) % moves.length];
    if (across > 0 && (room() === 0 || (across < 9 && room() < across))) way = -way;
    if (room() < across) {
      // Not enough board for the long version of this move.
      if (kind === "N") [across, down] = [1, 2];
      else {
        if (kind !== "R" && across === down) down = Math.max(1, room());
        across = room();
      }
      if (room() < across) way = -way;
    }
    const to: Point = [col + across * way, row + down];
    via.push(kind === "N" ? (across > down ? [to[0], row] : [col, to[1]]) : null);
    at.push(to);
    [col, row] = to;
  }
  return { at, via, rows: row + 1 };
}

const cache = new Map<number, Walk[]>();
/** The whole road on a board this many squares wide. Each chapter starts on the file where the last one ended. */
export function walks(cols: number): Walk[] {
  const known = cache.get(cols);
  if (known) return known;
  const out: Walk[] = [];
  CHAPTERS.forEach((_, i) => out.push(walk(i, i ? out[i - 1].at.at(-1)![0] : 1, cols)));
  cache.set(cols, out);
  return out;
}
