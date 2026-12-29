import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, BookOpen, Bot, CheckCircle2, ChevronRight, Circle, Download, GraduationCap, NotebookPen, Puzzle, Sparkles, Trash2 } from "lucide-react";
import { createClient, getViewer, type Profile } from "@/lib/supabase/server";
import { Card } from "@/components/ui";
import { Avatar } from "@/components/shell/Sidebar";
import { WatchLiveButton } from "@/components/play/WatchLive";
import { AssignForm } from "../AssignForm";
import { deleteAssignment } from "../actions";
import { StartLesson } from "../StartLesson";
import { streakNow, type Daily } from "@/lib/daily";
import { Questions, type StudentQuestion } from "./Questions";
import { StudentStrengths } from "./StudentStrengths";
import type { GameInput } from "@/lib/strengths";
import type { LinkedAccounts } from "@/lib/online";
import { deleteLesson } from "../../lessons/actions";
import { fmtLessonDate, type Lesson } from "@/lib/lessons";

export const metadata: Metadata = { title: "Student" };

type Rating = { r: number; rd: number; games: number };
type PuzzleStats = { solved: number; failed: number; bestStreak: number; themes: Record<string, { s: number; f: number }> };
type Assignment = {
  id: string;
  kind: "puzzles" | "opening" | "bot" | "note";
  title: string;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
  payload: Record<string, unknown>;
};

const KIND_ICON = {
  puzzles: <Puzzle size={15} />,
  opening: <BookOpen size={15} />,
  bot: <Bot size={15} />,
  note: <NotebookPen size={15} />,
};

const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

