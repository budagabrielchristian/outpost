import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import type { Lesson } from "@/lib/lessons";
import { LessonRoom } from "./LessonRoom";

export const metadata: Metadata = { title: "Lesson" };

async function LessonContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=/lessons/${id}`);

  const supabase = await createClient();
  const { data } = await supabase.from("lessons").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const lesson = data as Lesson;
  const isCoach = lesson.coach_id === viewer.profile.id;
  const otherId = isCoach ? lesson.student_id : lesson.coach_id;
  const { data: other } = await supabase.from("profiles").select("display_name").eq("id", otherId).maybeSingle();

  const { data: priv } = isCoach
    ? await supabase.from("lesson_private_notes").select("notes").eq("lesson_id", id).maybeSingle()
    : { data: null };

  return (
    <LessonRoom
      lesson={lesson}
      isCoach={isCoach}
      otherName={(other?.display_name as string | undefined) ?? (isCoach ? "Student" : "Coach")}
      privateNotes={(priv?.notes as string | undefined) ?? ""}
    />
  );
}

export default function LessonPage(props: PageProps<"/lessons/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto grid max-w-7xl gap-6 p-5 md:p-8 lg:grid-cols-[1fr_400px]">
          <div className="skeleton aspect-square rounded-2xl" />
          <div className="skeleton h-[480px] rounded-2xl" />
        </div>
      }
    >
      <LessonContent params={props.params} />
    </Suspense>
  );
}
