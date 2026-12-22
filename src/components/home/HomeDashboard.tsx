"use client";

import Link from "next/link";
import { LESSONS_CHANGED } from "@/components/shell/LessonWatcher";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { ArrowRight, BookOpen, Bot, Check, ClipboardList, GraduationCap, NotebookPen, Puzzle, Trophy } from "lucide-react";
import { fmtLessonDate, type Lesson } from "@/lib/lessons";
import { Card, IconTile } from "@/components/ui";
import { AnimatedNumber } from "@/components/fx/AnimatedNumber";
import { useSession } from "@/lib/data/session";
import { useRatings, weeklyXpLocal } from "@/lib/data/progress";
import { addLine, isDue, newId, useRepertoires, useSrs } from "@/lib/data/repertoire";

type Assignment = {
  id: string;
  kind: "puzzles" | "opening" | "bot" | "note";
  title: string;
  payload: { ids?: string[]; moves?: string[]; color?: "w" | "b"; bot?: string; text?: string };
  due_date: string | null;
};

const ICON = { puzzles: Puzzle, opening: BookOpen, bot: Bot, note: NotebookPen };

function subscribeXp(cb: () => void) {
  window.addEventListener("outpost:xp", cb);
  return () => window.removeEventListener("outpost:xp", cb);
}

