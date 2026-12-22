"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "motion/react";
import { Chess, type Square } from "chess.js";
import {
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  ClipboardList,
  FileText,
  GraduationCap,
  Puzzle as PuzzleIcon,
  Radio,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { Board, type BoardMove } from "@/components/board/Board";
import { Logo } from "@/components/shell/Logo";
import { BotAvatar } from "@/components/play/parts";
import { Button, buttonClass } from "@/components/ui";
import { useSession } from "@/lib/data/session";
import { useRatings } from "@/lib/data/progress";
import { BOTS } from "@/lib/engine/bot-data";
import { loadPuzzles, pickPuzzle, uciToMove, type Puzzle } from "@/lib/puzzles";
import { NEW_RATING, updateRating, type Rating } from "@/lib/rating";
import { useSettings } from "@/lib/settings";
import { playSound } from "@/lib/sounds";
import { BANDS, bandFor, useOnboarding } from "@/lib/onboarding";

type Step = "hello" | "tour" | "coachTour" | "rating" | "puzzles" | "game" | "reveal";

const PLACEMENT_PUZZLES = 8;
const EASE = [0.16, 1, 0.3, 1] as const;

export function WelcomeFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const { profile, userId } = useSession();
  const [onboarding, setOnboarding, onboardingLoaded] = useOnboarding();
  const [ratings, setRatings, ratingsLoaded] = useRatings();
  const isCoach = profile?.role === "coach";
  const firstName = profile?.display_name.split(" ")[0];

  // Coming back from the placement game: straight to the reveal.
  const [step, setStep] = useState<Step>(params.get("step") === "reveal" ? "reveal" : "hello");
  const [estimate, setEstimate] = useState<Rating | null>(null);

  const finish = useCallback(
    (skipped = false) => {
      setOnboarding({ done: true, skipped, at: new Date().toISOString() });
      router.push(isCoach && skipped ? "/students" : "/");
    },
    [setOnboarding, router, isCoach],
  );

  const order: Step[] = isCoach ? ["hello", "coachTour", "rating", "puzzles", "game", "reveal"] : ["hello", "tour", "rating", "puzzles", "game", "reveal"];
  const progress = (order.indexOf(step) + 1) / order.length;

  if (userId === undefined || !onboardingLoaded || !ratingsLoaded) return <Backdrop />;

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-bg">
      <Backdrop />
      {/* top bar */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 py-4 md:px-8">
        <Logo />
        <div className="hidden h-1 max-w-xs flex-1 overflow-hidden rounded-full bg-surface-3 sm:block">
          <motion.div className="h-full rounded-full bg-accent" animate={{ width: `${progress * 100}%` }} transition={{ duration: 0.6, ease: EASE }} />
        </div>
        {step !== "reveal" ? (
          <button onClick={() => finish(true)} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text">
            Skip setup <X size={14} />
          </button>
        ) : (
          <span className="w-24" />
        )}
      </div>

      <div className="relative mx-auto flex min-h-[calc(100dvh-4.5rem)] max-w-4xl flex-col justify-center px-5 pb-12 md:px-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -16, filter: "blur(6px)" }}
            transition={{ duration: 0.55, ease: EASE }}
          >
            {step === "hello" && <Hello name={firstName} isCoach={isCoach} onNext={() => setStep(isCoach ? "coachTour" : "tour")} />}
            {step === "tour" && <Tour onNext={() => setStep("rating")} />}
            {step === "coachTour" && <CoachTour onRating={() => setStep("rating")} onDone={() => finish(false)} />}
            {step === "rating" && (
              <RatingIntro
                onStart={() => setStep("puzzles")}
                onSkip={() => {
                  setStep("reveal");
                }}
              />
            )}
            {step === "puzzles" && (
              <PlacementPuzzles
                onDone={(est) => {
                  setEstimate(est);
                  setRatings((r) => ({ ...r, puzzles: est, bots: { ...NEW_RATING, r: botStart(est.r), rd: 200 } }));
                  setStep("game");
                }}
              />
            )}
            {step === "game" && (
              <PlacementGame
                estimate={estimate?.r ?? ratings.puzzles.r}
                onPlay={(botId) => {
                  setOnboarding({ done: false, stage: "game", at: new Date().toISOString() });
                  router.push(`/play?bot=${botId}&tc=5%2B3&placement=1`);
                }}
                onSkip={() => setStep("reveal")}
              />
            )}
            {step === "reveal" && <Reveal bots={ratings.bots} puzzles={ratings.puzzles} played={onboarding?.stage === "game" && ratings.bots.games > 0} onDone={() => finish(false)} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Puzzle ratings run higher than playing strength; start the bot rating a little lower. */
const botStart = (puzzle: number) => Math.round(Math.max(400, Math.min(2400, puzzle - 150)) / 10) * 10;

/* ───────────────────────── backdrop ───────────────────────── */

function Backdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden">
      <motion.div
        className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-[radial-gradient(closest-side,var(--accent-glow),transparent)] opacity-60"
        animate={{ x: [0, 60, 0], y: [0, 40, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute -bottom-48 -right-32 h-[600px] w-[600px] rounded-full bg-[radial-gradient(closest-side,var(--accent-glow),transparent)] opacity-40"
        animate={{ x: [0, -50, 0], y: [0, -30, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--line)_1px,transparent_1px),linear-gradient(to_bottom,var(--line)_1px,transparent_1px)] bg-[size:64px_64px] opacity-[0.18] [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
    </div>
  );
}

/* ───────────────────────── hello ───────────────────────── */

function Hello({ name, isCoach, onNext }: { name?: string; isCoach: boolean; onNext: () => void }) {
  const words = `Welcome to Outpost${name ? `, ${name}` : ""}.`.split(" ");
  return (
    <div className="text-center">
      <motion.div
        initial={{ scale: 0.6, opacity: 0, rotate: -12 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 16, delay: 0.1 }}
        className="mx-auto grid h-20 w-20 place-items-center rounded-[26px] border border-accent/30 bg-accent-soft shadow-[0_0_80px_-10px_var(--accent-glow)]"
      >
        <MiniKnight />
      </motion.div>
      <h1 className="mx-auto mt-8 max-w-2xl text-4xl font-semibold tracking-[-0.035em] text-balance md:text-6xl">
        {words.map((w, i) => (
          <motion.span
            key={i}
            className="inline-block"
            initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ delay: 0.35 + i * 0.09, duration: 0.6, ease: EASE }}
          >
            {w}&nbsp;
          </motion.span>
        ))}
      </h1>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.35 + words.length * 0.09 + 0.1 }}
        className="mx-auto mt-5 max-w-md text-balance text-muted md:text-lg"
      >
        {isCoach
          ? "A quick look at the tools for running your students: lessons, homework and progress, all in one place."
          : "Two minutes to show you around, then a short placement to find your starting rating."}
      </motion.p>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + words.length * 0.09 + 0.25 }} className="mt-9">
        <Button variant="primary" size="lg" onClick={onNext}>
          Show me around <ArrowRight size={17} />
        </Button>
      </motion.div>
    </div>
  );
}

