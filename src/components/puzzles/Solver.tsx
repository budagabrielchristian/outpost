"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Chess, type Square } from "chess.js";
import { Board, type BoardMove, type Mark } from "@/components/board/Board";
import { uciToMove } from "@/lib/puzzles";
import { useSettings } from "@/lib/settings";
import { playSound } from "@/lib/sounds";

export type SolverStatus = "ready" | "solving" | "checking" | "wrong" | "solved" | "shown";

/**
 * One position to solve on the board. `line` is the solution: the player's move, the reply, and so on.
 * `setup` is the opponent's move that leads to it. `judge` may accept a different first move.
 */
export function useSolver({
  fen: startFen,
  setup,
  line,
  also,
  judge,
  onDone,
  onWrong,
}: {
  fen: string;
  setup?: string;
  line: string[];
  /** First moves that are just as right as the one in `line`. */
  also?: string[];
  judge?: (uci: string) => Promise<boolean>;
  /** Called once, when it is solved or the solution was shown. True: solved without a wrong try. */
  onDone: (clean: boolean) => void;
  /** Called on every wrong try. */
  onWrong?: () => void;
}) {
  const { settings } = useSettings();
  const [moves, setMoves] = useState<string[]>([]);
  const [status, setStatus] = useState<SolverStatus>(setup ? "ready" : "solving");
  const [marks, setMarks] = useState<Mark[]>([]);
  const [other, setOther] = useState(false);
  const clean = useRef(true);
  const done = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    const list = timers.current;
    return () => {
      alive.current = false;
      list.forEach(clearTimeout);
    };
  }, []);

  const whole = useMemo(() => (setup ? [setup, ...line] : line), [setup, line]);
  const fen = useMemo(() => {
    const c = new Chess(startFen);
    for (const m of moves) c.move(uciToMove(m));
    return c.fen();
  }, [startFen, moves]);
  const solver = useMemo(() => {
    const turn = new Chess(startFen).turn();
    return setup ? (turn === "w" ? "b" : "w") : turn;
  }, [startFen, setup]);

  const sound = useCallback((n: Parameters<typeof playSound>[0]) => settings.sound && playSound(n, settings.volume), [settings.sound, settings.volume]);
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));

  // The opponent's move that sets the position up.
  useEffect(() => {
    if (!setup) return;
    const t = setTimeout(() => {
      setMoves([setup]);
      setStatus("solving");
      sound("move");
    }, 650);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per position
  }, [setup]);

  function finish(ok: boolean) {
    if (done.current) return;
    done.current = true;
    onDone(ok);
  }

  function wrong() {
    clean.current = false;
    sound("illegal");
    setStatus("wrong");
    onWrong?.();
  }

  function solved() {
    setStatus("solved");
    sound("end");
    finish(clean.current);
  }

  async function onMove(m: BoardMove) {
    if (status !== "solving" && status !== "wrong") return;
    const c = new Chess(fen);
    let played;
    try {
      played = c.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" });
    } catch {
      return;
    }
    setMarks([]);
    const uci = played.from + played.to + (played.promotion ?? "");
    const at = moves.length;
    if (uci !== whole[at] && !c.isCheckmate()) {
      if (at === (setup ? 1 : 0) && also?.includes(uci)) {
        setMoves([...moves, uci]);
        return solved();
      }
      if (!judge) return wrong();
      const before = moves;
      setMoves([...moves, uci]);
      setStatus("checking");
      const good = await judge(uci);
      if (!alive.current) return;
      if (good) {
        setOther(true);
        return solved();
      }
      setMoves(before);
      return wrong();
    }
    const next = [...moves, uci];
    setMoves(next);
    if (next.length >= whole.length || c.isCheckmate()) return solved();
    sound(played.captured ? "capture" : c.inCheck() ? "check" : "move");
    setStatus("solving");
    later(() => {
      setMoves([...next, whole[next.length]]);
      sound("move");
    }, 420);
  }

  /** Points at the piece to move. Counts as help. */
  function hint() {
    clean.current = false;
    setMarks([{ square: whole[moves.length].slice(0, 2) as Square, color: "accent" }]);
  }

  /** Plays the solution out. */
  function show() {
    clean.current = false;
    setMarks([]);
    setStatus("shown");
    let n = moves.length;
    const step = () => {
      if (n >= whole.length) return finish(false);
      n += 1;
      setMoves(whole.slice(0, n));
      sound("move");
      later(step, 650);
    };
    later(step, 200);
  }

  const last = moves.at(-1);
  const turn = fen.split(" ")[1];
  const board = (
    <motion.div animate={status === "wrong" ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
      <Board
        fen={fen}
        orientation={solver === "w" ? "white" : "black"}
        movable={(status === "solving" || status === "wrong") && turn === solver ? solver : "none"}
        lastMove={last ? [last.slice(0, 2) as Square, last.slice(2, 4) as Square] : null}
        onMove={(m) => void onMove(m)}
        marks={marks}
      />
    </motion.div>
  );
  return { board, status, solver, hint, show, /** Solved with a move other than the engine's first choice. */ other };
}
