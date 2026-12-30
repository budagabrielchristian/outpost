"use client";

import { send } from "@/lib/data/send";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Lightbulb } from "lucide-react";
import { Chess } from "chess.js";
import { Button, Card, buttonClass } from "@/components/ui";
import { useSolver } from "@/components/puzzles/Solver";
import { buildDaily, dayKey, doneToday, finishItem, streakNow, weakTheme, type Daily, type DailyItem, type PuzzleHomework } from "@/lib/daily";
import { useGames } from "@/lib/data/games";
import { useAddXp, useRatings, XP } from "@/lib/data/progress";
import { isDue, useRepertoires, useSrs } from "@/lib/data/repertoire";
import { useSession } from "@/lib/data/session";
import { useDaily } from "@/lib/data/useDaily";
import { useStrengths } from "@/lib/data/useStrengths";
import { getEngine, lineScore, winPercent } from "@/lib/engine/engine";
import { THEMES, loadPuzzles, usePuzzleStats, type Puzzle } from "@/lib/puzzles";

type Homework = { puzzles: PuzzleHomework[]; other: number };

/** Puzzle sets still open from the coach, oldest first, and how many other tasks wait on Home. */
function useHomework(): Homework | null {
  const { supabase, userId } = useSession();
  const [work, setWork] = useState<Homework | null>(null);
  useEffect(() => {
    if (userId === undefined) return;
    if (!supabase || !userId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- visitors have no coach
      setWork({ puzzles: [], other: 0 });
      return;
    }
    let live = true;
    void supabase
      .from("assignments")
      .select("id, kind, payload")
      .eq("student_id", userId)
      .is("completed_at", null)
      .order("created_at")
      .then(({ data }) => {
        if (!live) return;
        const rows = (data ?? []) as { id: string; kind: string; payload: { ids?: string[] } }[];
        const sets = rows.filter((r) => r.kind === "puzzles" && r.payload.ids?.length);
        setWork({ puzzles: sets.map((r) => ({ id: r.id, ids: r.payload.ids! })), other: rows.length - sets.length });
      });
    return () => {
      live = false;
    };
  }, [supabase, userId]);
  return work;
}

export function TodayLoading() {
  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-8" aria-busy>
      <p className="sr-only">Picking your positions</p>
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="skeleton mx-auto aspect-square w-full max-w-[min(100%,calc(100dvh-8rem))] flex-1 lg:mx-0" />
        <div className="skeleton h-64 w-full lg:w-[360px]" />
      </div>
    </div>
  );
}

