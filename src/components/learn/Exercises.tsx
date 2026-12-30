"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Chess, type Square } from "chess.js";
import { ArrowRight, Lightbulb, RotateCcw, X } from "lucide-react";
import { Board, type Arrow, type BoardMove } from "@/components/board/Board";
import { useSolver } from "@/components/puzzles/Solver";
import { Button } from "@/components/ui";
import { getEngine, lineScore, winPercent } from "@/lib/engine/engine";
import type { Collect, Mistake, Pick, Play, Say, Step } from "@/lib/learn";
import { THEMES, type Puzzle } from "@/lib/puzzles";
import { useSettings } from "@/lib/settings";
import { playSound } from "@/lib/sounds";

type Frame = {
  /** Finished exercises over all of them, 0 to 1. */
  progress: number;
  /** A test gives one try, no hints and no second round. */
  test: boolean;
  /** Called once, true when it was right on the first try. */
  onDone: (clean: boolean) => void;
  onNext: () => void;
};

export function Exercise({ step, ...frame }: Frame & { step: Step }) {
  switch (step.t) {
    case "say":
      return <Reading step={step} from={step.from} {...frame} />;
    case "pick":
      return <Choice step={step} {...frame} />;
    case "collect":
      return <Collecting step={step} {...frame} />;
    case "puzzle":
      return <PuzzleMove puzzle={step.puzzle} from={step.from} {...frame} />;
    case "mistake":
      return <MistakeMove item={step.item} {...frame} />;
    default:
      return <Move step={step} from={step.from} {...frame} />;
  }
}

/* ───────────────────────── the frame ───────────────────────── */

type Result = { ok: boolean; text: string } | null;

/** Words, board and buttons. On a phone the words come first, so they are read before the board. */
function Layout({ progress, title, text, tone, board, result, children, onNext, link }: { progress: number; title: string; text: string; tone?: "wrong"; board: React.ReactNode; result: Result; children?: React.ReactNode; onNext: () => void; link?: [string, string] }) {
  const next = useRef<HTMLButtonElement>(null);
  const over = !!result;
  useEffect(() => {
    if (over) next.current?.focus({ preventScroll: true });
  }, [over]);
  return (
    <div className="mx-auto max-w-[1300px] p-4 md:p-8">
      <div className="mb-5 flex items-center gap-4">
        <Link href="/learn" aria-label="Leave the lesson" className="grid h-9 w-9 shrink-0 place-items-center text-muted hover:bg-surface-2 hover:text-text">
          <X size={20} />
        </Link>
        <div className="h-3 flex-1 bg-surface-3" role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <motion.div className="h-full origin-left bg-accent" initial={false} animate={{ scaleX: progress }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} />
        </div>
      </div>
      <div className="grid gap-x-10 gap-y-4 lg:grid-cols-[minmax(0,min(100%,calc(100dvh-9rem)))_minmax(300px,1fr)] lg:grid-rows-[auto_1fr]">
        <div className="min-h-20 lg:col-start-2 lg:row-start-1 lg:min-h-0 lg:pt-4" role="status">
          <h1 className={`text-2xl! leading-tight! normal-case! tracking-normal! [font-stretch:88%]! md:text-3xl! ${tone === "wrong" ? "text-danger" : ""}`}>{title}</h1>
          <p className="mt-2 max-w-[52ch] leading-relaxed lg:text-lg">{text}</p>
          {link && (
            <Link href={link[0]} className="mt-3 inline-block font-semibold text-accent hover:underline">
              {link[1]}
            </Link>
          )}
        </div>
        <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-19rem))] lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:mx-0 lg:max-w-none">{board}</div>
        <div className="lg:col-start-2 lg:row-start-2 lg:mt-4">
          {result ? (
            <div className={`slab px-5 py-5 ${result.ok ? "on-amber bg-accent text-accent-ink" : "bg-surface-2"}`} role="status">
              <p className="display text-4xl">{result.ok ? "Correct" : "Not this time"}</p>
              <p className="mt-2 leading-snug font-medium">{result.text}</p>
              <button ref={next} onClick={onNext} className={`btn ${result.ok ? "btn-ink" : "btn-primary"} mt-4 inline-flex h-12 w-full items-center justify-center gap-2 font-semibold`}>
                Continue <ArrowRight size={17} />
              </button>
            </div>
          ) : (
            children
          )}
        </div>
      </div>
    </div>
  );
}

const arrow = (uci: string): Arrow => ({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, color: "accent" });
const colorName = (c: "w" | "b") => (c === "w" ? "White" : "Black");

/* ───────────────────────── kinds of step ───────────────────────── */