async function StudentDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const startOpen = (await searchParams).lesson === "1";
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=/students/${id}`);
  if (viewer.profile.role !== "coach") redirect("/");

  const supabase = await createClient();
  const { data: student } = await supabase.from("profiles").select("*").eq("id", id).eq("coach_id", viewer.profile.id).maybeSingle();
  if (!student) notFound();
  const s = student as Profile;

  const [{ data: dataRows }, { data: games }, { data: assignments }, { data: xpRows }, { data: lessonRows }, { data: played }, { data: questionRows }] = await Promise.all([
    supabase.from("user_data").select("key, value, updated_at").eq("user_id", id).in("key", ["ratings", "puzzleStats", "repertoires", "linkedAccounts", "daily"]),
    supabase.from("games").select("id, opponent, color, result, accuracy, rating_after, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(15),
    supabase.from("assignments").select("*").eq("student_id", id).order("created_at", { ascending: false }).limit(40),
    supabase.from("league_scores").select("week, xp").eq("user_id", id).order("week", { ascending: false }).limit(8),
    supabase.from("lessons").select("id, scheduled_at, duration_min, status, focus, plan").eq("student_id", id).order("scheduled_at", { ascending: false }).limit(12),
    supabase.from("games").select("id, pgn, color, result, review").eq("user_id", id).order("created_at", { ascending: false }).limit(60),
    // Empty until 0013 has been run.
    supabase.from("move_questions").select("id, game_id, ply, move, fen, question, answer, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(30),
  ]);
  const questions = (questionRows ?? []) as StudentQuestion[];
  const lessons = (lessonRows ?? []) as Pick<Lesson, "id" | "scheduled_at" | "duration_min" | "status" | "focus" | "plan">[];

  const byKey = Object.fromEntries((dataRows ?? []).map((r) => [r.key, r]));
  const ratings = byKey.ratings?.value as { bots?: Rating; puzzles?: Rating } | undefined;
  const puzzleStats = byKey.puzzleStats?.value as PuzzleStats | undefined;
  const repertoires = (byKey.repertoires?.value as { name: string; lines: unknown[] }[] | undefined) ?? [];
  const daily = byKey.daily?.value as Daily | undefined;
  const streak = daily ? streakNow(daily) : 0;
  const lastActive = (dataRows ?? []).map((r) => r.updated_at as string).sort().at(-1);

  const list = (assignments ?? []) as Assignment[];
  const open = list.filter((a) => !a.completed_at);
  const done = list.filter((a) => a.completed_at);

  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <Link href="/students" className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft size={15} /> Students
      </Link>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={s.display_name} src={s.avatar_url} size={52} />
          <div>
            <h1 className="text-4xl">{s.display_name}</h1>
            <p className="text-sm text-muted">
              Joined {fmtDate(s.created_at)}
              {lastActive ? `, active ${fmtDate(lastActive)}` : ""}
            </p>
            {daily?.last && (
              <p className="text-sm text-muted">
                {streak > 1 ? `Daily session: ${streak} days in a row` : `Last daily session: ${fmtDate(daily.last)}`}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <WatchLiveButton studentId={s.id} />
          <StartLesson studentId={s.id} studentName={s.display_name} openOnLoad={startOpen} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Bot rating" value={ratings?.bots ? Math.round(ratings.bots.r) : "—"} sub={ratings?.bots ? `${ratings.bots.games} games` : "No games yet"} />
        <StatCard
          label="Puzzle rating"
          value={ratings?.puzzles ? Math.round(ratings.puzzles.r) : "—"}
          sub={puzzleStats ? `${puzzleStats.solved} solved · ${puzzleStats.failed} failed` : "No puzzles yet"}
        />
        <StatCard label="XP this week" value={xpRows?.[0]?.xp ?? 0} sub={xpRows?.length ? `${xpRows.reduce((a, r) => a + r.xp, 0)} over ${xpRows.length} weeks` : "—"} />
        <StatCard label="Repertoire" value={repertoires.reduce((a, r) => a + r.lines.length, 0)} sub={`${repertoires.length} repertoires`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
        <div className="space-y-6">
          {lessons.length > 0 && (
            <Card>
              <h2 className="flex items-center gap-2 border-b border-line px-5 py-4 font-semibold">
                <GraduationCap size={17} className="text-accent" /> Lessons
              </h2>
              <div className="divide-y divide-line">
                {lessons.map((l) => (
                  <div key={l.id} className="group flex items-center gap-3 px-5 py-3 hover:bg-surface-2">
                    <Link href={`/lessons/${l.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          l.status === "done" ? "bg-surface-3 text-muted" : l.status === "live" ? "bg-accent/15 text-accent" : "bg-success/15 text-success"
                        }`}
                      >
                        {l.status === "done" ? "Done" : l.status === "live" ? "Live" : "Planned"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{fmtLessonDate(l.scheduled_at)}</span>
                        <span className="block truncate text-xs text-faint">
                          {l.duration_min} min{l.focus ? ` · ${l.focus}` : ""}
                          {l.plan ? " · plan ready" : ""}
                        </span>
                      </span>
                      {l.plan && <Sparkles size={14} className="shrink-0 text-accent" />}
                      <ChevronRight size={15} className="shrink-0 text-faint" />
                    </Link>
                    <form action={deleteLesson}>
                      <input type="hidden" name="id" value={l.id} />
                      <button className="grid h-8 w-8 place-items-center rounded-md text-faint opacity-0 transition-opacity hover:text-danger group-hover:opacity-100" aria-label="Delete lesson">
                        <Trash2 size={14} />
                      </button>
                    </form>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {questions.length > 0 && <Questions list={questions} />}

          <Card>
            <h2 className="border-b border-line px-5 py-4 font-semibold">Assignments</h2>
            {list.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-faint">Nothing assigned yet.</p>
            ) : (
              <div className="divide-y divide-line">
                {[...open, ...done].map((a) => (
                  <div key={a.id} className="group flex items-center gap-3 px-5 py-3">
                    {a.completed_at ? <CheckCircle2 size={17} className="shrink-0 text-success" /> : <Circle size={17} className="shrink-0 text-faint" />}
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-surface-2 text-muted">{KIND_ICON[a.kind]}</span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-sm ${a.completed_at ? "text-muted line-through" : "font-medium"}`}>{a.title}</span>
                      <span className="text-xs text-faint">
                        {a.completed_at
                          ? `Done ${fmtDate(a.completed_at)}${typeof a.payload.score === "number" ? ` · ${a.payload.score}/${(a.payload.ids as string[] | undefined)?.length ?? "?"} solved` : ""}`
                          : a.due_date
                            ? `Due ${fmtDate(a.due_date)}`
                            : `Assigned ${fmtDate(a.created_at)}`}
                      </span>
                    </span>
                    <form action={deleteAssignment}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className="grid h-8 w-8 place-items-center rounded-md text-faint opacity-0 transition-opacity hover:text-danger group-hover:opacity-100" aria-label="Delete assignment">
                        <Trash2 size={14} />
                      </button>
                    </form>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h2 className="font-semibold">Recent games</h2>
              {!!games?.length && (
                <a
                  href={`/api/games/export?user=${s.id}`}
                  download
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-text"
                  title="Download every game as one PGN file"
                >
                  <Download size={13} /> Download all (PGN)
                </a>
              )}
            </div>
            {!games?.length ? (
              <p className="px-5 py-8 text-center text-sm text-faint">No games synced yet.</p>
            ) : (
              <div className="divide-y divide-line">
                {games.map((g) => (
                  <Link key={g.id} href={`/review?game=${g.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2">
                    <span
                      className={`grid h-7 w-7 place-items-center rounded-md text-xs font-bold ${
                        g.result === "win" ? "bg-success/15 text-success" : g.result === "loss" ? "bg-danger/15 text-danger" : "bg-surface-3 text-muted"
                      }`}
                    >
                      {g.result === "win" ? "W" : g.result === "loss" ? "L" : "D"}
                    </span>
                    <span className="min-w-0 flex-1 text-sm">
                      vs {g.opponent} <span className="text-faint">· as {g.color === "w" ? "White" : "Black"}</span>
                    </span>
                    {g.accuracy != null && <span className="text-sm font-semibold tabular text-accent">{Math.round(g.accuracy)}%</span>}
                    <span className="w-14 text-right text-xs text-faint">{fmtDate(g.created_at)}</span>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-4 font-semibold">New assignment</h2>
            <AssignForm students={[]} fixedStudent={s.id} />
          </Card>
        </div>
      </div>

      <div className="mt-14 border-t border-line pt-10">
        <h2 className="display mb-8 text-5xl md:text-6xl">Strengths</h2>
        <StudentStrengths
          games={(played ?? []) as GameInput[]}
          themes={puzzleStats?.themes}
          puzzles={(puzzleStats?.solved ?? 0) + (puzzleStats?.failed ?? 0)}
          rating={ratings?.bots?.r}
          linked={byKey.linkedAccounts?.value as LinkedAccounts | undefined}
        />
      </div>
    </div>
  );
}

function StatCard({ label, value, sub }: { label: string; value: React.ReactNode; sub: string }) {
  return (
    <Card className="p-5">
      <p className="text-xs text-muted">{label}</p>
      <p className="display mt-1.5 text-4xl tabular">{value}</p>
      <p className="mt-0.5 text-xs text-faint">{sub}</p>
    </Card>
  );
}

export default function StudentPage(props: PageProps<"/students/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-64 max-w-6xl animate-pulse p-5 md:p-10"><div className="h-full rounded-xl bg-surface" /></div>}>
      <StudentDetail params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
