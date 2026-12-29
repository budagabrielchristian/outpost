import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import type { Lesson } from "@/lib/lessons";
import { LessonsList, type LessonRow } from "./LessonsList";

export const metadata: Metadata = { title: "Lessons" };

async function Lessons() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/lessons");
  const isCoach = viewer.profile.role === "coach";
  const supabase = await createClient();

  const { data } = await supabase
    .from("lessons")
    .select("id, coach_id, student_id, scheduled_at, duration_min, focus, status, plan, notes, homework, finished_at")
    .eq(isCoach ? "coach_id" : "student_id", viewer.profile.id)
    .order("scheduled_at", { ascending: false })
    .limit(100);
  const lessons = (data ?? []) as Pick<
    Lesson,
    "id" | "coach_id" | "student_id" | "scheduled_at" | "duration_min" | "focus" | "status" | "plan" | "notes" | "homework" | "finished_at"
  >[];

  const otherIds = [...new Set(lessons.map((l) => (isCoach ? l.student_id : l.coach_id)))];
  const [{ data: people }, { data: checkRows }] = await Promise.all([
    otherIds.length
      ? supabase.from("profiles").select("id, display_name, avatar_url").in("id", otherIds)
      : Promise.resolve({ data: [] as { id: string; display_name: string; avatar_url: string | null }[] }),
    // Coaches see which homework their students ticked.
    isCoach && otherIds.length
      ? supabase.from("user_data").select("user_id, value").eq("key", "lessonChecks").in("user_id", otherIds)
      : Promise.resolve({ data: [] as { user_id: string; value: unknown }[] }),
  ]);
  const byId = Object.fromEntries((people ?? []).map((p) => [p.id, p]));
  const checksBy = Object.fromEntries((checkRows ?? []).map((r) => [r.user_id, (r.value ?? {}) as Record<string, number[]>]));

  const rows: LessonRow[] = lessons.map((l) => {
    const otherId = isCoach ? l.student_id : l.coach_id;
    const p = byId[otherId];
    return {
      id: l.id,
      otherName: p?.display_name ?? (isCoach ? "Student" : "Your coach"),
      otherAvatar: p?.avatar_url ?? null,
      scheduledAt: l.scheduled_at,
      duration: l.duration_min,
      focus: l.focus,
      status: l.status,
      summary: l.notes,
      homework: l.homework,
      planHomework: l.plan?.homework ?? [],
      covered: (l.plan?.blocks ?? []).map((b) => ({ title: b.title, kind: b.kind, minutes: b.minutes, positions: b.positions.length })),
      positions: (l.plan?.blocks ?? []).flatMap((b) => b.positions).slice(0, 8),
      studentChecks: isCoach ? (checksBy[l.student_id]?.[l.id] ?? []) : null,
    };
  });

  return <LessonsList rows={rows} isCoach={isCoach} />;
}

export default function LessonsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl p-5 md:p-10"><div className="h-64 animate-pulse rounded-2xl bg-surface" /></div>}>
      <Lessons />
    </Suspense>
  );
}
