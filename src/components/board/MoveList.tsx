"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Branch } from "@/lib/chess/useBranches";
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
  /** Side lines, shown small under the move they replace. */
  branches?: Branch[];
  /** The move shown, when it is inside a side line. */
  at?: { id: number; ply: number } | null;
  onBranch?: (id: number, ply: number) => void;
  onRemoveBranch?: (id: number) => void;
};

/** Two-column move list (number · white · black). The current move is highlighted and kept in view. */
export function MoveList({ moves, ply, startMoveNumber, startsWithBlack, onSelect, decorate, emptyText, branches = [], at = null, onBranch, onRemoveBranch }: Props) {
  const activeRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = activeRef.current;
    const box = scrollRef.current;
    if (!el || !box) return;
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (top < 0 || top > box.clientHeight - el.offsetHeight) {
      box.scrollTo({ top: box.scrollTop + top - box.clientHeight / 2, behavior: "smooth" });
    }
  }, [ply, at?.id, at?.ply]);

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
    const active = !at && p === ply;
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

  /** "12. a4 bxa3 13. b3", with a number wherever one is needed to read it. */
  const line = (b: Branch) => (
    <div key={b.id} className="col-span-3 my-1 ml-9 flex items-start gap-1 border-l-2 border-accent/60 pl-2 text-[13px]">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-0.5">
        {b.moves.map((m, i) => {
          const half = b.fromPly + i + (startsWithBlack ? 1 : 0);
          const number = startMoveNumber + Math.floor(half / 2);
          const label = half % 2 === 0 ? `${number}.` : i === 0 ? `${number}...` : null;
          const active = at?.id === b.id && at.ply === i + 1;
          return (
            <span key={i} className="inline-flex items-center">
              {label && <span className="pl-1 text-faint">{label}</span>}
              <button
                ref={active ? activeRef : undefined}
                onClick={() => onBranch?.(b.id, i + 1)}
                aria-current={active || undefined}
                className={`rounded px-1 py-0.5 transition-colors ${active ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-surface-3 hover:text-text"}`}
              >
                {m.san}
              </button>
            </span>
          );
        })}
      </div>
      {onRemoveBranch && (
        <button onClick={() => onRemoveBranch(b.id)} aria-label="Remove this line" title="Remove this line" className="grid h-6 w-6 shrink-0 place-items-center rounded text-faint hover:bg-surface-3 hover:text-text">
          <X size={12} />
        </button>
      )}
    </div>
  );
  const under = (r: (typeof rows)[number], last: boolean) =>
    branches.filter((b) => {
      const replaces = b.fromPly + 1;
      return replaces === r.white || replaces === r.black || (last && replaces > moves.length);
    });

  return (
    <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto px-2 py-2">
      <div className="grid grid-cols-[2.75rem_1fr_1fr] gap-y-0.5 text-sm tabular">
        {rows.map((r, i) => (
          <div key={r.number} className="contents">
            <span className="py-1 pl-2 text-faint">{r.number}.</span>
            {cell(r.white)}
            {r.black !== null ? cell(r.black) : <span />}
            {under(r, i === rows.length - 1).map(line)}
          </div>
        ))}
      </div>
    </div>
  );
}