function Reading({ step, from, progress, onNext }: Frame & { step: Say; from?: string }) {
  const shapes = useMemo(() => (step.arrows ?? []).map(arrow), [step.arrows]);
  const last = step.last ? arrow(step.last) : null;
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  return (
    <Layout
      progress={progress}
      title={from ?? ""}
      text={[step.text, step.note].filter(Boolean).join(" ")}
      link={step.link}
      board={<Board fen={step.fen} movable="none" shapes={shapes} lastMove={last ? [last.from, last.to] : null} orientation={step.black ? "black" : "white"} />}
      result={null}
      onNext={onNext}
    >
      <button ref={button} onClick={onNext} className="btn btn-primary inline-flex h-12 w-full items-center justify-center gap-2 font-semibold">
        Continue <ArrowRight size={17} />
      </button>
    </Layout>
  );
}

function Choice({ step, progress, test, onDone, onNext }: Frame & { step: Pick }) {
  const { settings } = useSettings();
  const [tried, setTried] = useState<number[]>([]);
  const right = tried.includes(step.answer);
  const over = right || (test && tried.length > 0);
  function choose(i: number) {
    if (over || tried.includes(i)) return;
    const ok = i === step.answer;
    if (settings.sound) playSound(ok ? "end" : "illegal", settings.volume);
    setTried([...tried, i]);
    if (ok || test) onDone(ok && !tried.length);
  }
  return (
    <Layout
      progress={progress}
      title={tried.length && !over ? "Not that one" : "Your answer"}
      tone={tried.length && !over ? "wrong" : undefined}
      text={step.text}
      board={<Board fen={step.fen} movable="none" />}
      result={over ? { ok: right, text: step.why } : null}
      onNext={onNext}
    >
      <div className="grid gap-2">
        {step.options.map((o, i) => (
          <button
            key={o}
            onClick={() => choose(i)}
            disabled={tried.includes(i)}
            className="btn btn-secondary flex min-h-12 items-center px-4 py-2 text-left font-semibold disabled:line-through disabled:opacity-40"
          >
            {o}
          </button>
        ))}
      </div>
    </Layout>
  );
}

/** One white piece takes every pawn while Black stands still. */
function Collecting({ step, progress, test, onDone, onNext }: Frame & { step: Collect }) {
  const { settings } = useSettings();
  const start = useMemo(() => {
    const p = new Chess(step.fen).board().flat().find((x) => x && x.color === "w" && x.type !== "k");
    return { fen: step.fen, at: p!.square as Square, n: 0, last: null as [Square, Square] | null };
  }, [step.fen]);
  const [s, setS] = useState(start);
  const [note, setNote] = useState("");
  const left = (s.fen.split(" ")[0].match(/p/g) ?? []).length;
  const over = left === 0;

  function onMove(m: BoardMove) {
    if (over) return;
    if (m.from !== s.at) return setNote("Leave the king where he is for this one.");
    const c = new Chess(s.fen);
    const target = c.get(m.to);
    if (target?.type === "k") return;
    let after;
    try {
      after = c.move({ from: m.from, to: m.to }).after;
    } catch {
      return;
    }
    if (settings.sound) playSound(target ? "capture" : "move", settings.volume);
    setNote("");
    setS({ fen: after.replace(/ b (\S+) \S+/, " w $1 -"), at: m.to, n: s.n + 1, last: [m.from, m.to] });
    // Any way of taking them all is fine. In a test it has to be the short one.
    if (!/p/.test(after.split(" ")[0])) onDone(!test || s.n + 1 <= step.best + 1);
  }
  return (
    <Layout
      progress={progress}
      title={over ? "All of them" : "Your move"}
      text={note || `${step.text} Black doesn't move here.`}
      board={<Board fen={s.fen} movable={over ? "none" : "w"} lastMove={s.last} onMove={onMove} />}
      result={over ? { ok: true, text: s.n <= step.best ? `${s.n} moves. It can't be done faster.` : `${s.n} moves. The fastest way takes ${step.best}.` } : null}
      onNext={onNext}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold tabular">
          {left} left, {s.n} {s.n === 1 ? "move" : "moves"} so far
        </p>
        <Button onClick={() => setS(start)} disabled={!s.n}>
          <RotateCcw size={15} /> Start over
        </Button>
      </div>
    </Layout>
  );
}

type Solver = ReturnType<typeof useSolver>;

