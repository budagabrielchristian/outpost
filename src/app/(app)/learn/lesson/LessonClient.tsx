"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { AnimatedNumber } from "@/components/fx/AnimatedNumber";
import { Exercise } from "@/components/learn/Exercises";
import { RoadError } from "@/components/learn/Road";
import { RoadStep } from "@/components/learn/RoadStep";
import { buttonClass } from "@/components/ui";
import { keepStreak, ownMistakes, streakNow, weakTheme, type Daily } from "@/lib/daily";
import { useGames } from "@/lib/data/games";
import { useRatings } from "@/lib/data/progress";
import { useSession } from "@/lib/data/session";
import { useDaily } from "@/lib/data/useDaily";
import { useLearn } from "@/lib/data/useLearn";
import { useStrengths } from "@/lib/data/useStrengths";
import {
  buildLesson,
  buildOwn,
  buildTest,
  chapterDone,
  chapterFor,
  ENDLESS,
  findStop,
  finishStop,
  LEVEL_STEPS,
  levelAfter,
  levelOf,
  levelPuzzle,
  loadLessons,
  nextStop,
  ROAD,
  TEST_PASS,
  type Learn,
  type Step,
  type Stop,
  type Written,
} from "@/lib/learn";
import { CHAPTERS } from "@/lib/learn-index";
import { loadPuzzles, THEMES, type Puzzle } from "@/lib/puzzles";

export function LessonLoading() {
  return (
    <div className="mx-auto max-w-[1300px] p-4 md:p-8" aria-busy>
      <p className="sr-only">Getting the lesson ready</p>
      <div className="skeleton mb-5 h-3" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,min(100%,calc(100dvh-9rem)))_minmax(300px,1fr)]">
        <div className="skeleton aspect-square" />
        <div className="skeleton h-40" />
      </div>
    </div>
  );
}

type Data = { lessons: Record<string, Written[]>; puzzles: Puzzle[] };

