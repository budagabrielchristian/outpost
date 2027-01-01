import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { askGemini, GeminiError } from "@/lib/gemini";
import { correction } from "@/lib/coach-check";
import { assemble, checkDraft, gamePrompt, readDraft, readGame, studyGame } from "@/lib/coach-game";

/**
 * The coach sums up a reviewed game. The game is replayed here and the engine's numbers pick the moments;
 * the AI words them, and every part is checked against the board before anyone sees it.
 */
export async function POST(request: NextRequest) {
  // When accounts are on, only signed-in users may use the (paid) AI.
  const supabase = isSupabaseConfigured ? await createClient() : null;
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in to use the coach." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const game = readGame(body);
  const study = game && studyGame(game);
  if (!study) return NextResponse.json({ error: "The coach couldn't read this game. Reload the page and try again." }, { status: 400 });

  if (supabase) {
    const { error: limit } = await supabase.rpc("use_ai", { kind: "review" });
    if (limit) return NextResponse.json({ error: limit.message }, { status: 429 });
  }

  const prompt = gamePrompt(study);
  const attempt = async (extra: string, temperature: number) => {
    const text = await askGemini(prompt + extra, { json: true, temperature });
    const draft = readDraft(text, study);
    const problems = checkDraft(draft, study);
    return { text, draft, problems, wrong: [...problems.summary, ...problems.opening, ...problems.moments.flat(), ...problems.practice] };
  };
  try {
    const drafts = [await attempt("", 0.4)];
    if (drafts[0].wrong.length) {
      console.warn("coach: summary failed the check", drafts[0].wrong);
      const again = await attempt(correction(drafts[0].text, drafts[0].wrong), 0.1).catch(() => null);
      if (again) drafts.push(again);
    }
    const { markdown, replaced } = assemble(study, drafts);
    if (replaced) console.warn(`coach: ${replaced} part(s) came straight from the engine`);
    return NextResponse.json({ markdown });
  } catch (e) {
    const err = e instanceof GeminiError ? e : new GeminiError("Something went wrong.", 500);
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
}
