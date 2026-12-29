"use server";

import { revalidatePath } from "next/cache";
import { Chess } from "chess.js";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LESSON_LENGTHS } from "@/lib/lessons";
import type { FormState } from "@/app/(auth)/actions";

async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  return { supabase, user };
}

export async function createLesson(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await signedIn();
  const student = String(formData.get("student") ?? "");
  const minutes = Number(formData.get("minutes"));
  const when = String(formData.get("when") ?? "");
  const focus = String(formData.get("focus") ?? "").trim().slice(0, 300) || null;
  const ai = formData.get("ai") === "on";

  if (!(LESSON_LENGTHS as readonly number[]).includes(minutes)) return { error: "Pick a lesson length." };
  const at = when ? new Date(when) : new Date();
  if (Number.isNaN(at.getTime())) return { error: "That date doesn't look right." };

  const { data, error } = await supabase
    .from("lessons")
    .insert({ coach_id: user.id, student_id: student, duration_min: minutes, scheduled_at: at.toISOString(), focus })
    .select("id")
    .single();
  if (error || !data) return { error: error?.code === "42501" ? "That isn't one of your students." : (error?.message ?? "Couldn't create the lesson.") };

  // "Right now": the lesson is under way, so the student's pop-up appears at once.
  if (!when) await supabase.from("lessons").update({ status: "live", started_at: new Date().toISOString() }).eq("id", data.id).eq("status", "planned");

  revalidatePath(`/students/${student}`);
  redirect(`/lessons/${data.id}${ai ? "?plan=1" : ""}`);
}

export async function startLesson(id: string) {
  const { supabase } = await signedIn();
  await supabase.from("lessons").update({ status: "live", started_at: new Date().toISOString() }).eq("id", id).eq("status", "planned");
  revalidatePath(`/lessons/${id}`);
}

export async function finishLesson(id: string, notes: string, homework: string) {
  const { supabase } = await signedIn();
  const { error } = await supabase
    .from("lessons")
    .update({ status: "done", finished_at: new Date().toISOString(), notes: notes.slice(0, 8000) || null, homework: homework.slice(0, 4000) || null })
    .eq("id", id);
  revalidatePath(`/lessons/${id}`);
  return error ? { error: error.message } : { ok: true };
}

export async function saveLessonNotes(id: string, notes: string, homework: string, privateNotes?: string) {
  const { supabase, user } = await signedIn();
  const { error } = await supabase
    .from("lessons")
    .update({ notes: notes.slice(0, 8000) || null, homework: homework.slice(0, 4000) || null })
    .eq("id", id);
  if (error) return { error: error.message };
  if (privateNotes !== undefined) return savePrivateNotes(supabase, user.id, id, privateNotes);
  return { ok: true };
}

/** Coach-only notes, kept in their own table so students can never read them. */
async function savePrivateNotes(supabase: Awaited<ReturnType<typeof createClient>>, coachId: string, lessonId: string, text: string) {
  const { error } = await supabase
    .from("lesson_private_notes")
    .upsert({ lesson_id: lessonId, coach_id: coachId, notes: text.slice(0, 8000), updated_at: new Date().toISOString() });
  return error ? { error: error.message } : { ok: true };
}

export async function deleteLesson(formData: FormData) {
  const { supabase } = await signedIn();
  const id = String(formData.get("id") ?? "");
  const { data } = await supabase.from("lessons").delete().eq("id", id).select("student_id").maybeSingle();
  if (data) revalidatePath(`/students/${data.student_id}`);
}

/** The coach starts a real game with the student, from the board's position or the start. */
export async function startLessonGame(lessonId: string, fen: string | null, coachWhite: boolean, initialMs: number, incrementMs: number) {
  const { supabase } = await signedIn();
  if (fen) {
    try {
      const c = new Chess(fen);
      if (c.isGameOver()) return { error: "The game is already over in this position." };
    } catch {
      return { error: "That position isn't valid." };
    }
  }
  const { data, error } = await supabase.rpc("start_lesson_game", {
    lesson: lessonId,
    start_fen: fen,
    coach_white: coachWhite,
    initial_ms: initialMs,
    increment_ms: incrementMs,
  });
  if (error) return { error: error.message };
  return { id: data as string };
}
