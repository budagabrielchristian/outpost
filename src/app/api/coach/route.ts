import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/**
 * AI coach: explains a reviewed game in plain language using Gemini.
 * The key stays on the server (GEMINI_API_KEY in .env.local).
 */

type MoveIn = { n: number; color: "w" | "b"; san: string; cls: string; eval: string; best?: string | null };
type Body = {
  white: string;
  black: string;
  result: string;
  opening?: string | null;
  player: "w" | "b";
  accuracy: { w: number; b: number };
  moves: MoveIn[];
};

function isBody(b: unknown): b is Body {
  const x = b as Body;
  return (
    !!x &&
    typeof x.white === "string" &&
    typeof x.black === "string" &&
    typeof x.result === "string" &&
    (x.player === "w" || x.player === "b") &&
    Array.isArray(x.moves) &&
    x.moves.length <= 400
  );
}

export async function POST(request: NextRequest) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "The AI coach isn't set up yet. Add GEMINI_API_KEY to .env.local and restart the server." },
      { status: 501 },
    );
  }

  // When accounts are on, only signed-in users may use the (paid) AI.
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in to use the AI coach." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (!isBody(body)) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const clip = (s: unknown, n: number) => String(s ?? "").slice(0, n);
  const side = body.player === "w" ? "White" : "Black";
  const moveLines = body.moves
    .map((m) => {
      const num = `${m.n}${m.color === "w" ? "." : "..."}`;
      const best = m.best && m.best !== m.san && m.cls !== "book" && m.cls !== "best" ? ` (engine preferred ${clip(m.best, 10)})` : "";
      return `${num} ${clip(m.san, 10)} [${clip(m.cls, 12)}, eval ${clip(m.eval, 8)}]${best}`;
    })
    .join("\n");

  const prompt = `You are a warm, encouraging chess coach reviewing a student's game. The student played ${side}.

Game: ${clip(body.white, 60)} (White) vs ${clip(body.black, 60)} (Black), result ${clip(body.result, 10)}.
Opening: ${clip(body.opening ?? "unknown", 120)}.
Engine accuracy: White ${body.accuracy.w}%, Black ${body.accuracy.b}%.

Moves with engine classification and evaluation (positive = White better):
${moveLines}

Write a review in Markdown for the student, in English:
## Summary
2–3 sentences on how the game went.
## Opening
What the student did well or should change in the opening.
## Key moments
The 3–5 most important moments (biggest mistakes, missed chances, and good moves). For each: the move number and move, what happened, and what the better idea was in words, not just engine notation.
## What to practice
3 concrete, actionable training tips based on this game.

Be specific to this game. Keep it under 450 words. Don't invent moves that aren't listed.`;

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.6, maxOutputTokens: 2048 },
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("Gemini error", res.status, detail.slice(0, 500));
    return NextResponse.json({ error: `The AI coach is unavailable right now (${res.status}).` }, { status: 502 });
  }
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text) return NextResponse.json({ error: "The AI coach returned nothing. Try again." }, { status: 502 });
  return NextResponse.json({ markdown: text });
}