export function TodayClient() {
  const [daily, setDaily, dailyLoaded] = useDaily();
  const [stats, setStats, statsLoaded] = usePuzzleStats();
  const [ratings, , ratingsLoaded] = useRatings();
  const { games, loaded: gamesLoaded } = useGames();
  const { data, ready } = useStrengths();
  const { supabase } = useSession();
  const homework = useHomework();
  const addXp = useAddXp();
  const [puzzles, setPuzzles] = useState<Puzzle[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [today] = useState(() => dayKey());

  useEffect(() => {
    void loadPuzzles().then(setPuzzles, () => setFailed(true));
  }, []);

  // Pick today's five once everything they come from is here. They stay the same all day, on every device.
  const allReady = dailyLoaded && statsLoaded && ratingsLoaded && gamesLoaded && ready && !!homework && !!puzzles;
  const fresh = daily.date !== today;
  const built = useRef(false);
  useEffect(() => {
    if (!allReady || !fresh || built.current) return;
    built.current = true;
    setDaily((state) =>
      buildDaily({
        state,
        today,
        games,
        homework: homework!.puzzles,
        puzzles: puzzles!,
        rating: ratings.puzzles.r,
        recent: stats.recent,
        theme: weakTheme(data.weaknesses),
      }),
    );
  }, [allReady, fresh, setDaily, today, games, homework, puzzles, ratings.puzzles.r, stats.recent, data.weaknesses]);

  /** Saves the result straight away; the board stays until the player moves on. */
  function record(item: DailyItem, solved: boolean) {
    const next = finishItem(daily, solved);
    setDaily(next);
    addXp(solved ? XP.puzzleSolved : XP.puzzleFailed);
    if (item.kind !== "puzzle") return;
    const p = puzzles?.find((x) => x.id === item.id);
    if (p)
      setStats((s) => {
        const themes = { ...s.themes };
        for (const t of p.themes) {
          const cur = themes[t] ?? { s: 0, f: 0 };
          themes[t] = solved ? { ...cur, s: cur.s + 1 } : { ...cur, f: cur.f + 1 };
        }
        return { ...s, solved: s.solved + (solved ? 1 : 0), failed: s.failed + (solved ? 0 : 1), recent: [p.id, ...s.recent].slice(0, 400), themes };
      });
    // The last puzzle of an assigned set hands the whole set in.
    const set = homework?.puzzles.find((h) => h.id === item.assignment);
    if (set && supabase && set.ids.every((id) => next.homework[set.id]?.includes(id))) {
      send(supabase.from("assignments").update({ completed_at: new Date().toISOString() }).eq("id", set.id));
    }
  }

  // `at` lags behind the saved results, so a finished position stays on the board until "Next".
  const [at, setAt] = useState<number | null>(null);
  if (failed)
    return (
      <div className="mx-auto max-w-6xl p-5 md:p-10">
        <h1 className="text-[52px] md:text-[84px]">Five minutes</h1>
        <p className="mt-5 text-danger">The puzzles didn&apos;t load. Check your connection and reload the page.</p>
      </div>
    );
  if (fresh || !puzzles || !dailyLoaded || !homework)
    return <TodayLoading />;

  const index = at ?? daily.results.length;
  if (index >= daily.items.length) return <Finished daily={daily} other={homework.other} puzzlesLeft={puzzlesLeft(homework, daily)} />;

  const item = daily.items[index];
  const props = {
    item,
    index,
    daily,
    onDone: (ok: boolean) => {
      setAt(index);
      record(item, ok);
    },
    onNext: () => setAt(index + 1),
  };
  if (item.kind === "mistake") return <MistakeStep key={index} {...props} item={item} />;
  const puzzle = puzzles.find((p) => p.id === item.id);
  return puzzle ? <PuzzleStep key={index} {...props} puzzle={puzzle} /> : <Missing key={index} onNext={() => { props.onDone(false); props.onNext(); }} />;
}

function puzzlesLeft(h: Homework, d: Daily) {
  return h.puzzles.reduce((n, s) => n + s.ids.filter((id) => !d.homework[s.id]?.includes(id)).length, 0);
}

type StepProps = { item: DailyItem; index: number; daily: Daily; onDone: (ok: boolean) => void; onNext: () => void };

/** The puzzle collection changed and this one is gone. */
function Missing({ onNext }: { onNext: () => void }) {
  return (
    <div className="mx-auto max-w-md p-10 text-center">
      <p className="font-semibold">This puzzle is no longer available</p>
      <Button className="mt-5" onClick={onNext}>
        Next position
      </Button>
    </div>
  );
}

const themeLabel = (p: Puzzle) => p.themes.map((t) => THEMES.find((x) => x.id === t)?.label).find(Boolean);

function PuzzleStep({ item, puzzle, onDone, ...rest }: StepProps & { puzzle: Puzzle }) {
  const [line] = useState(() => puzzle.moves.slice(1));
  const s = useSolver({ fen: puzzle.fen, setup: puzzle.moves[0], line, onDone });
  const homework = item.kind === "puzzle" && item.from === "homework";
  const label = themeLabel(puzzle);
  return (
    <Step
      {...rest}
      solver={s}
      title={homework ? "From your coach" : "Your move"}
      text={`Find the best move for ${s.solver === "w" ? "White" : "Black"}.`}
      after={[label && `Theme: ${label.toLowerCase()}.`, `Puzzle rated ${puzzle.rating}.`].filter(Boolean).join(" ")}
      link={{ href: `/analysis?fen=${encodeURIComponent(puzzle.fen)}`, label: "Open on the analysis board" }}
    />
  );
}

function MistakeStep({ item, onDone, ...rest }: Omit<StepProps, "item"> & { item: Extract<DailyItem, { kind: "mistake" }> }) {
  const [line] = useState(() => [item.best]);
  const [bestSan] = useState(() => {
    try {
      return new Chess(item.fen).move({ from: item.best.slice(0, 2), to: item.best.slice(2, 4), promotion: item.best[4] || undefined }).san;
    } catch {
      return item.best;
    }
  });
  const s = useSolver({
    fen: item.fen,
    line,
    onDone,
    // Another move counts when it keeps the position as good.
    judge: async (uci) => {
      const c = new Chess(item.fen);
      const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
      if (m.san === item.played) return false;
      const { lines } = await getEngine("analysis").search(c.fen(), { depth: 16, movetime: 700 });
      if (!lines[0]) return false;
      const sign = m.color === "w" ? 1 : -1;
      return winPercent(sign * item.eval) - winPercent(sign * lineScore(lines[0])) < 5;
    },
  });
  return (
    <Step
      {...rest}
      solver={s}
      title="From your own game"
      text={`Against ${item.opponent} you played ${item.played}. Find something better.`}
      after={s.other ? `That works too. Stockfish's first choice was ${bestSan}.` : `${bestSan} was the move.`}
      link={{ href: `/review?game=${item.gameId}&ply=${item.ply}`, label: `Ask why ${item.played} was wrong` }}
    />
  );
}

function Step({
  solver,
  title,
  text,
  after,
  link,
  index,
  daily,
  onNext,
}: {
  solver: ReturnType<typeof useSolver>;
  title: string;
  text: string;
  after: string;
  link: { href: string; label: string };
  index: number;
  daily: Daily;
  onNext: () => void;
}) {
  const { status } = solver;
  const over = daily.results.length > index;
  const solved = status === "solved";
  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-8">
      <h1 className="sr-only">Five minutes a day</h1>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-8rem))] flex-1 lg:mx-0">{solver.board}</div>
        <div className="w-full lg:sticky lg:top-8 lg:w-[360px] lg:shrink-0">
          <Progress daily={daily} index={index} />
          <Card className="mt-4 overflow-hidden">
            {solved ? (
              <div className="slab bg-accent px-5 py-5 text-accent-ink" role="status">
                <p className="display text-5xl">Solved</p>
                <p className="mt-2 text-sm font-medium">{after}</p>
              </div>
            ) : (
              <div className="px-5 py-5" role="status">
                <h2 className="text-lg font-bold">
                  {status === "wrong" ? "That's not it" : status === "shown" ? "Here's the answer" : status === "checking" ? "Checking your move" : title}
                </h2>
                <p className="mt-1 text-sm text-muted">{status === "wrong" ? "Try again, or see the answer." : status === "shown" ? after : text}</p>
              </div>
            )}
            <div className="flex gap-2 border-t border-line p-3">
              {over ? (
                <Button variant="primary" className="flex-1" onClick={onNext}>
                  {index + 1 < daily.items.length ? "Next position" : "Finish"} <ArrowRight size={15} />
                </Button>
              ) : (
                <>
                  <Button className="flex-1" onClick={solver.hint} disabled={status !== "solving" && status !== "wrong"}>
                    <Lightbulb size={15} /> Hint
                  </Button>
                  <Button onClick={solver.show} disabled={status !== "solving" && status !== "wrong"}>
                    Show the answer
                  </Button>
                </>
              )}
            </div>
          </Card>
          {over && (
            <Link href={link.href} className="mt-4 inline-block text-sm font-medium text-accent hover:underline">
              {link.label}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

/** One bar per position: amber when found on the first try. */
function Progress({ daily, index }: { daily: Daily; index: number }) {
  return (
    <div>
      <p className="text-sm font-medium">
        Position {index + 1} of {daily.items.length}
      </p>
      <div className="mt-2 flex gap-1" aria-hidden>
        {daily.items.map((_, i) => (
          <span key={i} className="h-2 flex-1 bg-surface-3">
            {i < daily.results.length && <span className={`grow-x block h-full ${daily.results[i] ? "bg-accent" : "bg-line-strong"}`} />}
          </span>
        ))}
      </div>
    </div>
  );
}

function Finished({ daily, other, puzzlesLeft }: { daily: Daily; other: number; puzzlesLeft: number }) {
  const { profile } = useSession();
  const [reps] = useRepertoires();
  const [srs] = useSrs();
  const due = reps.flatMap((r) => r.lines).filter((l) => isDue(srs[l.id])).length;
  const right = daily.results.filter(Boolean).length;
  const streak = streakNow(daily);
  const again = daily.items.filter((it, i) => it.kind === "mistake" && !daily.results[i]).length;
  const next = [
    puzzlesLeft > 0 && { href: "/", text: `${puzzlesLeft} homework ${puzzlesLeft === 1 ? "puzzle" : "puzzles"} left. More come up tomorrow.` },
    other > 0 && { href: "/", text: `${other} other ${other === 1 ? "task" : "tasks"} from your coach.` },
    due > 0 && { href: "/openings?tab=drill", text: `${due} opening ${due === 1 ? "line" : "lines"} due for practice.` },
    { href: "/play", text: "Play a game, then review it: tomorrow's positions come from there." },
  ].filter((x): x is { href: string; text: string } => !!x);
  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <section className="slab on-amber bg-accent p-6 text-accent-ink md:p-10">
        <h1 className="text-[56px] md:text-[104px]">{doneToday(daily) ? "Done for today" : "Nothing left today"}</h1>
        <p className="mt-4 max-w-lg text-lg font-medium">
          {right} of {daily.items.length} on the first try. {streak > 1 ? `${streak} days in a row.` : "Come back tomorrow to start a streak."}
        </p>
        {again > 0 && <p className="mt-1 max-w-lg font-medium">{again === 1 ? "The move you missed from your own game comes back" : "The moves you missed from your own games come back"} until you find it.</p>}
      </section>
      <h2 className="mt-10 text-lg font-bold">Got more time?</h2>
      <ul className="mt-3 border-t border-line">
        {next.map((n) => (
          <li key={n.text} className="border-b border-line">
            <Link href={n.href} className="flex items-center justify-between gap-4 py-4 transition-colors hover:text-accent">
              {n.text} <ArrowRight size={18} className="shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
      {!profile && (
        <p className="mt-8 text-sm text-muted">
          Your streak is kept in this browser.{" "}
          <Link href="/signup" className="font-semibold text-accent hover:underline">
            Create a free account
          </Link>{" "}
          to keep it everywhere.
        </p>
      )}
      <Link href="/" className={`${buttonClass("secondary")} mt-8`}>
        Back home
      </Link>
    </div>
  );
}