/** Progress strip and coach assignments for the signed-in student (or guest). */
export function HomeDashboard() {
  const { supabase, userId } = useSession();
  const [ratings, , loaded] = useRatings();
  const [reps, setReps] = useRepertoires();
  const [srs] = useSrs();
  const xp = useSyncExternalStore(
    subscribeXp,
    () => (userId === undefined ? 0 : weeklyXpLocal(userId ?? "guest")),
    () => 0,
  );
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [lesson, setLesson] = useState<Pick<Lesson, "id" | "scheduled_at" | "duration_min" | "status" | "focus" | "homework" | "plan"> | null>(null);
  const router = useRouter();
  // Reload lessons and assignments when the coach changes them.
  const [changes, setChanges] = useState(0);
  useEffect(() => {
    const on = () => setChanges((n) => n + 1);
    window.addEventListener(LESSONS_CHANGED, on);
    return () => window.removeEventListener(LESSONS_CHANGED, on);
  }, []);

  // The next lesson that isn't finished; otherwise the latest finished one (for its homework).
  useEffect(() => {
    if (!supabase || !userId) return;
    void supabase
      .from("lessons")
      .select("id, scheduled_at, duration_min, status, focus, homework, plan")
      .eq("student_id", userId)
      .order("scheduled_at", { ascending: false })
      .limit(6)
      .then(({ data }) => {
        const list = (data ?? []) as NonNullable<typeof lesson>[];
        const open = list.filter((l) => l.status !== "done").at(-1);
        setLesson(open ?? list.find((l) => l.status === "done" && (l.homework || l.plan?.homework.length)) ?? null);
      });
  }, [supabase, userId, changes]);

  useEffect(() => {
    if (!supabase || !userId) return;
    void supabase
      .from("assignments")
      .select("id, kind, title, payload, due_date")
      .eq("student_id", userId)
      .is("completed_at", null)
      .order("created_at", { ascending: false })
      .then(({ data }) => setAssignments((data ?? []) as Assignment[]));
  }, [supabase, userId, changes]);

  const due = reps.flatMap((r) => r.lines).filter((l) => isDue(srs[l.id])).length;

  async function complete(id: string) {
    setAssignments((a) => a.filter((x) => x.id !== id));
    await supabase?.from("assignments").update({ completed_at: new Date().toISOString() }).eq("id", id);
  }

  function open(a: Assignment) {
    if (a.kind === "puzzles" && a.payload.ids) router.push(`/puzzles?set=${a.payload.ids.join(",")}&assignment=${a.id}`);
    else if (a.kind === "bot" && a.payload.bot) router.push(`/play?bot=${a.payload.bot}&assignment=${a.id}`);
    else if (a.kind === "opening" && a.payload.moves) {
      const color = a.payload.color ?? "w";
      const name = color === "w" ? "From my coach (White)" : "From my coach (Black)";
      const existing = reps.find((r) => r.name === name && r.color === color);
      const rep = existing ?? { id: newId(), name, color, lines: [] };
      const updated = addLine(rep, a.payload.moves, a.title.replace(/^Learn: /, ""), true);
      setReps(existing ? reps.map((r) => (r.id === rep.id ? updated : r)) : [...reps, updated]);
      void complete(a.id);
      router.push("/openings?tab=drill");
    }
  }

  if (!loaded) return null;

  return (
    <div className="mt-4 space-y-4">
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat href="/play" label="Bot rating" value={ratings.bots.r} provisional={ratings.bots.rd > 110} />
        <Stat href="/puzzles" label="Puzzle rating" value={ratings.puzzles.r} provisional={ratings.puzzles.rd > 110} />
        <Stat href="/leagues" label="XP this week" value={xp} icon={<Trophy size={13} className="text-accent" />} />
        <Stat href="/openings?tab=drill" label="Lines due" value={due} highlight={due > 0} />
      </div>

      {lesson && <LessonCard lesson={lesson} />}

      {assignments.length > 0 && (
        <Card className="rise overflow-hidden">
          <div className="flex items-center gap-2.5 border-b border-line px-5 py-4">
            <ClipboardList size={17} className="text-accent" />
            <h2 className="font-semibold">From your coach</h2>
            <span className="rounded-full bg-accent-soft px-2 py-px text-xs font-medium text-accent">{assignments.length}</span>
          </div>
          <div className="divide-y divide-line">
            {assignments.map((a, i) => {
              const Icon = ICON[a.kind];
              return (
                <motion.div
                  key={a.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="flex items-center gap-3 px-5 py-3.5"
                >
                  <IconTile className="h-9 w-9 rounded-[10px]">
                    <Icon size={16} />
                  </IconTile>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{a.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {a.kind === "note" ? a.payload.text : a.due_date ? `Due ${new Date(a.due_date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "No due date"}
                    </span>
                  </span>
                  {a.kind === "note" ? (
                    <button onClick={() => complete(a.id)} className="btn flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs text-muted hover:border-success hover:text-success">
                      <Check size={13} /> Done
                    </button>
                  ) : (
                    <button onClick={() => open(a)} className="btn btn-primary flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium">
                      Start <ArrowRight size={13} />
                    </button>
                  )}
                </motion.div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}

function LessonCard({ lesson }: { lesson: Pick<Lesson, "id" | "scheduled_at" | "duration_min" | "status" | "focus" | "homework" | "plan"> }) {
  const done = lesson.status === "done";
  const homework = lesson.homework ?? lesson.plan?.homework.map((h) => `• ${h}`).join("\n");
  return (
    <Link href={`/lessons/${lesson.id}`} className="block rounded-2xl">
      <Card interactive className="rise relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-accent/15 blur-3xl" />
        <div className="relative flex items-start gap-4">
          <IconTile active className="h-11 w-11 shrink-0 rounded-xl">
            <GraduationCap size={19} />
          </IconTile>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wider text-accent">
              {done ? "Last lesson" : lesson.status === "live" ? "Lesson in progress" : "Next lesson"}
            </p>
            <p className="mt-1 font-semibold">
              {fmtLessonDate(lesson.scheduled_at)} · {lesson.duration_min} min
            </p>
            {lesson.focus && <p className="text-sm text-muted">{lesson.focus}</p>}
            {done && homework && <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-muted">{homework}</p>}
            {!done && lesson.plan && (
              <p className="mt-2 text-sm text-muted">
                Plan: {lesson.plan.blocks.map((b) => b.title).join(" → ")}
              </p>
            )}
          </div>
          <ArrowRight size={16} className="mt-1 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
        </div>
      </Card>
    </Link>
  );
}

function Stat({
  href,
  label,
  value,
  icon,
  highlight,
  provisional,
}: {
  href: string;
  label: string;
  value: number;
  icon?: React.ReactNode;
  highlight?: boolean;
  provisional?: boolean;
}) {
  return (
    <Link href={href} className="group block rounded-2xl">
      <Card interactive className="h-full px-5 py-4">
        <p className="flex items-center gap-1.5 text-xs text-muted">
          {icon}
          {label}
        </p>
        <p className={`mt-1.5 text-[26px] font-semibold leading-none tracking-[-0.03em] ${highlight ? "text-accent" : ""}`}>
          <AnimatedNumber value={value} />
          {provisional && (
            <span className="ml-0.5 align-top text-sm font-medium text-faint" title="Provisional: play more to settle it">
              ?
            </span>
          )}
        </p>
      </Card>
    </Link>
  );
}