function Solving({ solver, title, text, why, progress, test, onNext, failed, link }: Omit<Frame, "onDone"> & { solver: Solver; title: string; text: string; why: string; failed: boolean; link?: [string, string] }) {
  const { status } = solver;
  const wrong = status === "wrong";
  const over = status === "solved" || status === "shown" || (test && failed);
  return (
    <Layout
      progress={progress}
      title={wrong && !over ? "Not that one" : status === "checking" ? "Checking your move" : title}
      tone={wrong && !over ? "wrong" : undefined}
      text={wrong && !over ? `Try again. ${text}` : text}
      board={solver.board}
      result={over ? { ok: status === "solved" && !failed, text: why } : null}
      onNext={onNext}
      link={over ? link : undefined}
    >
      {!test && (
        <div className="flex gap-2">
          <Button className="h-12! flex-1" onClick={solver.hint} disabled={status !== "solving" && !wrong}>
            <Lightbulb size={15} /> Hint
          </Button>
          <Button className="h-12!" onClick={solver.show} disabled={status !== "solving" && !wrong}>
            Show the answer
          </Button>
        </div>
      )}
    </Layout>
  );
}

/** In a test the first wrong try ends the exercise, so it is reported right away. */
function useOutcome(test: boolean, onDone: Frame["onDone"]) {
  const [failed, setFailed] = useState(false);
  const told = useRef(false);
  const tell = (ok: boolean) => {
    if (told.current) return;
    told.current = true;
    onDone(ok);
  };
  return {
    failed,
    done: tell,
    onWrong: () => {
      if (!test) return;
      setFailed(true);
      tell(false);
    },
  };
}

function Move({ step, from, onDone, ...rest }: Frame & { step: Play; from?: string }) {
  const [line] = useState(() => (step.t === "line" ? step.line : [step.moves[0]]));
  const o = useOutcome(rest.test, onDone);
  const solver = useSolver({ fen: step.fen, line, also: step.t === "move" ? step.moves : undefined, onDone: o.done, onWrong: o.onWrong });
  return <Solving {...rest} solver={solver} failed={o.failed} title={from ?? (solver.solver === "w" ? "Your move" : "Your move, as Black")} text={step.text} why={step.why} />;
}

const themeOf = (p: Puzzle) => p.themes.map((t) => THEMES.find((x) => x.id === t)?.label).find(Boolean);

function PuzzleMove({ puzzle, from, onDone, ...rest }: Frame & { puzzle: Puzzle; from?: string }) {
  const [line] = useState(() => puzzle.moves.slice(1));
  const o = useOutcome(rest.test, onDone);
  const solver = useSolver({ fen: puzzle.fen, setup: puzzle.moves[0], line, onDone: o.done, onWrong: o.onWrong });
  const label = themeOf(puzzle);
  const mate = puzzle.themes.find((t) => /^mateIn[123]$/.test(t));
  return (
    <Solving
      {...rest}
      solver={solver}
      failed={o.failed}
      title={from ?? "From a real game"}
      text={mate && !rest.test ? `${colorName(solver.solver)} mates in ${mate.at(-1)}.` : `Find the best move for ${colorName(solver.solver)}.`}
      why={[label && `${label}.`, `This one is rated ${puzzle.rating}.`].filter(Boolean).join(" ")}
      link={rest.test ? undefined : [`/analysis?fen=${encodeURIComponent(puzzle.fen)}`, "Open on the analysis board"]}
    />
  );
}

function MistakeMove({ item, onDone, ...rest }: Frame & { item: Mistake }) {
  const [line] = useState(() => [item.best]);
  const [bestSan] = useState(() => {
    try {
      return new Chess(item.fen).move({ from: item.best.slice(0, 2), to: item.best.slice(2, 4), promotion: item.best[4] || undefined }).san;
    } catch {
      return item.best;
    }
  });
  const o = useOutcome(rest.test, onDone);
  const solver = useSolver({ fen: item.fen, line, onDone: o.done, onWrong: o.onWrong, judge: (uci) => asGood(item, uci) });
  return (
    <Solving
      {...rest}
      solver={solver}
      failed={o.failed}
      title="From your own game"
      text={`Against ${item.opponent} you played ${item.played}. Find something better.`}
      why={solver.other ? `That works too. Stockfish's first choice was ${bestSan}.` : `${bestSan} was the move.`}
      link={[`/review?game=${item.gameId}&ply=${item.ply}`, `Ask why ${item.played} was wrong`]}
    />
  );
}

/** Another move counts when it keeps the position as good. */
async function asGood(item: Mistake, uci: string) {
  const c = new Chess(item.fen);
  const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
  if (m.san === item.played) return false;
  const { lines } = await getEngine("analysis").search(c.fen(), { depth: 16, movetime: 700 });
  if (!lines[0]) return false;
  const sign = m.color === "w" ? 1 : -1;
  return winPercent(sign * item.eval) - winPercent(sign * lineScore(lines[0])) < 5;
}