function MiniKnight() {
  return (
    <motion.svg viewBox="0 0 45 45" className="h-11 w-11 text-accent" animate={{ y: [0, -3, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>
      <motion.path
        d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.04-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-1-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.99 2.5-3c1 0 1 3 1 3"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.6, ease: "easeInOut", delay: 0.3 }}
      />
    </motion.svg>
  );
}

/* ───────────────────────── tours ───────────────────────── */

type Feature = { icon: React.ElementType; title: string; text: string };

const STUDENT_FEATURES: Feature[] = [
  { icon: Bot, title: "Play the bots", text: "Nine opponents from 400 to 3000, each with a style. Your rating moves after every rated game." },
  { icon: PuzzleIcon, title: "Puzzles", text: "Real positions matched to your level, by theme, or as a streak run." },
  { icon: BookOpen, title: "Openings", text: "Build a repertoire and drill it with spaced repetition until it sticks." },
  { icon: FileText, title: "Game review", text: "Stockfish grades every move, estimates how strong you played, and the AI coach explains it." },
  { icon: Trophy, title: "Leagues & live", text: "Weekly XP table with your group, and live games against your classmates." },
  { icon: GraduationCap, title: "Your coach", text: "Homework, lesson plans and notes from your coach land on your home page." },
];

const COACH_FEATURES: Feature[] = [
  { icon: Users, title: "Your students", text: "Share your invite code from Account. Each student's ratings, games and weak themes show up on their page." },
  { icon: GraduationCap, title: "Start a lesson", text: "Pick a length and a time. The AI reads their games and Chess.com/Lichess and plans the lesson around what isn't working." },
  { icon: ClipboardList, title: "Assignments", text: "Send puzzle sets by theme, opening lines to drill, bot games or notes, with due dates." },
  { icon: FileText, title: "Reviews", text: "Open any student game for an engine review, rating estimate and AI explanation, then export it to Word." },
  { icon: Trophy, title: "Group league", text: "Your students compete on a weekly XP table, which keeps them training between lessons." },
  { icon: Radio, title: "Live games", text: "Students can challenge each other in real time inside your group." },
];

function FeatureGrid({ features }: { features: Feature[] }) {
  return (
    <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {features.map((f, i) => (
        <motion.div
          key={f.title}
          initial={{ opacity: 0, y: 18, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.15 + i * 0.07, duration: 0.6, ease: EASE }}
          className="card card-hover spotlight rounded-2xl p-5"
        >
          <motion.span
            className="grid h-10 w-10 place-items-center rounded-xl border border-accent/30 bg-accent-soft text-accent"
            initial={{ rotate: -20, scale: 0.6 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={{ delay: 0.3 + i * 0.07, type: "spring", stiffness: 260, damping: 14 }}
          >
            <f.icon size={18} />
          </motion.span>
          <p className="mt-4 font-semibold">{f.title}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">{f.text}</p>
        </motion.div>
      ))}
    </div>
  );
}

function Tour({ onNext }: { onNext: () => void }) {
  return (
    <div>
      <StepHead eyebrow="The platform" title="Everything you need to get better" />
      <FeatureGrid features={STUDENT_FEATURES} />
      <div className="mt-9 flex justify-end">
        <Button variant="primary" size="lg" onClick={onNext}>
          Next: your rating <ArrowRight size={17} />
        </Button>
      </div>
    </div>
  );
}

function CoachTour({ onRating, onDone }: { onRating: () => void; onDone: () => void }) {
  return (
    <div>
      <StepHead eyebrow="For coaches" title="Run your students from one place" />
      <FeatureGrid features={COACH_FEATURES} />
      <div className="mt-9 flex flex-col-reverse items-stretch justify-end gap-2 sm:flex-row sm:items-center">
        <Button variant="ghost" size="lg" onClick={onRating}>
          Find my own rating too
        </Button>
        <Button variant="primary" size="lg" onClick={onDone}>
          Go to my dashboard <ArrowRight size={17} />
        </Button>
      </div>
    </div>
  );
}

function StepHead({ eyebrow, title, text, center = false }: { eyebrow: string; title: string; text?: string; center?: boolean }) {
  return (
    <div className={center ? "flex flex-col items-center text-center" : ""}>
      <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-accent">
        <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_10px_var(--accent-glow)]" />
        {eyebrow}
      </p>
      <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-[-0.03em] text-balance md:text-[44px] md:leading-[1.1]">{title}</h2>
      {text && <p className="mt-3 max-w-xl text-muted md:text-lg">{text}</p>}
    </div>
  );
}

/* ───────────────────────── rating explainer ───────────────────────── */

const SCALE_MIN = 400;
const SCALE_MAX = 2600;
const pct = (r: number) => ((Math.max(SCALE_MIN, Math.min(SCALE_MAX, r)) - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100;

function RatingScale({ value, delay = 0 }: { value?: number; delay?: number }) {
  const marks = BANDS.filter((b) => b.from >= 800);
  return (
    <div className="relative pt-10">
      <div className="relative h-3 overflow-hidden rounded-full bg-surface-3">
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,color-mix(in_oklab,var(--accent)_25%,transparent),var(--accent))]"
          initial={{ width: 0 }}
          animate={{ width: value != null ? `${pct(value)}%` : "100%" }}
          transition={{ duration: 1.6, delay, ease: EASE }}
        />
      </div>
      {value != null && (
        <motion.div
          className="absolute top-0 -translate-x-1/2"
          initial={{ left: "0%", opacity: 0 }}
          animate={{ left: `${pct(value)}%`, opacity: 1 }}
          transition={{ duration: 1.6, delay, ease: EASE }}
        >
          <span className="block rounded-md bg-accent px-2 py-0.5 text-xs font-semibold tabular text-accent-ink shadow-[0_0_24px_var(--accent-glow)]">You</span>
          <span className="mx-auto block h-3 w-px bg-accent" />
        </motion.div>
      )}
      <div className="relative mt-2 h-10">
        {marks.map((b, i) => (
          <motion.div
            key={b.from}
            className="absolute -translate-x-1/2 text-center"
            style={{ left: `${pct(b.from)}%` }}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: delay + 0.3 + i * 0.1 }}
          >
            <span className="mx-auto block h-1.5 w-px bg-faint" />
            <span className="block text-[11px] tabular text-muted">{b.from}</span>
            <span className="hidden whitespace-nowrap text-[10px] text-faint md:block">{b.label}</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function RatingIntro({ onStart, onSkip }: { onStart: () => void; onSkip: () => void }) {
  const points = [
    { t: "One number for your strength", d: "Ratings (often called Elo) put every player on the same scale. Most beginners sit between 600 and 1000; club players around 1500." },
    { t: "It moves after every game", d: "Beat someone rated higher and you climb a lot; lose to someone lower and you drop. Expected results barely move it." },
    { t: "The ? means not sure yet", d: "New ratings move fast while we learn about you. After about ten games the ? goes away." },
  ];
  return (
    <div>
      <StepHead eyebrow="Your rating" title="Let's find your starting point" text="8 puzzles that adapt to how you do, then one short game against a bot at your level. About five minutes." />
      <div className="mt-6">
        <RatingScale delay={0.2} />
      </div>
      <div className="mt-6 grid gap-3 md:grid-cols-3">
        {points.map((p, i) => (
          <motion.div
            key={p.t}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 + i * 0.1, ease: EASE, duration: 0.6 }}
            className="card rounded-2xl p-5"
          >
            <p className="font-semibold">{p.t}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{p.d}</p>
          </motion.div>
        ))}
      </div>
      <div className="mt-9 flex flex-col-reverse items-stretch justify-end gap-2 sm:flex-row sm:items-center">
        <Button variant="ghost" size="lg" onClick={onSkip}>
          Skip, start me at 1200
        </Button>
        <Button variant="primary" size="lg" onClick={onStart}>
          Start placement <ArrowRight size={17} />
        </Button>
      </div>
    </div>
  );
}

/* ───────────────────────── placement puzzles ───────────────────────── */

type PStatus = "loading" | "intro" | "solving" | "right" | "wrong";

function PlacementPuzzles({ onDone }: { onDone: (estimate: Rating) => void }) {
  const { settings } = useSettings();
  const [all, setAll] = useState<Puzzle[] | null>(null);
  const [est, setEst] = useState<Rating>({ ...NEW_RATING });
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<PStatus>("loading");
  const seen = useRef(new Set<string>());
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const sound = useCallback((n: Parameters<typeof playSound>[0]) => settings.sound && playSound(n, settings.volume), [settings.sound, settings.volume]);

  useEffect(() => {
    void loadPuzzles().then(setAll);
  }, []);

  const load = useCallback(
    (target: number) => {
      if (!all) return;
      const p = pickPuzzle(all, target, { exclude: seen.current });
      if (!p) return;
      seen.current.add(p.id);
      setPuzzle(p);
      setStep(0);
      setStatus("intro");
    },
    [all],
  );

  useEffect(() => {
    if (all && !puzzle) load(NEW_RATING.r);
  }, [all, puzzle, load]);

  // Opponent's setup move.
  useEffect(() => {
    if (status !== "intro" || !puzzle) return;
    const t = setTimeout(() => {
      const m = new Chess(puzzle.fen).move(uciToMove(puzzle.moves[0]));
      sound(m.captured ? "capture" : "move");
      setStep(1);
      setStatus("solving");
    }, 700);
    return () => clearTimeout(t);
  }, [status, puzzle, sound]);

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

  function grade(success: boolean) {
    if (!puzzle) return;
    const next = updateRating(est, puzzle.rating, success ? 1 : 0, 80);
    setEst(next);
    const res = [...results, success];
    setResults(res);
    later(() => {
      if (res.length >= PLACEMENT_PUZZLES) onDone({ ...next, games: res.length });
      else {
        setIndex(res.length);
        // Aim a little above the estimate after a win and below after a miss, to home in quickly.
        load(next.r + (success ? 60 : -60));
      }
    }, success ? 900 : 1400);
  }

  function onMove(m: BoardMove) {
    if (!puzzle || status !== "solving") return;
    const expected = puzzle.moves[step];
    const c = new Chess(fen);
    let played;
    try {
      played = c.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" });
    } catch {
      return;
    }
    const uci = played.from + played.to + (played.promotion ?? "");
    if (uci !== expected && !c.isCheckmate()) {
      sound("illegal");
      setStatus("wrong");
      grade(false);
      return;
    }
    sound(played.captured ? "capture" : c.inCheck() ? "check" : "move");
    const nextStep = step + 1;
    if (uci !== expected) setPuzzle({ ...puzzle, moves: [...puzzle.moves.slice(0, step), uci] });
    setStep(nextStep);
    if (nextStep >= puzzle.moves.length || c.isCheckmate()) {
      setStatus("right");
      sound("end");
      grade(true);
      return;
    }
    later(() => {
      const r = new Chess(c.fen()).move(uciToMove(puzzle.moves[nextStep]));
      sound(r.captured ? "capture" : "move");
      setStep(nextStep + 1);
    }, 420);
  }

  return (
    <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="mx-auto w-full max-w-[min(560px,calc(100dvh-11rem))]">
        <motion.div
          animate={status === "wrong" ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }}
          transition={{ duration: 0.35 }}
          className={`relative rounded-xl transition-shadow duration-500 ${
            status === "right" ? "shadow-[0_0_0_3px_var(--color-success),0_0_60px_-10px_var(--color-success)]" : status === "wrong" ? "shadow-[0_0_0_3px_var(--color-danger)]" : ""
          }`}
        >
          <Board fen={fen} orientation={userColor === "w" ? "white" : "black"} movable={status === "solving" ? userColor : "none"} lastMove={lastMove} onMove={onMove} />
          {status === "loading" && <div className="skeleton absolute inset-0 rounded-xl" />}
        </motion.div>
      </div>

      <div>
        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-accent">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Placement · puzzle {Math.min(index + 1, PLACEMENT_PUZZLES)} of {PLACEMENT_PUZZLES}
        </p>
        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em]">
          {status === "right" ? "Nice." : status === "wrong" ? "Not this time." : `Find the best move for ${userColor === "w" ? "White" : "Black"}`}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {status === "wrong"
            ? "No problem: the next one will be a little easier."
            : "There's always a strong move: a tactic, a mate or winning material. Take your time; there's no clock."}
        </p>

        <div className="mt-6 flex gap-1.5">
          {Array.from({ length: PLACEMENT_PUZZLES }, (_, i) => (
            <motion.span
              key={i}
              className={`grid h-7 flex-1 place-items-center rounded-lg border text-[11px] ${
                results[i] === true
                  ? "border-success/40 bg-success/15 text-success"
                  : results[i] === false
                    ? "border-danger/40 bg-danger/15 text-danger"
                    : i === index
                      ? "border-accent/50 bg-accent/10"
                      : "border-line bg-surface-2"
              }`}
              animate={results[i] !== undefined ? { scale: [0.8, 1.08, 1] } : {}}
              transition={{ duration: 0.4 }}
            >
              {results[i] === true ? <Check size={13} /> : results[i] === false ? <X size={13} /> : null}
            </motion.span>
          ))}
        </div>

        <div className="card mt-6 rounded-2xl p-4">
          <p className="text-xs text-muted">Estimate so far</p>
          <p className="mt-1 flex items-baseline gap-2">
            <Count value={Math.round(est.r)} className="text-3xl font-semibold tracking-[-0.03em]" />
            <span className="text-sm text-faint">± {Math.round(est.rd / 10) * 10}</span>
          </p>
        </div>

        {status === "solving" && (
          <button onClick={() => (setStatus("wrong"), grade(false))} className="mt-4 text-sm text-muted underline-offset-4 hover:text-text hover:underline">
            I don&apos;t see it, next puzzle
          </button>
        )}
      </div>
    </div>
  );
}

function Count({ value, className = "" }: { value: number; className?: string }) {
  const mv = useMotionValue(value);
  const rounded = useTransform(mv, (v) => Math.round(v));
  useEffect(() => {
    const c = animate(mv, value, { duration: 0.9, ease: EASE });
    return () => c.stop();
  }, [mv, value]);
  return <motion.span className={`tabular ${className}`}>{rounded}</motion.span>;
}

/* ───────────────────────── placement game ───────────────────────── */

function PlacementGame({ estimate, onPlay, onSkip }: { estimate: number; onPlay: (botId: string) => void; onSkip: () => void }) {
  const target = botStart(estimate);
  const bot = [...BOTS].filter((b) => b.rating <= 2500).sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target))[0];
  return (
    <div className="grid items-center gap-10 md:grid-cols-[1fr_auto]">
      <div>
        <StepHead
          eyebrow="Placement · game"
          title={`Now one game against ${bot.name}`}
          text={`Puzzles put you around ${Math.round(estimate)}. ${bot.name} plays at about ${bot.rating}: a fair test. 5 minutes each plus 3 seconds a move; it counts for your rating.`}
        />
        <div className="mt-9 flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center">
          <Button variant="primary" size="lg" onClick={() => onPlay(bot.id)}>
            Play {bot.name} <ArrowRight size={17} />
          </Button>
          <Button variant="ghost" size="lg" onClick={onSkip}>
            Skip the game
          </Button>
        </div>
      </div>
      <motion.div
        initial={{ opacity: 0, scale: 0.9, rotate: 4 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 160, damping: 18, delay: 0.2 }}
        className="card spotlight mx-auto w-64 rounded-3xl p-6 text-center"
      >
        <motion.div
          className="mx-auto w-fit rounded-full shadow-[0_0_60px_-10px_var(--accent-glow)]"
          animate={{ y: [0, -5, 0] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <BotAvatar bot={bot} size={96} />
        </motion.div>
        <p className="mt-4 text-lg font-semibold">{bot.name}</p>
        <p className="text-sm tabular text-muted">
          {bot.rating} · <span className="capitalize">{bot.style}</span>
        </p>
        <p className="mt-3 text-sm italic leading-relaxed text-muted">&ldquo;{bot.tagline}&rdquo;</p>
      </motion.div>
    </div>
  );
}

/* ───────────────────────── reveal ───────────────────────── */

function Reveal({ bots, puzzles, played, onDone }: { bots: Rating; puzzles: Rating; played: boolean; onDone: () => void }) {
  const fresh = bots.games === 0 && puzzles.games === 0 && bots.r === NEW_RATING.r;
  return (
    <div className="text-center">
      <StepHead center eyebrow="You're placed" title={fresh ? "You start at 1200" : "Here's where you start"} />
      <div className="mx-auto mt-10 grid max-w-xl gap-4 sm:grid-cols-2">
        {[
          { label: "Playing rating", r: bots, delay: 0.2 },
          { label: "Puzzle rating", r: puzzles, delay: 0.45 },
        ].map((x) => (
          <motion.div
            key={x.label}
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: x.delay, duration: 0.7, ease: EASE }}
            className="card relative overflow-hidden rounded-3xl p-6"
          >
            <div className="pointer-events-none absolute inset-x-0 -top-20 mx-auto h-40 w-40 rounded-full bg-[radial-gradient(closest-side,var(--accent-glow),transparent)]" />
            <p className="relative text-sm text-muted">{x.label}</p>
            <p className="relative mt-2 text-6xl font-semibold tracking-[-0.04em]">
              <RevealNumber to={Math.round(x.r.r)} delay={x.delay + 0.2} />
              {x.r.rd > 110 && <span className="align-top text-2xl text-faint">?</span>}
            </p>
            <p className="relative mt-2 text-sm text-accent">{bandFor(x.r.r)}</p>
          </motion.div>
        ))}
      </div>
      <div className="mx-auto mt-10 max-w-2xl text-left">
        <RatingScale value={bots.r} delay={0.9} />
      </div>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 }} className="mx-auto mt-6 max-w-lg text-balance text-muted">
        {played
          ? "That includes your placement game. "
          : ""}
        The <span className="text-text">?</span> means it&apos;s still settling: the next few games move it a lot. Play rated games against the bots to climb, and solve puzzles to push the puzzle rating.
      </motion.p>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.9 }} className="mt-9 flex flex-col items-center justify-center gap-2 sm:flex-row">
        <Button variant="primary" size="lg" onClick={onDone}>
          <Sparkles size={17} /> Start training
        </Button>
        <Link href="/play" onClick={onDone} className={buttonClass("ghost", "lg")}>
          Play another game
        </Link>
      </motion.div>
    </div>
  );
}

function RevealNumber({ to, delay }: { to: number; delay: number }) {
  const mv = useMotionValue(0);
  const rounded = useTransform(mv, (v) => Math.round(v));
  useEffect(() => {
    const c = animate(mv, to, { duration: 1.6, delay, ease: EASE });
    return () => c.stop();
  }, [mv, to, delay]);
  return <motion.span className="tabular">{rounded}</motion.span>;
}
