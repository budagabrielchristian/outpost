"use server";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { Chess } from "chess.js";
import { createClient } from "@/lib/supabase/server";
import { BOTS } from "@/lib/engine/bot-data";
import type { FormState } from "@/app/(auth)/actions";

async function coach() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  return { supabase, user };
}

type PuzzleRow = [string, string, string, number, string];
let puzzleRows: PuzzleRow[] | null = null;
async function puzzles() {
  puzzleRows ??= JSON.parse(await readFile(path.join(process.cwd(), "public", "data", "puzzles.json"), "utf8")) as PuzzleRow[];
  return puzzleRows;
}

export async function createAssignment(_: FormState, formData: FormData): Promise<FormState> {
  const studentIds = formData.getAll("student").map(String).filter(Boolean);
  const kind = String(formData.get("kind") ?? "");
  const due = String(formData.get("due") ?? "") || null;
  if (!studentIds.length) return { error: "Pick at least one student." };
  if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return { error: "Invalid due date." };

  let title = String(formData.get("title") ?? "").trim();
  let payload: Record<string, unknown> = {};

  if (kind === "puzzles") {
    const theme = String(formData.get("theme") ?? "");
    const count = Math.min(30, Math.max(1, Number(formData.get("count") ?? 10)));
    const rating = Math.min(2900, Math.max(400, Number(formData.get("rating") ?? 1200)));
    const pool = (await puzzles()).filter((p) => (!theme || p[4].split(" ").includes(theme)) && Math.abs(p[3] - rating) <= 250);
    if (pool.length < count) return { error: `Only ${pool.length} puzzles match. Try another theme or rating.` };
    const ids = pool
      .map((p) => p[0])
      .sort(() => Math.random() - 0.5)
      .slice(0, count);
    payload = { ids, theme, rating };
    title ||= `${count} ${theme ? theme.replace(/([A-Z])/g, " $1").toLowerCase() + " " : ""}puzzles around ${rating}`;
  } else if (kind === "opening") {
    const pgn = String(formData.get("moves") ?? "").trim();
    const color = formData.get("color") === "b" ? "b" : "w";
    const chess = new Chess();
    try {
      chess.loadPgn(pgn);
    } catch {
      return { error: "Couldn't read those moves. Use SAN, e.g. 1. e4 c5 2. Nf3 d6" };
    }
    const moves = chess.history();
    if (!moves.length || moves.length > 40) return { error: "Enter between 1 and 40 moves." };
    payload = { moves, color };
    title ||= `Learn: ${moves.slice(0, 6).join(" ")}${moves.length > 6 ? "…" : ""}`;
  } else if (kind === "bot") {
    const bot = BOTS.find((b) => b.id === formData.get("bot"));
    if (!bot) return { error: "Pick a bot." };
    payload = { bot: bot.id };
    title ||= `Play a game against ${bot.name} (${bot.rating})`;
  } else if (kind === "note") {
    const text = String(formData.get("text") ?? "").trim();
    if (!text) return { error: "Write the task." };
    payload = { text: text.slice(0, 2000) };
    title ||= text.slice(0, 80);
  } else {
    return { error: "Unknown assignment type." };
  }

  const { supabase, user } = await coach();
  const { error } = await supabase.from("assignments").insert(
    studentIds.map((student_id) => ({
      coach_id: user.id,
      student_id,
      kind,
      title: title.slice(0, 120),
      payload,
      due_date: due,
    })),
  );
  if (error) return { error: error.message };
  revalidatePath("/students", "layout");
  return { message: studentIds.length > 1 ? `Assigned to ${studentIds.length} students.` : "Assigned." };
}

export async function deleteAssignment(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const { supabase } = await coach();
  await supabase.from("assignments").delete().eq("id", id);
  revalidatePath("/students", "layout");
}