export function LessonClient() {
  const id = useSearchParams().get("id") ?? "";
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  // One copy of the saved progress for the whole page, so the next lesson sees what the last one saved.
  const [learn, setLearn, learnLoaded] = useLearn();
  const [daily, setDaily, dailyLoaded] = useDaily();
  const { userId } = useSession();

  useEffect(() => {
    let live = true;
    Promise.all([loadLessons(), loadPuzzles()]).then(
      ([lessons, puzzles]) => live && setData({ lessons, puzzles }),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [tries]);

  if (failed && !data)
    return (
      <RoadError
        onRetry={() => {
          setFailed(false);
          setTries((n) => n + 1);
        }}
      />
    );
  if (!data || !learnLoaded || !dailyLoaded) return <LessonLoading />;

  const props: Shared = { data, learn, setLearn, daily, setDaily, guest: userId === null };
  if (id === "level") return <LevelTest key={id} {...props} />;
  const test = /^test-(\d+)$/.exec(id);
  if (test && CHAPTERS[Number(test[1])]) return <ChapterTest key={id} chapter={Number(test[1])} {...props} />;
  const stop = findStop(id);
  if (!stop) return <Unknown />;
  return stop.own ? <OwnLesson key={id} stop={stop} {...props} /> : <ReadyLesson key={id} stop={stop} {...props} />;
}

function Unknown() {
  return (
    <div className="mx-auto max-w-md p-10">
      <h1 className="text-5xl">No such lesson</h1>
      <Link href="/learn" className={`${buttonClass("primary")} mt-6`}>
        Back to the road
      </Link>
    </div>
  );
}

type Shared = {
  data: Data;
  learn: Learn;
  setLearn: ReturnType<typeof useLearn>[1];
  daily: Daily;
  setDaily: ReturnType<typeof useDaily>[1];
  guest: boolean;
};
type Props = Shared & { stop: Stop };

function ReadyLesson(props: Props) {
  // Built once: the saved progress changes at the end, the lesson on screen doesn't.
  const [steps] = useState(() => buildLesson(props.stop, { ...props.data, learn: props.learn }));
  return <Lesson {...props} steps={steps} />;
}

/** Waits for the player's games, then makes the lesson out of them. */
function OwnLesson(props: Props) {
  const { games, loaded } = useGames();
  const { data: strengths, ready } = useStrengths();
  const [ratings, , ratingsLoaded] = useRatings();
  if (!loaded || !ready || !ratingsLoaded) return <LessonLoading />;
  const theme = THEMES.find((t) => t.id === weakTheme(strengths.weaknesses));
  const mistakes = props.stop.chapter < 2 ? [] : ownMistakes(games, props.daily.found, 3);
  return <OwnReady {...props} own={{ mistakes, theme, rating: ratings.puzzles.r }} />;
}

function OwnReady({ own, ...props }: Props & { own: Parameters<typeof buildOwn>[2] }) {
  const [steps] = useState(() => buildOwn(props.stop, { ...props.data, learn: props.learn }, own));
  return <Lesson {...props} steps={steps} />;
}

/* ───────────────────────── running a lesson ───────────────────────── */

type Item = { step: Step; round: number };

function Lesson({ stop, steps, learn, setLearn, daily, setDaily, guest }: Props & { steps: Step[] }) {
  const [before] = useState(() => levelOf(learn));
  const [queue, setQueue] = useState<Item[]>(() => steps.map((step) => ({ step, round: 0 })));
  const [at, setAt] = useState(0);
  const [first, setFirst] = useState<Record<string, boolean>>({});
  const saved = useRef(false);
  const total = steps.filter((s) => s.t !== "say").length;
  const right = Object.values(first).filter(Boolean).length;
  const share = total ? Math.round((right / total) * 100) : 100;

  const item = queue[at];
  const key = (s: Step) => (s.t === "mistake" ? s.item.key : (s.id ?? ""));

  function done(clean: boolean) {
    if (item.round === 0) setFirst((f) => ({ ...f, [at]: clean }));
    // A miss comes back at the end, up to two more times.
    if (!clean && item.round < 2) setQueue((q) => [...q, { step: item.step, round: item.round + 1 }]);
    if (clean && item.step.t === "mistake") {
      const found = item.step.item.key;
      setDaily((d) => (d.found.includes(found) ? d : { ...d, found: [found, ...d.found].slice(0, 300) }));
    }
  }

  function next() {
    if (at + 1 >= queue.length && !saved.current) {
      saved.current = true;
      const results = steps.map((s, i) => ({ s, ok: first[i] })).filter((r) => r.s.t !== "say" && r.s.t !== "mistake");
      setLearn((l) =>
        finishStop(l, stop.id, {
          share,
          missed: results.filter((r) => !r.ok).map((r) => key(r.s)),
          fixed: results.filter((r) => r.ok).map((r) => key(r.s)),
          puzzles: steps.flatMap((s) => (s.t === "puzzle" ? [s.puzzle.id] : [])),
        }),
      );
      setDaily((d) => keepStreak(d));
    }
    setAt(at + 1);
    window.scrollTo({ top: 0 });
  }

  if (!steps.length) return <Unknown />;
  if (!item) return <LessonDone stop={stop} right={right} total={total} from={before} streak={streakNow(daily)} learn={learn} guest={guest} />;
  return <Exercise key={at} step={item.step} progress={at / queue.length} test={false} onDone={done} onNext={next} />;
}

function LessonDone({ stop, right, total, from, streak, learn, guest }: { stop: Stop; right: number; total: number; from: number; streak: number; learn: Learn; guest: boolean }) {
  const next = nextStop(learn);
  const level = levelOf(learn);
  const chapterOver = stop !== ENDLESS && chapterDone(learn, stop.chapter) === ROAD[stop.chapter].length;
  return (
    <div className="mx-auto max-w-5xl p-5 md:p-10">
      <section className="slab on-amber bg-accent p-6 text-accent-ink md:p-10">
        <h1 className="text-[56px] md:text-[88px]">{chapterOver ? `${CHAPTERS[stop.chapter].title}: done` : "Lesson done"}</h1>
        <p className="mt-4 text-lg font-medium">
          {right === total ? "Everything right on the first try." : `${right} of ${total} right on the first try. The ones you missed come back in your own lessons.`}
        </p>
        <div className="mt-8">
          <RoadStep from={stop} learn={learn} />
        </div>
        <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4">
          <div className="flex flex-col-reverse">
            <dt className="font-semibold">{level > from ? `level, up from ${from}` : "level"}</dt>
            <dd className="display text-7xl tabular">
              <AnimatedNumber value={level} />
            </dd>
          </div>
          <div className="flex flex-col-reverse">
            <dt className="font-semibold">{streak === 1 ? "day in a row" : "days in a row"}</dt>
            <dd className="display text-7xl tabular">{streak}</dd>
          </div>
        </dl>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={`/learn/lesson?id=${next.id}`} replace className="btn btn-ink inline-flex h-13 items-center gap-2 px-6 font-semibold">
            Next: {next.title} <ArrowRight size={17} />
          </Link>
          <Link href="/learn" className="btn btn-ink-line inline-flex h-13 items-center px-6 font-semibold">
            Back to the road
          </Link>
        </div>
      </section>
      {guest && <SaveIt />}
      {stop.chapter >= 2 && (
        <p className="mt-6 text-muted">
          Want lessons from your own games?{" "}
          <Link href="/play" className="font-semibold text-accent hover:underline">
            Play a game
          </Link>
          , then review it. Your mistakes turn up on the road.
        </p>
      )}
    </div>
  );
}

function SaveIt() {
  return (
    <p className="mt-8 text-muted">
      This is saved in this browser only.{" "}
      <Link href="/signup" className="font-semibold text-accent hover:underline">
        Create a free account
      </Link>{" "}
      to keep your road and your streak.
    </p>
  );
}

/* ───────────────────────── tests ───────────────────────── */

function ChapterTest({ chapter, data, learn, setLearn, guest }: Shared & { chapter: number }) {
  const [steps] = useState(() => buildTest(chapter, { ...data, learn }));
  const [results, setResults] = useState<boolean[]>([]);
  const [at, setAt] = useState(0);
  const right = results.filter(Boolean).length;
  const need = Math.min(TEST_PASS, steps.length);
  if (at < steps.length)
    return (
      <Exercise
        key={at}
        step={steps[at]}
        progress={at / steps.length}
        test
        onDone={(ok) => setResults((r) => [...r, ok])}
        onNext={() => {
          if (at + 1 === steps.length && right >= need) setLearn((l) => ({ ...l, placed: true, start: Math.max(l.start, chapter) }));
          setAt(at + 1);
          window.scrollTo({ top: 0 });
        }}
      />
    );
  const passed = right >= need;
  return (
    <TestResult title={passed ? "You're in" : "Not yet"} text={passed ? `${right} of ${steps.length}. Your road now starts at ${CHAPTERS[chapter].title}.` : `${right} of ${steps.length}. You need ${need} to jump ahead. The chapters before it will get you there.`} learn={learn} guest={guest} />
  );
}

function LevelTest({ data, learn, setLearn, guest }: Shared) {
  const [results, setResults] = useState<boolean[]>([]);
  const [steps, setSteps] = useState<Step[]>(() => levelPuzzle(data.puzzles, [], learn.seen));
  const [at, setAt] = useState(0);
  const step = steps[at];
  if (at < LEVEL_STEPS.length && step)
    return (
      <Exercise
        key={at}
        step={step}
        progress={at / LEVEL_STEPS.length}
        test
        onDone={(ok) => setResults((r) => [...r, ok])}
        onNext={() => {
          if (at + 1 === LEVEL_STEPS.length) setLearn((l) => ({ ...l, placed: true, start: chapterFor(levelAfter(results)) }));
          else setSteps((s) => [...s, ...levelPuzzle(data.puzzles, results, [...learn.seen, ...s.flatMap((x) => (x.t === "puzzle" ? [x.puzzle.id] : []))])]);
          setAt(at + 1);
          window.scrollTo({ top: 0 });
        }}
      />
    );
  const start = chapterFor(levelAfter(results));
  return <TestResult title={CHAPTERS[start].title} text={`That is where your road starts, at level ${CHAPTERS[start].elo}. If it feels wrong, any earlier chapter is open and a short test opens a later one.`} learn={learn} guest={guest} />;
}

function TestResult({ title, text, learn, guest }: { title: string; text: string; learn: Learn; guest: boolean }) {
  const next = nextStop(learn);
  return (
    <div className="mx-auto max-w-5xl p-5 md:p-10">
      <section className="slab on-amber bg-accent p-6 text-accent-ink md:p-10">
        <h1 className="text-[56px] md:text-[88px]">{title}</h1>
        <p className="mt-4 max-w-xl text-lg font-medium">{text}</p>
        <div className="mt-8">
          <RoadStep learn={learn} />
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={`/learn/lesson?id=${next.id}`} replace className="btn btn-ink inline-flex h-13 items-center gap-2 px-6 font-semibold">
            Start: {next.title} <ArrowRight size={17} />
          </Link>
          <Link href="/learn" className="btn btn-ink-line inline-flex h-13 items-center px-6 font-semibold">
            See the road
          </Link>
        </div>
      </section>
      {guest && <SaveIt />}
    </div>
  );
}
