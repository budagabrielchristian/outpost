import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { serverSecret } from "@/lib/server-secret";
import { askGemini, GeminiError } from "@/lib/gemini";
import { MAX_QUESTION, type AskBody } from "@/lib/ask";
import { askPrompt, engineAnswer, readMove } from "@/lib/ask-prompt";
import { correction, findProblems } from "@/lib/coach-check";

/**
 * "Ask why": answers a player's question about one move of a reviewed game.
 * The moves and engine lines come from the browser, so everything is replayed here and anything illegal is dropped.
 * The question and the answer are saved; the player's coach can read both (migration 0013).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad = (error = "Bad request") => NextResponse.json({ error }, { status: 400 });

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to ask about a move." }, { status: 401 });

  let b: AskBody;
  try {
    b = (await request.json()) as AskBody;
  } catch {
    return bad();
  }
  const question = typeof b?.question === "string" ? b.question.trim() : "";
  if (!question) return bad("Write a question first.");
  if (question.length > MAX_QUESTION) return bad(`Keep your question under ${MAX_QUESTION} characters.`);
  if (typeof b.startFen !== "string" || !Array.isArray(b.sans) || !Number.isInteger(b.ply) || b.ply < 1 || b.ply > 600 || b.ply > b.sans.length) return bad();

  const asked = readMove(b);
  if (!asked) return bad();
  const { before, move } = asked;

  const { error: limit } = await supabase.rpc("use_ai", { kind: "ask" });
  if (limit) {
    const off = /unknown ai feature/i.test(limit.message);
    return NextResponse.json({ error: off ? "Questions aren't switched on yet." : limit.message }, { status: off ? 503 : 429 });
  }

  // Earlier questions about the same move, from our own records.
  const { data: past } = await supabase
    .from("move_questions")
    .select("question, answer")
    .eq("user_id", user.id)
    .eq("fen", before)
    .eq("move", move)
    .order("created_at", { ascending: false })
    .limit(3);
  const prompt = askPrompt(b, question, asked, (past ?? []).reverse());

  try {
    // Every claim is tested against the board. One second try, then the engine speaks for itself.
    let answer = (await askGemini(prompt, { temperature: 0.3, patience: 9_000 })).trim();
    let problems = findProblems(answer, asked.known);
    if (problems.length) {
      console.warn("ask: answer failed the check", move, problems);
      const again = await askGemini(prompt + correction(answer, problems), { temperature: 0.1, patience: 9_000 }).catch(() => "");
      problems = findProblems(again, asked.known);
      answer = problems.length ? engineAnswer(b, question, asked) : again.trim();
      if (problems.length) console.warn("ask: second try failed too", move, problems);
    }
    const { error } = await supabase.rpc("srv_save_question", {
      game: typeof b.gameId === "string" && UUID.test(b.gameId) ? b.gameId : null,
      ply: b.ply,
      move,
      fen: before,
      question,
      answer,
      secret: serverSecret(),
    });
    if (error) console.error("ask: couldn't save the question", error.message);
    return NextResponse.json({ answer });
  } catch (e) {
    const err = e instanceof GeminiError ? e : new GeminiError("Something went wrong.", 500);
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
}
