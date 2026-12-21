"use client";

import { useEffect, useState } from "react";
import { Chess } from "chess.js";
import { getEngine, lineScore, formatScore, type EngineLine } from "@/lib/engine/engine";

/** Live engine analysis of a position (top 3 lines). Reports the main score for an eval bar. */
export function useEngineLines(fen: string, enabled: boolean) {
  const [lines, setLines] = useState<EngineLine[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const engine = getEngine("analysis");
    let alive = true;
    engine.cancelAll();
    const t = setTimeout(() => {
      void engine
        .search(fen, { depth: 22, movetime: 4000, multipv: 3, onInfo: (l) => alive && setLines(l) })
        .then((r) => alive && setLines(r.lines))
        .catch(() => {});
    }, 120);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [fen, enabled]);
  return enabled ? lines : [];
}

export function EngineLines({ fen, lines, onPlay }: { fen: string; lines: EngineLine[]; onPlay?: (uci: string) => void }) {
  if (!lines.length) return <p className="px-4 py-3 text-xs text-faint">Stockfish is thinking…</p>;
  return (
    <div className="divide-y divide-line">
      {lines.map((l) => {
        const c = new Chess(fen);
        const sans: string[] = [];
        for (const u of l.pv.slice(0, 10)) {
          try {
            sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }).san);
          } catch {
            break;
          }
        }
        const s = lineScore(l);
        return (
          <button key={l.multipv} onClick={() => l.pv[0] && onPlay?.(l.pv[0])} className="flex w-full items-baseline gap-3 px-4 py-2 text-left hover:bg-surface-2">
            <span
              className={`w-12 shrink-0 rounded px-1 py-0.5 text-center font-mono text-xs font-semibold ${
                s >= 0 ? "bg-[#ececec] text-[#1a1a1a]" : "bg-[#2a2a2f] text-white"
              }`}
            >
              {formatScore(s)}
            </span>
            <span className="truncate text-xs text-muted">{sans.join(" ")}</span>
          </button>
        );
      })}
      <p className="px-4 py-1.5 text-[10px] text-faint">Stockfish · depth {lines[0]?.depth ?? 0}</p>
    </div>
  );
}
