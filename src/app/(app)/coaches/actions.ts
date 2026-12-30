"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { SITE } from "@/lib/site";
import { BAD_WORDS_ERROR, hasBadWords, maskWords } from "@/lib/text-filter";
import type { FormState } from "@/app/(auth)/actions";

/** The rules (who may ask, how often, what a page may contain) live in the database: see migration 0013. */

const field = (f: FormData, name: string) => String(f.get(name) ?? "").trim();

export async function saveCoachPage(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const listed = form.get("listed") === "on";
  if (["headline", "about", "languages", "price"].some((f) => hasBadWords(field(form, f)))) return { error: BAD_WORDS_ERROR };
  const { error } = await supabase.rpc("save_coach_page", {
    listed,
    headline: field(form, "headline").slice(0, 90),
    about: field(form, "about").slice(0, 1200),
    languages: field(form, "languages").slice(0, 80),
    price: field(form, "price").slice(0, 60),
  });
  // Migration 0013 was written under the old name.
  if (error) return { error: error.message.replace("Outpost", SITE.name) };
  revalidatePath("/coaches", "layout");
  revalidatePath("/account");
  return { message: listed ? "Saved. Your page is public." : "Saved. Your page is hidden." };
}

export async function askCoach(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ask_coach", { handle: field(form, "coach"), message: maskWords(field(form, "message")) });
  if (error) return { error: error.message };
  revalidatePath("/coaches", "layout");
  return { message: "Sent" };
}

export async function withdrawRequest(form: FormData) {
  const supabase = await createClient();
  await supabase.rpc("withdraw_request", { request: field(form, "id") });
  revalidatePath("/coaches", "layout");
}

export async function answerRequest(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const accept = form.get("answer") === "accept";
  const { error } = await supabase.rpc("answer_request", { request: field(form, "id"), accept, reply: maskWords(field(form, "reply")).slice(0, 600) });
  if (error) return { error: error.message };
  revalidatePath("/students", "layout");
  revalidatePath("/");
  return { message: accept ? "Accepted" : "Declined" };
}
