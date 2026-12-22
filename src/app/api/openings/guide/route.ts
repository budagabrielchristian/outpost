import { NextResponse, type NextRequest } from "next/server";
import { Chess } from "chess.js";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { askGemini, GeminiError } from "@/lib/gemini";
import type { OpeningGuide } from "@/lib/opening-guide";

/** AI study guide for an opening: plans, traps, key lines, and what to search for to study it further. */

type Body = { eco: string; name: string; moves: string[]; side: "w" | "b" };

function isBody(b: unknown): b is Body {
  const x = b as Body;
  return (
    !!x &&
    typeof x.eco === "string" &&
    typeof x.name === "string" &&
    Array.isArray(x.moves) &&
    x.moves.length <= 40 &&
    x.moves.every((m) => typeof m === "string" && m.length <= 10) &&
    (x.side === "w" || x.side === "b")
  );
}

const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const list = (v: unknown, n: number) => (Array.isArray(v) ? v.slice(0, n) : []);

/** Keeps only moves that are legal from the opening position onward (the AI sometimes slips). */
function legalLine(start: string[], line: unknown): string[] {
  const c = new Chess();
  for (const m of start) c.move(m);
  const out: string[] = [];
  for (const m of list(line, 16)) {
    try {
      out.push(c.move(String(m)).san);
    } catch {
      break;
    }
  }
  return out;
}

export async function POST(request: NextRequest) {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in to use the AI study guide." }, { status: 401 });
    const { error: limit } = await supabase.rpc("use_ai", { kind: "opening" });
    if (limit) return NextResponse.json({ error: limit.message }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (!isBody(body)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    const c = new Chess();
    for (const m of body.moves) c.move(m);
  } catch {
    return NextResponse.json({ error: "Those moves aren't legal." }, { status: 400 });
  }

  const side = body.side === "w" ? "White" : "Black";
  const prompt = `You are an experienced chess coach preparing a study guide for a club player who plays ${side} in this opening.

Opening: ${str(body.eco, 4)} ${str(body.name, 120)}
Moves so far: ${body.moves.join(" ") || "(start)"}

Return JSON only, in English, with this shape:
{
  "overview": "2-3 sentences: what the opening is about and why someone would play it",
  "plans": { "white": ["2-4 short typical plans for White"], "black": ["2-4 short typical plans for Black"] },
  "pawnStructure": "1-2 sentences on the typical pawn structure and the key squares",
  "traps": [{ "name": "short name", "moves": ["SAN moves that CONTINUE from the moves so far"], "idea": "one sentence" }],
  "keyLines": [{ "name": "short name", "moves": ["SAN moves that CONTINUE from the moves so far"], "idea": "one sentence" }],
  "mistakes": ["2-4 common mistakes club players make here"],
  "resources": [{ "kind": "video" | "article" | "book" | "course", "title": "what to look for", "query": "a good search phrase" }]
}
Give 1-3 traps, 2-4 key lines and 4-6 resources. Moves must be legal SAN continuing from the moves so far.
For books, only name well-known real books you are sure exist, with the author in the title. Never invent URLs.`;

  try {
    const raw = await askGemini(prompt, { json: true, temperature: 0.4 });
    const j = JSON.parse(raw.replace(/^```(json)?|```$/g, "").trim()) as Record<string, unknown>;
    const plans = (j.plans ?? {}) as Record<string, unknown>;
    const kinds = new Set(["video", "article", "book", "course"]);
    const lines = (v: unknown, n: number) =>
      list(v, n)
        .map((x) => {
          const o = x as Record<string, unknown>;
          return { name: str(o?.name, 80), moves: legalLine(body.moves, o?.moves), idea: str(o?.idea, 240) };
        })
        .filter((l) => l.name);
    const guide: OpeningGuide = {
      eco: str(body.eco, 4),
      name: str(body.name, 120),
      side: body.side,
      overview: str(j.overview, 600),
      plans: { white: list(plans.white, 4).map((p) => str(p, 200)).filter(Boolean), black: list(plans.black, 4).map((p) => str(p, 200)).filter(Boolean) },
      pawnStructure: str(j.pawnStructure, 400),
      traps: lines(j.traps, 3),
      keyLines: lines(j.keyLines, 4),
      mistakes: list(j.mistakes, 4).map((m) => str(m, 200)).filter(Boolean),
      resources: list(j.resources, 6)
        .map((x) => {
          const o = x as Record<string, unknown>;
          return { kind: kinds.has(String(o?.kind)) ? (String(o.kind) as OpeningGuide["resources"][number]["kind"]) : "article", title: str(o?.title, 120), query: str(o?.query, 120) };
        })
        .filter((r) => r.title && r.query),
    };
    if (!guide.overview) throw new GeminiError("The AI returned an empty guide. Try again.", 502);
    return NextResponse.json({ guide });
  } catch (e) {
    if (e instanceof GeminiError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("opening guide", e);
    return NextResponse.json({ error: "The AI's answer couldn't be read. Try again." }, { status: 502 });
  }
}
