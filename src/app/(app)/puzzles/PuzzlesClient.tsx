"use client";

import { send } from "@/lib/data/send";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Chess, type Square } from "chess.js";
import { ArrowRight, Flame, Lightbulb, Microscope, Puzzle as PuzzleIcon, RotateCcw, Trophy, X } from "lucide-react";
import { Board, type Arrow, type BoardMove, type Mark } from "@/components/board/Board";
import { Button, Card } from "@/components/ui";
import { THEMES, loadPuzzles, pickPuzzle, uciToMove, usePuzzleStats, type Puzzle } from "@/lib/puzzles";
import { useAddXp, useRatings, XP } from "@/lib/data/progress";
import { formatRating, updateRating } from "@/lib/rating";
import { useSettings } from "@/lib/settings";
import { useSession } from "@/lib/data/session";
import { playSound } from "@/lib/sounds";

type Mode = "rated" | "theme" | "streak" | "set";
type Status = "loading" | "intro" | "solving" | "wrong" | "solved" | "failed";

export function PuzzlesClient() {
  const params = useSearchParams();
  const setIds = useMemo(() => params.get("set")?.split(",").filter(Boolean) ?? null, [params]);
  const assignment = params.get("assignment");
  const asked = THEMES.find((t) => t.id === params.get("theme"))?.id;
  const [mode, setMode] = useState<Mode>(setIds ? "set" : asked ? "theme" : "rated");
  const [theme, setTheme] = useState<string>(asked ?? "fork");
  const [all, setAll] = useState<Puzzle[] | null>(null);
  const [ratings, setRatings, ratingsLoaded] = useRatings();
  const [stats, setStats] = usePuzzleStats();
  const addXp = useAddXp();
  const { settings } = useSettings();
  const { supabase } = useSession();

  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [step, setStep] = useState(0); // index into puzzle.moves already played
  const [status, setStatus] = useState<Status>("loading");
  const [hint, setHint] = useState<{ arrows: Arrow[]; marks: Mark[] }>({ arrows: [], marks: [] });
  const [usedHelp, setUsedHelp] = useState(false);
  const [delta, setDelta] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [setIndex, setSetIndex] = useState(0);
  const [setScore, setSetScore] = useState(0);
  const graded = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const sound = useCallback((n: Parameters<typeof playSound>[0]) => settings.sound && playSound(n, settings.volume), [settings.sound, settings.volume]);
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    void loadPuzzles().then(setAll);
  }, []);

  /* positions */
  const fen = useMemo(() => {
    if (!puzzle) return new Chess().fen();
    const c = new Chess(puzzle.fen);
    for (const m of puzzle.moves.slice(0, step)) c.move(uciToMove(m));
    return c.fen();
  }, [puzzle, step]);
  const lastMove = useMemo((): [Square, Square] | null => {
    if (!puzzle || step === 0) return null;
    const m = puzzle.moves[step - 1];
    return [m.slice(0, 2) as Square, m.slice(2, 4) as Square];
  }, [puzzle, step]);
  const userColor = puzzle ? (new Chess(puzzle.fen).turn() === "w" ? "b" : "w") : "w";
  const turn = fen.split(" ")[1];

  /* choose the next puzzle */
  const next = useCallback(
    (opts?: { streakLevel?: number; index?: number }) => {
      if (!all) return;
      timers.current.forEach(clearTimeout);
      timers.current = [];
      let p: Puzzle | null = null;
      if (mode === "set" && setIds) {
        const id = setIds[opts?.index ?? 0];
        p = all.find((x) => x.id === id) ?? null;
      } else {
        const exclude = new Set(stats.recent);
        const target =
          mode === "streak" ? 600 + (opts?.streakLevel ?? 0) * 70 : Math.round(ratings.puzzles.r + (Math.random() - 0.5) * 100);
        p = pickPuzzle(all, target, { theme: mode === "theme" ? theme : undefined, exclude });
      }
      setPuzzle(p);
      setStep(0);
      setHint({ arrows: [], marks: [] });
      setUsedHelp(false);
      setDelta(null);
      graded.current = false;
      setStatus(p ? "intro" : "loading");
    },
    [all, mode, setIds, stats.recent, ratings.puzzles.r, theme],
  );

  // First puzzle once everything is ready, and whenever the mode/theme changes.
  const started = useRef("");
  useEffect(() => {
    if (!all || !ratingsLoaded) return;
    const key = `${mode}:${theme}`;
    if (started.current === key) return;
    started.current = key;
    setStreak(0);
    setSetIndex(0);
    setSetScore(0);
    next({ streakLevel: 0, index: 0 });
  }, [all, ratingsLoaded, mode, theme, next]);

  // Play the opponent's setup move.
  useEffect(() => {
    if (status !== "intro" || !puzzle) return;
    const t = setTimeout(() => {
      const c = new Chess(puzzle.fen);
      const m = c.move(uciToMove(puzzle.moves[0]));
      sound(m.captured ? "capture" : "move");
      setStep(1);
      setStatus("solving");
    }, 650);
    return () => clearTimeout(t);
  }, [status, puzzle, sound]);

  function grade(success: boolean) {
    if (!puzzle || graded.current) return;
    graded.current = true;
    const counts = mode === "rated" || mode === "theme";
    if (counts && !usedHelp) {
      const before = ratings.puzzles;
      const after = updateRating(before, puzzle.rating, success ? 1 : 0, 80);
      setRatings({ ...ratings, puzzles: after });
      setDelta(Math.round(after.r) - Math.round(before.r));
    }
    setStats((s) => {
      const themes = { ...s.themes };
      for (const t of puzzle.themes) {
        const cur = themes[t] ?? { s: 0, f: 0 };
        themes[t] = success ? { ...cur, s: cur.s + 1 } : { ...cur, f: cur.f + 1 };
      }
      return {
        ...s,
        solved: s.solved + (success ? 1 : 0),
        failed: s.failed + (success ? 0 : 1),
        recent: [puzzle.id, ...s.recent].slice(0, 400),
        themes,
        bestStreak: mode === "streak" && success ? Math.max(s.bestStreak, streak + 1) : s.bestStreak,
      };
    });
    addXp(success ? XP.puzzleSolved : XP.puzzleFailed);
    if (mode === "streak") setStreak((x) => (success ? x + 1 : x));
    if (mode === "set" && success) setSetScore((x) => x + 1);
  }

  function onMove(m: BoardMove) {
    if (!puzzle || (status !== "solving" && status !== "wrong")) return;
    const expected = puzzle.moves[step];
    const c = new Chess(fen);
    let played;
    try {
      played = c.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" });
    } catch {
      return;
    }
    const uci = played.from + played.to + (played.promotion ?? "");
    // Any mate is a solution, even if it isn't the stored one.
    const correct = uci === expected || c.isCheckmate();
    if (!correct) {
      sound("illegal");
      setStatus("wrong");
      grade(false);
      return;
    }
    sound(played.captured ? "capture" : c.inCheck() ? "check" : "move");
    setHint({ arrows: [], marks: [] });
    const nextStep = step + 1;
    // Replace the stored move with the played one, so the position stays consistent.
    if (uci !== expected) setPuzzle({ ...puzzle, moves: [...puzzle.moves.slice(0, step), uci] });
    setStep(nextStep);
    if (nextStep >= puzzle.moves.length || c.isCheckmate()) {
      setStatus("solved");
      sound("end");
      grade(true);
      return;
    }
    setStatus("solving");
    later(() => {
      const reply = puzzle.moves[nextStep];
      const c2 = new Chess(c.fen());
      const r = c2.move(uciToMove(reply));
      sound(r.captured ? "capture" : c2.inCheck() ? "check" : "move");
      setStep(nextStep + 1);
    }, 420);
  }

  function showHint() {
    if (!puzzle) return;
    setUsedHelp(true);
    const m = puzzle.moves[step];
    setHint({ arrows: [], marks: [{ square: m.slice(0, 2) as Square, color: "accent" }] });
  }

  function showSolution() {
    if (!puzzle) return;
    grade(false);
    setUsedHelp(true);
    setStatus("failed");
    // Play out the rest of the solution.
    let s = step;
    const play = () => {
      if (s >= puzzle.moves.length) return;
      s += 1;
      setStep(s);
      sound("move");
      later(play, 650);
    };
    later(play, 200);
  }

  function retry() {
    setStatus("solving");
    setHint({ arrows: [], marks: [] });
  }

  function onNext() {
    if (mode === "streak") {
      if (status === "solved") next({ streakLevel: streak });
      else {
        setStreak(0);
        next({ streakLevel: 0 });
      }
    } else if (mode === "set") {
      const i = setIndex + 1;
      setSetIndex(i);
      if (setIds && i < setIds.length) next({ index: i });
      else {
        setPuzzle(null);
        if (assignment && supabase) {
          send(supabase.from("assignments").update({ completed_at: new Date().toISOString() }).eq("id", assignment));
        }
      }
    } else next();
  }

  const finishedSet = mode === "set" && setIds && !puzzle && status !== "loading" && setIndex >= setIds.length;
  const ended = status === "solved" || status === "failed" || (mode === "streak" && status === "wrong");
  const r = ratings.puzzles;

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-8rem))] flex-1 lg:mx-0">
          <motion.div animate={status === "wrong" ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
            <Board
              fen={fen}
              orientation={userColor === "w" ? "white" : "black"}
              movable={(status === "solving" || (status === "wrong" && mode !== "streak")) && turn === userColor ? userColor : "none"}
              lastMove={lastMove}
              onMove={onMove}
              shapes={hint.arrows}
              marks={hint.marks}
            />
          </motion.div>
        </div>

        <div className="flex w-full flex-col gap-4 lg:sticky lg:top-8 lg:w-[360px] lg:shrink-0">
          <Card className="p-1">
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ["rated", "Rated", Trophy],
                  ["theme", "Themes", PuzzleIcon],
                  ["streak", "Streak", Flame],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  onClick={() => setMode(id)}
                  className={`relative flex items-center justify-center gap-1.5 rounded-md py-2 text-sm transition-colors duration-200 ${
                    mode === id ? "text-text" : "text-muted hover:text-text"
                  }`}
                >
                  {mode === id && <motion.span
                      layoutId="pz-mode"
                      className="absolute inset-0 rounded-md border border-line-strong bg-surface-2"
                      transition={{ type: "spring", stiffness: 500, damping: 38 }}
                    />}
                  <Icon size={14} className="relative" />
                  <span className="relative">{label}</span>
                </button>
              ))}
            </div>
          </Card>

          {mode === "theme" && (
            <Card className="p-3">
              <div className="flex flex-wrap gap-1.5">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTheme(t.id)}
                    className={`btn rounded-lg border px-2.5 py-1 text-xs ${
                      theme === t.id
                        ? "border-accent/50 bg-accent-soft text-accent "
                        : "border-line text-muted hover:border-line-strong hover:text-text"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              {mode === "streak" ? (
                <div>
                  <p className="text-xs text-muted">Current streak</p>
                  <p className="flex items-center gap-2 text-3xl font-semibold tabular">
                    <Flame size={22} className="text-accent" />
                    <AnimatePresence mode="popLayout">
                      <motion.span key={streak} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }}>
                        {streak}
                      </motion.span>
                    </AnimatePresence>
                  </p>
                  <p className="text-xs text-faint">Best {stats.bestStreak}</p>
                </div>
              ) : mode === "set" ? (
                <div>
                  <p className="text-xs text-muted">Assigned set</p>
                  <p className="text-2xl font-semibold tabular">
                    {Math.min(setIndex + 1, setIds?.length ?? 0)} / {setIds?.length ?? 0}
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-xs text-muted">Puzzle rating</p>
                  <p className="flex items-baseline gap-2 text-3xl font-semibold tabular">
                    {formatRating(r)}
                    <AnimatePresence>
                      {delta !== null && (
                        <motion.span
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`text-base font-semibold ${delta >= 0 ? "text-success" : "text-danger"}`}
                        >
                          {delta >= 0 ? `+${delta}` : delta}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </p>
                </div>
              )}
              {puzzle && (status === "solved" || status === "failed") && (
                <span className="text-right text-xs text-muted">
                  Puzzle
                  <span className="block text-base font-semibold text-text tabular">{puzzle.rating}</span>
                </span>
              )}
            </div>

            <div className="px-5 py-5">
              {finishedSet ? (
                <div className="text-center">
                  <Trophy className="mx-auto text-accent" size={28} />
                  <p className="mt-2 font-semibold">Set complete</p>
                  <p className="text-sm text-muted">
                    {setScore} of {setIds!.length} solved on the first try.
                  </p>
                  {assignment && <p className="mt-1 text-xs text-faint">Your coach can see this on their dashboard.</p>}
                  <Link href="/" className="mt-4 inline-block text-sm text-accent hover:underline">
                    Back home
                  </Link>
                </div>
              ) : (
                <StatusLine status={status} userColor={userColor} streakMode={mode === "streak"} />
              )}
            </div>

            {!finishedSet && (
              <div className="flex gap-2 border-t border-line p-3">
                {ended ? (
                  <>
                    <Button variant="primary" className="flex-1" onClick={onNext}>
                      {mode === "streak" && status !== "solved" ? (
                        <>
                          <RotateCcw size={15} /> New streak
                        </>
                      ) : (
                        <>
                          Next puzzle <ArrowRight size={15} />
                        </>
                      )}
                    </Button>
                    {puzzle && (
                      <Link
                        href={`/analysis?fen=${encodeURIComponent(fen)}`}
                        className="grid h-10 w-10 place-items-center rounded-lg border border-line text-muted hover:text-text"
                        title="Analyze position"
                      >
                        <Microscope size={16} />
                      </Link>
                    )}
                  </>
                ) : status === "wrong" ? (
                  <>
                    <Button variant="primary" className="flex-1" onClick={retry}>
                      <RotateCcw size={15} /> Try again
                    </Button>
                    <Button onClick={showSolution}>Solution</Button>
                  </>
                ) : (
                  <>
                    <Button className="flex-1" onClick={showHint} disabled={status !== "solving" || mode === "streak"}>
                      <Lightbulb size={15} /> Hint
                    </Button>
                    <Button onClick={showSolution} disabled={status !== "solving"}>
                      Solution
                    </Button>
                  </>
                )}
              </div>
            )}
          </Card>

          <Card className="grid grid-cols-3 divide-x divide-line text-center">
            <Stat label="Solved" value={stats.solved} />
            <Stat label="Failed" value={stats.failed} />
            <Stat label="Success" value={stats.solved + stats.failed ? `${Math.round((stats.solved / (stats.solved + stats.failed)) * 100)}%` : "-"} />
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="py-3">
      <p className="text-lg font-semibold tabular">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function StatusLine({ status, userColor, streakMode }: { status: Status; userColor: "w" | "b"; streakMode: boolean }) {
  const side = userColor === "w" ? "White" : "Black";
  const content: Record<Exclude<Status, "solved">, { icon: React.ReactNode; title: string; text: string; tone: string }> = {
    loading: { icon: <PuzzleIcon size={18} />, title: "Loading puzzles…", text: "", tone: "bg-surface-3 text-muted" },
    intro: { icon: <PuzzleIcon size={18} />, title: "Get ready", text: "Watch your opponent's move.", tone: "bg-surface-3 text-muted" },
    solving: {
      icon: <span className={`h-4 w-4 rounded-full ring-1 ring-line-strong ${userColor === "w" ? "bg-[#efefef]" : "bg-[#222]"}`} />,
      title: "Your move",
      text: `Find the best move for ${side}.`,
      tone: "bg-surface-3 text-text",
    },
    wrong: {
      icon: <X size={18} />,
      title: "That's not it",
      text: streakMode ? "The streak is over." : "Try again, or see the solution.",
      tone: "bg-danger/15 text-danger",
    },
    failed: { icon: <Lightbulb size={18} />, title: "Solution", text: "Study the line, then move on.", tone: "bg-accent-soft text-accent" },
  };
  // The one moment worth celebrating gets the amber slab.
  if (status === "solved")
    return (
      <div className="slab -mx-5 -my-5 bg-accent px-5 py-4 text-accent-ink">
        <p className="display text-5xl">Solved</p>
        <p className="mt-1 text-sm">You found the best move for {side}.</p>
      </div>
    );
  const c = content[status];
  return (
    <AnimatePresence mode="wait">
      <motion.div key={status} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="flex items-center gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${c.tone}`}>{c.icon}</span>
        <div>
          <p className="font-semibold">{c.title}</p>
          {c.text && <p className="text-sm text-muted">{c.text}</p>}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
