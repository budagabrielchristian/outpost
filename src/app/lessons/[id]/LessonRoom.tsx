"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Crown,
  Flame,
  ListChecks,
  Loader2,
  Lock,
  Play,
  Sparkles,
  Swords,
  Target,
  Timer,
  Trophy,
  Zap,
} from "lucide-react";
import { Avatar } from "@/components/shell/Sidebar";
import { Button, Card, Eyebrow } from "@/components/ui";
import { useLessonBoard } from "@/lib/lesson-board";
import { LiveGameClient } from "../../live/[id]/LiveGameClient";
import { PlayClient } from "../../play/PlayClient";
import { BotWatch } from "../../students/[id]/watch/BotWatch";
import { getBot } from "@/lib/engine/bot-data";
import { SharedBoard } from "./SharedBoard";
import { BLOCK_LABEL, fmtLessonDate, type Lesson, type LessonBlockKind, type LessonPlan, type LessonPosition } from "@/lib/lessons";
import { finishLesson, saveLessonNotes, startLesson } from "../actions";

const KIND_ICON: Record<LessonBlockKind, React.ReactNode> = {
  warmup: <Flame size={15} />,
  review: <Target size={15} />,
  tactics: <Zap size={15} />,
  opening: <BookOpen size={15} />,
  endgame: <Crown size={15} />,
  strategy: <Swords size={15} />,
  play: <Trophy size={15} />,
  wrapup: <ListChecks size={15} />,
};

