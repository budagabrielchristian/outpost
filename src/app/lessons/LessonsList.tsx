"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, ChevronRight, GraduationCap, Microscope, Radio } from "lucide-react";
import { Card, PageHeader } from "@/components/ui";
import { Avatar } from "@/components/shell/Sidebar";
import { StaticBoard } from "@/components/board/StaticBoard";
import { useSynced } from "@/lib/data/synced";
import { BLOCK_LABEL, fmtLessonDate, homeworkTasks, type LessonBlockKind, type LessonChecks, type LessonPosition, type LessonStatus } from "@/lib/lessons";

export type LessonRow = {
  id: string;
  otherName: string;
  otherAvatar: string | null;
  scheduledAt: string;
  duration: number;
  focus: string | null;
  status: LessonStatus;
  summary: string | null;
  homework: string | null;
  planHomework: string[];
  covered: { title: string; kind: LessonBlockKind; minutes: number; positions: number }[];
  positions: LessonPosition[];
  /** Coach view: homework the student ticked. Null for the student (they use their own saved ticks). */
  studentChecks: number[] | null;
};

const tasksOf = (r: LessonRow) => {
  const written = homeworkTasks(r.homework);
  return written.length ? written : r.planHomework;
};

export function LessonsList({ rows, isCoach }: { rows: LessonRow[]; isCoach: boolean }) {
  const [checks, setChecks] = useSynced<LessonChecks>("lessonChecks", {});
  const upcoming = rows.filter((r) => r.status !== "done").sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const past = rows.filter((r) => r.status === "done");
  const [openId, setOpenId] = useState<string | null>(past[0]?.id ?? null);

  const openHomework = isCoach
    ? 0
    : past.reduce((n, r) => n + tasksOf(r).filter((_, i) => !(checks[r.id] ?? []).includes(i)).length, 0);

  const toggle = (lessonId: string, i: number) => {
    const cur = checks[lessonId] ?? [];
    setChecks({ ...checks, [lessonId]: cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort((a, b) => a - b) });
  };

  return (
    <div className="mx-auto max-w-5xl p-5 md:p-10">
      <PageHeader
        eyebrow="Lessons"
        title={isCoach ? "Your lessons" : "Your lessons"}
        subtitle={
          isCoach
            ? "Every lesson with your students: what you covered, and which homework they've ticked off."
            : openHomework
              ? `What you covered with your coach, and what to work on. ${openHomework} homework ${openHomework === 1 ? "task" : "tasks"} left.`
              : "What you covered with your coach, and what to work on next."
        }
      />

      {rows.length === 0 && (
        <Card className="rise p-10 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-accent/15 text-accent">
            <GraduationCap size={22} />
          </div>
          <h2 className="mt-4 font-semibold">No lessons yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
            {isCoach ? "Open a student and press Start lesson to plan one." : "When your coach books a lesson, it shows up here, with the summary and homework afterwards."}
          </p>
          {isCoach && (
            <Link href="/students" className="mt-4 inline-block text-sm text-accent hover:underline">
              Go to your students →
            </Link>
          )}
        </Card>
      )}

      {upcoming.length > 0 && (
        <section className="rise delay-1 mb-9">
          <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-muted">Coming up</h2>
          <div className="stagger grid gap-3 sm:grid-cols-2">
            {upcoming.map((r) => (
              <Link key={r.id} href={`/lessons/${r.id}`} className="group">
                <Card interactive className="flex items-center gap-3.5 p-4">
                  <Avatar name={r.otherName} size={42} src={r.otherAvatar} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-medium">
                      {r.status === "live" && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-accent/15 px-1.5 py-0.5 text-[11px] text-accent">
                          <Radio size={11} /> Live now
                        </span>
                      )}
                      <span className="truncate">{fmtLessonDate(r.scheduledAt)}</span>
                    </p>
                    <p className="truncate text-xs text-muted">
                      {isCoach ? r.otherName : `With ${r.otherName}`} · {r.duration} min{r.focus ? ` · ${r.focus}` : ""}
                    </p>
                  </div>
                  <ChevronRight size={16} className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      {past.length > 0 && (
        <section className="rise delay-2">
          <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-muted">Past lessons</h2>
          <div className="space-y-3">
            {past.map((r) => {
              const tasks = tasksOf(r);
              const ticked = r.studentChecks ?? checks[r.id] ?? [];
              const left = tasks.filter((_, i) => !ticked.includes(i)).length;
              const open = openId === r.id;
              return (
                <Card key={r.id} className="overflow-hidden">
                  <button onClick={() => setOpenId(open ? null : r.id)} className="flex w-full items-center gap-3.5 p-4 text-left hover:bg-surface-2/40" aria-expanded={open}>
                    <Avatar name={r.otherName} size={38} src={r.otherAvatar} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{r.focus || (r.covered[0]?.title ?? "Lesson")}</p>
                      <p className="truncate text-xs text-muted">
                        {fmtLessonDate(r.scheduledAt)} · {isCoach ? r.otherName : `with ${r.otherName}`} · {r.duration} min
                      </p>
                    </div>
                    {tasks.length > 0 && (
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium tabular ${left ? "bg-accent/15 text-accent" : "bg-success/15 text-success"}`}
                      >
                        {left ? `${tasks.length - left}/${tasks.length} homework` : "Homework done"}
                      </span>
                    )}
                    <ChevronDown size={16} className={`shrink-0 text-faint transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
                  </button>

                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: [0.22, 0.8, 0.32, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="grid gap-6 border-t border-line p-5 md:grid-cols-2">
                          <div className="space-y-5">
                            {r.summary && (
                              <div>
                                <h3 className="text-xs font-medium uppercase tracking-wider text-muted">Summary</h3>
                                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed">{r.summary}</p>
                              </div>
                            )}
                            {r.covered.length > 0 && (
                              <div>
                                <h3 className="text-xs font-medium uppercase tracking-wider text-muted">What we covered</h3>
                                <ul className="mt-2 space-y-1.5">
                                  {r.covered.map((b, i) => (
                                    <li key={i} className="flex items-baseline gap-2 text-sm">
                                      <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" />
                                      <span className="min-w-0 flex-1">
                                        {b.title} <span className="text-xs text-faint">· {BLOCK_LABEL[b.kind]}</span>
                                      </span>
                                      <span className="text-xs tabular text-faint">{b.minutes}m</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {!r.summary && r.covered.length === 0 && <p className="text-sm text-muted">No notes were written for this lesson.</p>}
                          </div>

                          <div className="space-y-5">
                            {tasks.length > 0 && (
                              <div>
                                <h3 className="text-xs font-medium uppercase tracking-wider text-muted">
                                  Homework{isCoach ? ` · ${r.otherName.split(" ")[0]} ticked ${tasks.length - left} of ${tasks.length}` : ""}
                                </h3>
                                <ul className="mt-2 space-y-1.5">
                                  {tasks.map((t, i) => {
                                    const done = ticked.includes(i);
                                    return (
                                      <li key={i}>
                                        <button
                                          onClick={() => !isCoach && toggle(r.id, i)}
                                          disabled={isCoach}
                                          className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-left text-sm transition-colors ${
                                            done ? "border-success/25 bg-success/[0.06]" : "border-line bg-surface-2/40"
                                          } ${isCoach ? "cursor-default" : "hover:border-accent/40"}`}
                                        >
                                          <span
                                            className={`mt-px grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md border transition-all ${
                                              done ? "scale-100 border-success/50 bg-success/20 text-success" : "border-line-strong text-transparent"
                                            }`}
                                          >
                                            <Check size={12} strokeWidth={3} />
                                          </span>
                                          <span className={done ? "text-muted line-through" : ""}>{t}</span>
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>
                              </div>
                            )}
                            {r.positions.length > 0 && (
                              <div>
                                <h3 className="text-xs font-medium uppercase tracking-wider text-muted">Positions</h3>
                                <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                                  {r.positions.map((p) => (
                                    <Link
                                      key={p.id}
                                      href={`/analysis?fen=${encodeURIComponent(p.fen)}`}
                                      className="group relative overflow-hidden rounded-lg ring-1 ring-line transition hover:ring-accent/50"
                                      title={`${p.source} · played ${p.played}${p.best ? `, best ${p.best}` : ""}`}
                                    >
                                      <StaticBoard fen={p.fen} orientation={p.fen.split(" ")[1] === "b" ? "black" : "white"} />
                                      <span className="absolute inset-0 grid place-items-center bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100">
                                        <Microscope size={16} />
                                      </span>
                                    </Link>
                                  ))}
                                </div>
                              </div>
                            )}
                            <Link href={`/lessons/${r.id}`} className="inline-block text-sm text-accent hover:underline">
                              Open the lesson →
                            </Link>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </Card>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
