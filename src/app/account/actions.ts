"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "../(auth)/actions";

async function authed() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  return { supabase, user };
}

export async function updateName(_: FormState, formData: FormData): Promise<FormState> {
  const name = String(formData.get("name") ?? "").trim();
  if (!name || name.length > 40) return { error: "Use 1 to 40 characters." };
  const { supabase, user } = await authed();
  const { error } = await supabase.from("profiles").update({ display_name: name }).eq("id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { message: "Saved" };
}

export async function joinCoach(_: FormState, formData: FormData): Promise<FormState> {
  const code = String(formData.get("code") ?? "").trim();
  if (!code) return { error: "Enter your coach's invite code." };
  const { supabase } = await authed();
  const { data, error } = await supabase.rpc("join_coach", { code });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { message: `You joined ${data}.` };
}

export async function leaveCoach() {
  const { supabase } = await authed();
  await supabase.rpc("leave_coach");
  revalidatePath("/", "layout");
}

export async function regenerateInviteCode() {
  const { supabase } = await authed();
  await supabase.rpc("regenerate_invite_code");
  revalidatePath("/account");
  revalidatePath("/students");
}

export async function removeStudent(formData: FormData) {
  const student = String(formData.get("student") ?? "");
  const { supabase } = await authed();
  await supabase.rpc("remove_student", { student });
  revalidatePath("/students");
}
