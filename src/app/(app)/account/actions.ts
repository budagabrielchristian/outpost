"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BAD_WORDS_ERROR, hasBadWords } from "@/lib/text-filter";
import { parsePreset } from "@/lib/preset-avatar";
import type { FormState } from "@/app/(auth)/actions";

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
  if (hasBadWords(name)) return { error: BAD_WORDS_ERROR };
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

const USERNAME = /^[a-z0-9_]{3,20}$/;

export async function updateProfile(_: FormState, formData: FormData): Promise<FormState> {
  const name = String(formData.get("name") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const bio = String(formData.get("bio") ?? "").trim();
  if (!name || name.length > 40) return { error: "Your name needs 1 to 40 characters." };
  if (!USERNAME.test(username)) return { error: "Usernames use 3 to 20 lowercase letters, numbers or _." };
  if (bio.length > 280) return { error: "Keep your bio under 280 characters." };
  if (hasBadWords(name) || hasBadWords(username.replace(/_/g, " ")) || hasBadWords(bio)) return { error: BAD_WORDS_ERROR };
  const { supabase, user } = await authed();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: name, username, bio: bio || null })
    .eq("id", user.id);
  if (error) return { error: error.code === "23505" ? "That username is taken." : error.message };
  revalidatePath("/", "layout");
  return { message: "Saved" };
}

/** Saves (or clears) the picture the browser just uploaded to the user's own avatars folder. */
export async function setAvatar(url: string | null): Promise<FormState> {
  const { supabase, user } = await authed();
  const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${user.id}/`;
  if (url !== null && !parsePreset(url) && (!url.startsWith(base) || url.length > 500)) return { error: "That picture didn't upload correctly." };
  const { error } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { message: url ? "Picture updated" : "Picture removed" };
}

/** Permanently deletes the signed-in account and all of its data (migration 0005: delete_my_account). */
export async function deleteAccount(confirm: string): Promise<FormState> {
  if (confirm !== "DELETE") return { error: "Type DELETE to confirm." };
  const { supabase } = await authed();
  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { error: error.message };
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/?account=deleted");
}