export function LessonRoom({
  lesson,
  isCoach,
  otherName,
  privateNotes = "",
}: {
  lesson: Lesson;
  isCoach: boolean;
  otherName: string;
  privateNotes?: string;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const [plan, setPlan] = useState<LessonPlan | null>(lesson.plan);
  // Take a newer plan from the server (e.g. the coach built one while the student watched).
  const [planFromServer, setPlanFromServer] = useState(lesson.plan);
  if (lesson.plan !== planFromServer) {
    setPlanFromServer(lesson.plan);
    if (lesson.plan) setPlan(lesson.plan);
  }
  const [building, setBuilding] = useState<{ error?: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const build = useCallback(async () => {
    setBuilding({});
    try {
      const res = await fetch(`/api/lessons/${lesson.id}/plan`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) return setBuilding({ error: data.error ?? "Something went wrong." });
      setPlan(data.plan);
      setBuilding(null);
    } catch {
      setBuilding({ error: "Couldn't reach the server." });
    }
  }, [lesson.id]);

  // Coming from "Start lesson" with the AI box ticked.
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current || !isCoach || plan || params.get("plan") !== "1") return;
    auto.current = true;
    void build();
    router.replace(`/lessons/${lesson.id}`, { scroll: false });
  }, [isCoach, plan, params, build, router, lesson.id]);

  /* shared board */
  const { state: board, ready: boardReady, update: updateBoard, error: boardError } = useLessonBoard(lesson.id);
  const allPositionsFlat = useMemo(() => plan?.blocks.flatMap((b) => b.positions) ?? [], [plan]);
  const active = allPositionsFlat.find((p) => p.id === board.positionId) ?? null;
  const open = useCallback(
    (p: LessonPosition) =>
      updateBoard((s) => ({
        ...s,
        fen: p.fen,
        last: null,
        trail: [],
        positionId: p.id,
        reveal: false,
        orientation: p.fen.split(" ")[1] === "b" ? "black" : "white",
      })),
    [updateBoard],
  );

  /* timer */
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (lesson.status !== "live") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [lesson.status]);
  const elapsedMin = lesson.status === "live" && lesson.started_at ? (now - new Date(lesson.started_at).getTime()) / 60000 : 0;

  const blockBounds = useMemo(
    () =>
      (plan?.blocks ?? []).reduce<{ start: number; end: number }[]>((acc, b) => {
        const start = acc.at(-1)?.end ?? 0;
        return [...acc, { start, end: start + b.minutes }];
      }, []),
    [plan],
  );
  const currentBlock = lesson.status === "live" ? blockBounds.findIndex((b) => elapsedMin < b.end) : -1;

  const [checked, setChecked] = useLocalChecks(lesson.id);

  return (
    <div className="mx-auto max-w-7xl p-5 md:p-8">
      <Link href={isCoach ? `/students/${lesson.student_id}` : "/lessons"} className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft size={15} /> {isCoach ? otherName : "Lessons"}
      </Link>

      <header className="rise mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={otherName} size={52} />
          <div>
            <Eyebrow>{lesson.status === "done" ? "Lesson finished" : lesson.status === "live" ? "Lesson in progress" : "Lesson"}</Eyebrow>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">{isCoach ? `Lesson with ${otherName}` : `Lesson with ${otherName}`}</h1>
            <p className="mt-0.5 text-sm text-muted">
              {fmtLessonDate(lesson.scheduled_at)} · {lesson.duration_min} min{lesson.focus ? ` · ${lesson.focus}` : ""}
            </p>
          </div>
        </div>
        {isCoach && lesson.status === "planned" && (
          <Button variant="primary" disabled={pending} onClick={() => startTransition(async () => { await startLesson(lesson.id); router.refresh(); })}>
            {pending ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Start the clock
          </Button>
        )}
        {lesson.status === "live" && <LiveClock elapsedMin={elapsedMin} total={lesson.duration_min} />}
      </header>

      {board.game ? (
        <motion.section key={board.game} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Swords size={15} className="text-accent" /> Lesson game
            </p>
            {isCoach && (
              <Button size="sm" variant="ghost" onClick={() => updateBoard((s) => ({ ...s, game: null }))}>
                Back to the lesson board
              </Button>
            )}
          </div>
          <LiveGameClient
            id={board.game}
            embedded={isCoach ? { onExit: () => updateBoard((s) => ({ ...s, game: null })), exitLabel: "Back to the lesson" } : {}}
          />
        </motion.section>
      ) : board.botGame ? (
        <motion.section key={board.botGame.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Swords size={15} className="text-accent" /> {isCoach ? `${otherName.split(" ")[0]} vs ${getBot(board.botGame.botId).name}` : "Lesson game"}
            </p>
            {isCoach && (
              <Button size="sm" variant="ghost" onClick={() => updateBoard((s) => ({ ...s, botGame: null }))}>
                Back to the lesson board
              </Button>
            )}
          </div>
          {isCoach ? (
            <BotWatch studentId={lesson.student_id} name={otherName} avatar={null} lesson={{ gameId: board.botGame.id, startFen: board.botGame.fen }} />
          ) : (
            <PlayClient lesson={board.botGame} />
          )}
        </motion.section>
      ) : null}

      <div
        className={`grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start 2xl:grid-cols-[minmax(0,1fr)_420px] ${board.game || board.botGame ? "hidden" : ""}`}
      >
        {/* board */}
        <div className="rise delay-1 mx-auto w-full max-w-[min(560px,calc(100dvh-13rem))] min-w-0 xl:max-w-[calc(100dvh-13rem)]">
          <SharedBoard
            lessonId={lesson.id}
            isCoach={isCoach}
            otherName={otherName}
            board={board}
            ready={boardReady}
            error={boardError}
            update={updateBoard}
            position={active}
            hasPositions={allPositionsFlat.length > 0}
          />
        </div>

        {/* plan */}
        <div className="rise delay-2 space-y-5">
          <AnimatePresence mode="wait">
            {building ? (
              <motion.div key="building" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                <BuildingCard name={otherName} error={building.error} onRetry={build} />
              </motion.div>
            ) : plan ? (
              <motion.div key="plan" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
                {isCoach && (plan.summary || plan.weaknesses.length > 0) && (
                  <Card className="p-5">
                    <div className="flex items-center justify-between">
                      <h2 className="flex items-center gap-2 font-semibold">
                        <Sparkles size={16} className="text-accent" /> What isn&apos;t working
                      </h2>
                      {lesson.status !== "done" && (
                        <button onClick={build} className="text-xs text-muted hover:text-text">
                          Rebuild
                        </button>
                      )}
                    </div>
                    {plan.summary && <p className="mt-2 text-sm leading-relaxed text-muted">{plan.summary}</p>}
                    <div className="stagger mt-3 space-y-2">
                      {plan.weaknesses.map((w) => (
                        <div key={w.title} className="rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5">
                          <p className="text-sm font-medium">{w.title}</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-muted">{w.evidence}</p>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}

                <Card className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-line px-5 py-4">
                    <h2 className="font-semibold">Plan</h2>
                    <span className="flex items-center gap-1.5 text-xs text-muted">
                      <Timer size={13} /> {lesson.duration_min} min
                    </span>
                  </div>
                  <ol className="divide-y divide-line">
                    {plan.blocks.map((b, i) => {
                      const isNow = i === currentBlock;
                      const fill = lesson.status === "live" ? Math.min(1, Math.max(0, (elapsedMin - blockBounds[i].start) / b.minutes)) : 0;
                      const done = checked.includes(i);
                      return (
                        <li key={i} className={`relative px-5 py-4 transition-colors ${isNow ? "bg-accent/[0.06]" : ""}`}>
                          {lesson.status === "live" && (
                            <span className="absolute inset-y-0 left-0 w-[3px] origin-top bg-accent/70 transition-transform duration-1000" style={{ transform: `scaleY(${fill})` }} />
                          )}
                          <div className="flex items-start gap-3">
                            <button
                              onClick={() => setChecked(done ? checked.filter((x) => x !== i) : [...checked, i])}
                              disabled={!isCoach}
                              className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border transition-all ${
                                done ? "border-success/40 bg-success/15 text-success" : isNow ? "border-accent/50 bg-accent/15 text-accent" : "border-line bg-surface-2 text-muted"
                              }`}
                              aria-label={done ? "Mark not done" : "Mark done"}
                            >
                              {done ? <Check size={14} /> : KIND_ICON[b.kind]}
                            </button>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-3">
                                <p className={`font-medium ${done ? "text-muted line-through" : ""}`}>{b.title}</p>
                                <span className="shrink-0 text-xs tabular text-muted">{b.minutes} min</span>
                              </div>
                              <p className="text-xs text-faint">
                                {BLOCK_LABEL[b.kind]}
                                {b.goal ? ` · ${b.goal}` : ""}
                              </p>
                              {b.steps.length > 0 && (
                                <ul className="mt-2 space-y-1 text-[13px] leading-relaxed text-muted">
                                  {b.steps.map((s, j) => (
                                    <li key={j} className="flex gap-2">
                                      <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-faint" />
                                      {s}
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {b.positions.length > 0 && (
                                <div className="mt-2.5 flex flex-wrap gap-1.5">
                                  {b.positions.map((p) => (
                                    <button
                                      key={p.id}
                                      onClick={() => open(p)}
                                      className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                                        active?.id === p.id ? "border-accent/50 bg-accent/15 text-accent" : "border-line bg-surface-2 text-muted hover:text-text"
                                      }`}
                                    >
                                      {p.source.split(" · ").slice(0, 1)} · {p.source.split(" · ").at(-1)}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </Card>
              </motion.div>
            ) : isCoach ? (
              <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <Card className="p-6 text-center">
                  <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-accent/15 text-accent">
                    <Sparkles size={22} />
                  </div>
                  <h2 className="mt-4 font-semibold">No plan yet</h2>
                  <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
                    The AI reads {otherName}&apos;s games, puzzles and online accounts, finds what isn&apos;t working, and plans {lesson.duration_min} minutes around it.
                  </p>
                  <Button variant="primary" className="mt-5" onClick={build}>
                    <Sparkles size={16} /> Build a plan
                  </Button>
                </Card>
              </motion.div>
            ) : (
              <Card className="p-6 text-sm text-muted">Your coach hasn&apos;t shared a plan for this lesson yet.</Card>
            )}
          </AnimatePresence>

          <NotesCard lesson={lesson} isCoach={isCoach} plan={plan} privateNotes={privateNotes} />
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── pieces ───────────────────────── */

function useLocalChecks(id: string): [number[], (v: number[]) => void] {
  const key = `outpost.lesson.${id}.checks`;
  const [v, setV] = useState<number[]>([]);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring ticks from this browser
      setV(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {
      /* ignore */
    }
  }, [key]);
  return [
    v,
    (next) => {
      setV(next);
      localStorage.setItem(key, JSON.stringify(next));
    },
  ];
}

function LiveClock({ elapsedMin, total }: { elapsedMin: number; total: number }) {
  const secs = Math.floor(elapsedMin * 60);
  const over = elapsedMin > total;
  const mm = Math.floor(secs / 60);
  const ss = String(secs % 60).padStart(2, "0");
  return (
    <div className={`card flex items-center gap-3 rounded-2xl px-4 py-2.5 ${over ? "border-danger/40" : ""}`}>
      <span className="relative flex h-2.5 w-2.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
      </span>
      <span className={`text-xl font-semibold tabular ${over ? "text-danger" : ""}`}>
        {mm}:{ss}
      </span>
      <span className="text-sm text-muted">/ {total} min</span>
    </div>
  );
}

const BUILD_STEPS = ["Reading recent games", "Finding the costly mistakes", "Checking Chess.com and Lichess", "Looking at puzzle themes", "Planning the lesson"];

function BuildingCard({ name, error, onRetry }: { name: string; error?: string; onRetry: () => void }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (error) return;
    const t = setInterval(() => setStep((s) => Math.min(BUILD_STEPS.length - 1, s + 1)), 2200);
    return () => clearInterval(t);
  }, [error]);
  return (
    <Card className="relative overflow-hidden p-6">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-accent/20 blur-3xl" />
      <h2 className="flex items-center gap-2 font-semibold">
        <Sparkles size={16} className="text-accent" /> Planning {name}&apos;s lesson
      </h2>
      {error ? (
        <div className="mt-4">
          <p className="text-sm text-danger">{error}</p>
          <Button size="sm" variant="secondary" className="mt-3" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {BUILD_STEPS.map((s, i) => (
            <motion.li
              key={s}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: i <= step ? 1 : 0.35, x: 0 }}
              transition={{ delay: i * 0.08 }}
              className="flex items-center gap-2.5 text-sm"
            >
              <span className="grid h-5 w-5 place-items-center">
                {i < step ? <Check size={14} className="text-success" /> : i === step ? <Loader2 size={14} className="animate-spin text-accent" /> : <span className="h-1.5 w-1.5 rounded-full bg-faint" />}
              </span>
              {s}
            </motion.li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function NotesCard({ lesson, isCoach, plan, privateNotes }: { lesson: Lesson; isCoach: boolean; plan: LessonPlan | null; privateNotes: string }) {
  const router = useRouter();
  const [mine, setMine] = useState(privateNotes);
  const [notes, setNotes] = useState(lesson.notes ?? "");
  const [homework, setHomework] = useState(lesson.homework ?? "");
  const [state, setState] = useState<{ saving?: boolean; saved?: boolean; error?: string }>({});
  const [pending, startTransition] = useTransition();

  // Offer the AI's homework once a plan exists.
  const suggested = plan?.homework.map((h) => `• ${h}`).join("\n") ?? "";

  if (!isCoach) {
    if (!lesson.notes && !lesson.homework && !plan?.homework.length) return null;
    return (
      <Card className="p-5">
        {lesson.homework || plan?.homework.length ? (
          <>
            <h2 className="font-semibold">Homework</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{lesson.homework ?? suggested}</p>
          </>
        ) : null}
        {lesson.notes && (
          <>
            <h2 className="mt-4 font-semibold">Lesson summary</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{lesson.notes}</p>
          </>
        )}
      </Card>
    );
  }

  const area = "w-full resize-none rounded-xl border border-line bg-surface-2 p-3 text-sm leading-relaxed placeholder:text-faint focus:border-accent focus:outline-none";
  return (
    <Card className="p-5">
      <h2 className="font-semibold">Notes &amp; homework</h2>
      <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-muted">
        <Lock size={12} /> Private notes <span className="font-normal text-faint">· only you see these</span>
      </div>
      <textarea value={mine} onChange={(e) => setMine(e.target.value)} rows={3} placeholder="Your own observations about the student…" className={`${area} mt-1.5`} />
      <div className="mt-3 text-xs font-medium text-muted">
        Summary for the student <span className="font-normal text-faint">· {lesson.status === "done" ? "they can see it" : "they see it after the lesson"}</span>
      </div>
      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="What you covered and what to remember…" className={`${area} mt-1.5`} />
      <div className="mt-3 flex items-center justify-between">
        <span className="text-xs font-medium text-muted">Homework</span>
        {suggested && !homework && (
          <button onClick={() => setHomework(suggested)} className="flex items-center gap-1 text-xs text-accent hover:underline">
            <Sparkles size={12} /> Use the AI&apos;s suggestions
          </button>
        )}
      </div>
      <textarea value={homework} onChange={(e) => setHomework(e.target.value)} rows={3} placeholder="Tasks for the week" className={`${area} mt-1.5`} />
      {state.error && <p className="mt-2 text-xs text-danger">{state.error}</p>}
      <div className="mt-3 flex items-center justify-end gap-2">
        <AnimatePresence>
          {state.saved && (
            <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mr-auto flex items-center gap-1 text-xs text-success">
              <Check size={13} /> Saved
            </motion.span>
          )}
        </AnimatePresence>
        <Button
          size="sm"
          variant={lesson.status === "done" ? "primary" : "ghost"}
          disabled={state.saving}
          onClick={async () => {
            setState({ saving: true });
            const r = await saveLessonNotes(lesson.id, notes, homework, mine);
            setState(r.error ? { error: r.error } : { saved: true });
          }}
        >
          Save
        </Button>
        {lesson.status !== "done" && (
          <Button
            size="sm"
            variant="primary"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await saveLessonNotes(lesson.id, notes, homework, mine);
                const r = await finishLesson(lesson.id, notes, homework);
                if (r.error) setState({ error: r.error });
                router.refresh();
              })
            }
          >
            {pending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Finish lesson
          </Button>
        )}
      </div>
    </Card>
  );
}
