import { DEFAULT_POSITION } from "chess.js";
import { movesPlayed, type MoveStat, type Stats } from "@/lib/guides";
import { openingSteps, type GameInput } from "@/lib/strengths";
import { positionKey } from "@/lib/openings";

/** Where a player's own games leave what masters play. */

export type Departure = {
  key: string;
  color: "w" | "b";
  /** Moves up to the position, and the move that left theory. */
  line: string[];
  san: string;
  before: string;
  after: string;
  /** What masters play here, most popular first. */
  theory: MoveStat[];
  games: number;
  win: number;
  draw: number;
  loss: number;
};
export type TheoryReport = { games: number; you: number; them: number; both: number; average: number; departures: Departure[] };

export function theoryReport(games: GameInput[], stats: Stats): TheoryReport {
  const groups = new Map<string, Departure>();
  const out = { games: 0, you: 0, them: 0, both: 0, plies: 0 };
  for (const g of games) {
    const steps = openingSteps(g);
    if (!steps || steps.startFen !== DEFAULT_POSITION) continue;
    out.games++;
    let ply = 0;
    let left: { theory: MoveStat[]; before: string } | null = null;
    for (; ply < steps.fens.length; ply++) {
      const before = ply ? steps.fens[ply - 1] : DEFAULT_POSITION;
      const theory = movesPlayed(stats, "masters", before);
      if (!theory.length) break; // Masters have no opinion any more: theory was followed to its end.
      if (!theory.some((m) => m.san === steps.sans[ply])) {
        left = { theory, before };
        break;
      }
    }
    out.plies += ply;
    if (!left) {
      out.both++;
      continue;
    }
    if ((ply % 2 ? "b" : "w") !== g.color) {
      out.them++;
      continue;
    }
    out.you++;
    const san = steps.sans[ply];
    const key = `${positionKey(left.before)} ${san}`;
    let d = groups.get(key);
    if (!d) groups.set(key, (d = { key, color: g.color, line: steps.sans.slice(0, ply), san, before: left.before, after: steps.fens[ply], theory: left.theory, games: 0, win: 0, draw: 0, loss: 0 }));
    d.games++;
    d[g.result]++;
  }
  return {
    games: out.games,
    you: out.you,
    them: out.them,
    both: out.both,
    average: out.games ? out.plies / out.games / 2 : 0,
    departures: [...groups.values()].sort((a, b) => b.games - a.games || b.loss - a.loss || a.line.length - b.line.length),
  };
}
