"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { Chess, DEFAULT_POSITION } from "chess.js";
import { ArrowLeft, ArrowRight, Lightbulb } from "lucide-react";
import { Board, type BoardMove } from "@/components/board/Board";
import { MoveList } from "@/components/board/MoveList";
import { Button, Card } from "@/components/ui";
import { moveText, movesPlayed, replay, type Stats } from "@/lib/guides";
import { playSound } from "@/lib/sounds";
import { useSettings } from "@/lib/settings";

/** What to say about a move without a note of its own: how often masters choose it. */
function popularity(stats: Stats, fen: string, san: string) {
  const moves = movesPlayed(stats, "masters", fen);
  const m = moves.find((x) => x.san === san);
  if (!m) return undefined;
  const share = Math.round(m.share * 100);
  return share >= 1 ? `${m === moves[0] ? "The main move" : "One of the main moves"} here: ${share}% of master games.` : undefined;
}

const name = (c: "w" | "b") => (c === "w" ? "White" : "Black");

/**
 * One line on the board. First you walk through it with the reason for each move, then you play your
 * side from memory. A trap starts right after the mistake and goes straight to playing.
 */
export function LineTrainer({
  title,
  moves,
  notes,
  stats,
  side,
  trapFrom,
  intro,
  outro,
  onDone,
  finish,
}: {
  title: string;
  moves: string[];
  notes?: string[];
  stats?: Stats | null;
  /** The side you play. */
  side: "w" | "b";
  /** For traps: the ply to start from. */
  trapFrom?: number;
  intro?: string;
  outro?: string;
  onDone: (mistakes: number) => void;
  /** Shown when the line has been played to the end. */
  finish: (again: () => void) => React.ReactNode;
}) {
  const { settings } = useSettings();
  const trap = trapFrom !== undefined;
  const start = trapFrom ?? 0;
  const [mode, setMode] = useState<"learn" | "play">(trap ? "play" : "learn");
  const [ply, setPly] = useState(start);
  const [misses, setMisses] = useState(0);
  const [here, setHere] = useState(0);
  const [hinted, setHinted] = useState(false);
  const played = useMemo(() => replay(moves), [moves]);

  const fen = ply ? played[ply - 1].fen : DEFAULT_POSITION;
  const last = ply ? played[ply - 1] : null;
  const next = played[ply] ?? null;
  const over = !next;
  const mine = next?.color === side;
  const learning = mode === "learn";

  const sound = useCallback((n: Parameters<typeof playSound>[0]) => settings.sound && playSound(n, settings.volume), [settings.sound, settings.volume]);

  const step = useCallback(() => {
    if (!next) return;
    sound(next.sound === "end" ? "check" : next.sound);
    setPly(ply + 1);
    setHere(0);
    setHinted(false);
    if (mode === "play" && ply + 1 === played.length) onDone(misses);
  }, [next, sound, ply, mode, played.length, onDone, misses]);

  const back = useCallback(() => {
    if (ply <= start) return;
    sound("move");
    setPly(ply - 1);
  }, [ply, start, sound]);

  function begin(m: "learn" | "play") {
    setMode(m);
    setPly(start);
    setMisses(0);
    setHere(0);
    setHinted(false);
  }

  // The other side answers by itself.
  useEffect(() => {
    if (learning || over || mine) return;
    const t = setTimeout(step, 550);
    return () => clearTimeout(t);
  }, [learning, over, mine, step]);

  useEffect(() => {
    if (!learning) return;
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === "ArrowRight") step();
      else if (e.key === "ArrowLeft") back();
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [learning, step, back]);

  function onMove(m: BoardMove) {
    if (!next) return;
    let san: string;
    try {
      san = new Chess(fen).move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" }).san;
    } catch {
      return;
    }
    if (san === next.san) return step();
    sound("illegal");
    setHere(here + 1);
    if (!learning) setMisses(misses + 1);
  }

  const showArrow = next && (learning || (mine && (hinted || here >= 2)));
  const note = (ply ? notes?.[ply - 1] : undefined) || (last && stats ? popularity(stats, ply > 1 ? played[ply - 2].fen : DEFAULT_POSITION, last.san) : undefined);

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start max-lg:gap-3">
      <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-21.5rem))] flex-1 lg:mx-0">
        {/* A second miss needs different numbers, or the shake wouldn't play again. */}
        <motion.div animate={here ? { x: here % 2 ? [0, -8, 8, -5, 5, 0] : [0, 8, -8, 5, -5, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
          <Board
            fen={fen}
            orientation={side === "w" ? "white" : "black"}
            movable={over ? "none" : learning ? "both" : mine ? side : "none"}
            lastMove={last ? [last.from, last.to] : null}
            onMove={onMove}
            shapes={showArrow ? [{ from: next.from, to: next.to, color: "green" }] : []}
          />
        </motion.div>
      </div>

      <Card className="flex w-full flex-col lg:w-[360px] lg:shrink-0 xl:w-[400px]">
        <div className="h-1 bg-surface-3 max-lg:order-first">
          <div className="h-full origin-left bg-accent transition-transform duration-300" style={{ transform: `scaleX(${(ply - start) / Math.max(1, played.length - start)})` }} />
        </div>
        <div className="p-4 lg:min-h-52 lg:p-5" aria-live="polite">
          <p className={`text-sm text-muted ${trap ? "" : "max-lg:hidden"}`}>{title}</p>
          {over && !learning ? (
            <>
              <p className="display mt-2 text-[30px] lg:text-[40px]">{misses ? `${misses} ${misses === 1 ? "slip" : "slips"}` : "Clean"}</p>
              {outro && <p className="mt-2 text-[15px] leading-relaxed">{outro}</p>}
              <div className="mt-5 flex flex-wrap gap-2">{finish(() => begin("play"))}</div>
            </>
          ) : (
            <>
              <p className="display mt-2 text-[30px] lg:text-[40px] normal-case!">{last ? moveText(moves, ply - 1) : name(side)}</p>
              <p className="mt-2 text-[15px] leading-relaxed">
                {here ? (
                  <span className="text-danger">{learning ? "Follow the arrow for this line." : here >= 2 ? "Not this one. The arrow shows it." : "Not the move here. Look again."}</span>
                ) : trap && ply === start ? (
                  intro
                ) : note ? (
                  note
                ) : !ply ? (
                  learning ? `You play ${name(side)}. Follow the arrow, or press Next.` : "Now without arrows."
                ) : (
                  ""
                )}
              </p>
              {!learning && <p className="mt-3 text-sm text-muted">{mine ? `Your move, ${name(side)}.` : `${name(side === "w" ? "b" : "w")} is moving.`}</p>}
            </>
          )}
        </div>
        <div className="flex max-h-56 min-h-28 border-t border-line">
          <MoveList moves={learning ? played : played.slice(0, ply)} ply={ply} startMoveNumber={1} startsWithBlack={false} onSelect={learning ? (p) => setPly(p) : () => {}} emptyText="The moves show up here." />
        </div>
        <div className="flex gap-2 border-line p-3 max-lg:order-first max-lg:border-b lg:border-t">
          {learning ? (
            <>
              <Button onClick={back} disabled={!ply} aria-label="Back">
                <ArrowLeft size={16} />
              </Button>
              {over ? (
                <Button variant="primary" className="flex-1" onClick={() => begin("play")}>
                  Play it from memory
                </Button>
              ) : (
                <Button variant="primary" className="flex-1" onClick={step}>
                  Next <ArrowRight size={16} />
                </Button>
              )}
              {!over && (
                <Button variant="ghost" onClick={() => begin("play")}>
                  Test me
                </Button>
              )}
            </>
          ) : (
            <>
              <Button className="flex-1" disabled={!mine || Boolean(showArrow)} onClick={() => { setHinted(true); setMisses(misses + 1); }}>
                <Lightbulb size={15} /> Show the move
              </Button>
              {!trap && (
                <Button variant="ghost" onClick={() => begin("learn")}>
                  Walk through it
                </Button>
              )}
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
