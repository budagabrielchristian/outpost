"use client";

import { useEffect, useRef } from "react";
import type { PlayedMove } from "@/lib/chess/useGame";

type Props = {
  moves: PlayedMove[];
  ply: number;
  startMoveNumber: number;
  startsWithBlack: boolean;
  onSelect: (ply: number) => void;
  /** Optional decoration after a move (e.g. its review classification). */
  decorate?: (ply: number) => React.ReactNode;
  emptyText?: string;
};

/** Two-column move list (number · white · black). The current move is highlighted and kept in view. */
export function MoveList({ moves, ply, startMoveNumber, startsWithBlack, onSelect, decorate, emptyText }: Props) {
  const activeRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = activeRef.current;
    const box = scrollRef.current;
    if (!el || !box) return;
    const top = el.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - el.offsetHeight) {
      box.scrollTo({ top: top - box.clientHeight / 2, behavior: "smooth" });
    }
  }, [ply]);

  // Group into rows of [white, black]; pad the first row if black moves first.
  const cells: (PlayedMove | null)[] = startsWithBlack ? [null, ...moves] : [...moves];
  const rows: { number: number; white: number | null; black: number | null }[] = [];
  for (let i = 0; i < cells.length; i += 2) {
    const toPly = (idx: number) => (startsWithBlack ? idx : idx + 1);
    rows.push({
      number: startMoveNumber + i / 2,
      white: cells[i] ? toPly(i) : null,
      black: i + 1 < cells.length ? toPly(i + 1) : null,
    });
  }

  if (!moves.length) {
    return (
      <div className="grid flex-1 place-items-center px-6 py-10 text-center text-sm text-faint">
        {emptyText ?? "Make a move on the board, or import a PGN."}
      </div>
    );
  }

  const cell = (p: number | null) => {
    if (p === null) return <span className="px-2 py-1 text-faint">…</span>;
    const m = moves[p - 1];
    const active = p === ply;
    return (
      <button
        ref={active ? activeRef : undefined}
        onClick={() => onSelect(p)}
        className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-left font-medium transition-colors ${
          active ? "bg-accent-soft text-accent" : "text-text hover:bg-surface-3"
        }`}
      >
        {decorate?.(p)}
        {m.san}
      </button>
    );
  };

  return (
    <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto px-2 py-2">
      <div className="grid grid-cols-[2.75rem_1fr_1fr] gap-y-0.5 text-sm tabular">
        {rows.map((r) => (
          <div key={r.number} className="contents">
            <span className="py-1 pl-2 text-faint">{r.number}.</span>
            {cell(r.white)}
            {r.black !== null ? cell(r.black) : <span />}
          </div>
        ))}
      </div>
    </div>
  );
}
