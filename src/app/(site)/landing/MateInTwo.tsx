"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Board, type BoardMove } from "@/components/board/Board";

// The Opera Game (Morphy, Paris 1858), after 15...Nxd7: 16.Qb8+ Nxb8 17.Rd8#
const START = "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16";

type State = { fen: string; last: [Square, Square] | null; stage: "first" | "reply" | "second" | "done"; wrong: boolean };
const INITIAL: State = { fen: START, last: ["f6", "d7"], stage: "first", wrong: false };

/** A real board in the hero: the visitor can solve Morphy's finish. */
export function MateInTwo() {
  const [s, setS] = useState<State>(INITIAL);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  function onMove(m: BoardMove) {
    const c = new Chess(s.fen);
    let played;
    try {
      played = c.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" });
    } catch {
      return;
    }
    const right = s.stage === "first" ? played.san === "Qb8+" : c.isCheckmate();
    const last: [Square, Square] = [played.from, played.to];
    if (!right) {
      const back = s;
      setS({ ...s, fen: c.fen(), last, stage: "reply", wrong: true });
      timer.current = setTimeout(() => setS({ ...back, wrong: true }), 650);
      return;
    }
    if (s.stage === "second") return setS({ fen: c.fen(), last, stage: "done", wrong: false });
    setS({ fen: c.fen(), last, stage: "reply", wrong: false });
    timer.current = setTimeout(() => {
      const r = c.move("Nxb8");
      setS({ fen: c.fen(), last: [r.from, r.to], stage: "second", wrong: false });
    }, 600);
  }

  const text =
    s.stage === "done"
      ? "Checkmate. Morphy finished the same way in 1858."
      : s.wrong
        ? "That lets Black escape. Try another move."
        : s.stage === "first"
          ? "Your move. White mates in two."
          : "Good. Now finish it.";

  return (
    <div>
      <Board fen={s.fen} lastMove={s.last} movable={s.stage === "first" || s.stage === "second" ? "w" : "none"} onMove={onMove} />
      <p className="mt-3 flex min-h-6 flex-wrap items-baseline justify-between gap-x-4 font-semibold" aria-live="polite">
        {text}
        {s.stage === "done" && (
          <Link href="/puzzles?theme=mateIn2" className="underline underline-offset-4">
            More of these
          </Link>
        )}
      </p>
    </div>
  );
}
