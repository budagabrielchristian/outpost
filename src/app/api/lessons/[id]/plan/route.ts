import { NextResponse, type NextRequest } from "next/server";
import { Chess } from "chess.js";
import { createClient } from "@/lib/supabase/server";
import { askGemini, GeminiError } from "@/lib/gemini";
import { chesscom, lichess } from "@/lib/online-server";
import { BLOCK_KINDS, type Lesson, type LessonBlock, type LessonPlan, type LessonPosition } from "@/lib/lessons";
import type { ReviewSummary } from "@/lib/engine/review";
import type { LinkedAccounts, OnlineGame } from "@/lib/online";

/** Builds a lesson plan from the student's real data, sized to the lesson's length. Coach only. */
export async function POST(_: NextRequest, ctx: RouteContext<"/api/lessons/[id]/plan">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const { data: lessonRow } = await supabase.from("lessons").select("*").eq("id", id).maybeSingle();
  const lesson = lessonRow as Lesson | null;
  if (!lesson || lesson.coach_id !== user.id) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  const { error: limit } = await supabase.rpc("use_ai", { kind: "lesson_plan" });
  if (limit) return NextResponse.json({ error: limit.message }, { status: 429 });

  const [{ data: student }, { data: dataRows }, { data: games }] = await Promise.all([
    supabase.from("profiles").select("display_name, rating").eq("id", lesson.student_id).maybeSingle(),
    supabase.from("user_data").select("key, value").eq("user_id", lesson.student_id).in("key", ["ratings", "puzzleStats", "linkedAccounts"]),
    supabase.from("games").select("opponent, color, result, pgn, review, created_at").eq("user_id", lesson.student_id).order("created_at", { ascending: false }).limit(20),
  ]);
  const byKey = Object.fromEntries((dataRows ?? []).map((r) => [r.key as string, r.value]));
  const name = (student?.display_name as string | undefined) ?? "the student";

  /* ── evidence ── */
  const facts: string[] = [];
  const ratings = byKey.ratings as { bots?: { r: number; games: number }; puzzles?: { r: number; games: number } } | undefined;
  if (ratings?.bots?.games) facts.push(`Boardside bot rating ${Math.round(ratings.bots.r)} over ${ratings.bots.games} games.`);
  if (ratings?.puzzles?.games) facts.push(`Boardside puzzle rating ${Math.round(ratings.puzzles.r)}.`);

  const puzzleStats = byKey.puzzleStats as { themes?: Record<string, { s: number; f: number }> } | undefined;
  const themes = Object.entries(puzzleStats?.themes ?? {})
    .filter(([, v]) => v.s + v.f >= 3)
    .map(([k, v]) => ({ k, rate: v.s / (v.s + v.f), n: v.s + v.f }))
    .sort((a, b) => a.rate - b.rate);
  if (themes.length) {
    facts.push(
      `Puzzle themes, weakest first: ${themes
        .slice(0, 6)
        .map((t) => `${t.k} ${Math.round(t.rate * 100)}% of ${t.n}`)
        .join("; ")}.`,
    );
  }

  const { positions, gameLines } = mistakesFrom(games ?? []);
  if (gameLines.length) facts.push(`Reviewed Boardside games (newest first):\n${gameLines.join("\n")}`);
  if (positions.length) {
    facts.push(
      `Biggest mistakes from those games (use the ids to attach positions to blocks):\n${positions
        .map((p) => `${p.id}: ${p.source}: played ${p.played}${p.best ? `, best was ${p.best}` : ""} (${p.phase}, lost ${p.swing})`)
        .join("\n")}`,
    );
  }

  const linked = (byKey.linkedAccounts ?? {}) as LinkedAccounts;
  const online = await Promise.allSettled([
    linked.chesscom ? chesscom(linked.chesscom) : Promise.resolve(null),
    linked.lichess ? lichess(linked.lichess) : Promise.resolve(null),
  ]);
  for (const r of online) {
    if (r.status !== "fulfilled" || !r.value) continue;
    const p = r.value;
    const site = p.site === "chesscom" ? "Chess.com" : "Lichess";
    const rated = Object.entries(p.ratings)
      .filter(([, v]) => v)
      .map(([k, v]) => `${k} ${v}`)
      .join(", ");
    facts.push(`${site} (${p.username}): ratings ${rated || "none"}.\n${onlineSummary(p.games)}`);
  }

  const total = lesson.duration_min;
  const prompt = `You are an experienced chess coach planning a one-to-one lesson with your student ${name}.
Lesson length: exactly ${total} minutes.${lesson.focus ? `\nThe coach wants to focus on: ${lesson.focus.slice(0, 300)}` : ""}

What we know about the student:
${facts.length ? facts.join("\n\n") : "Very little: no games or puzzles yet. Plan a first lesson that assesses their level and covers fundamentals."}

Find what is not working for this student and plan the lesson. Return JSON only, with this shape:
{
  "summary": "2-3 sentences for the coach: the student's main problems and the lesson's aim",
  "weaknesses": [{"title": "short name", "evidence": "one sentence citing the data above"}],
  "blocks": [{"minutes": 10, "title": "short title", "kind": one of ${BLOCK_KINDS.map((k) => `"${k}"`).join(", ")}, "goal": "one sentence", "steps": ["2-4 concrete things to do with the student"], "positions": ["p1"]}],
  "homework": ["2-3 concrete tasks for the week, e.g. puzzle themes or openings to practise on Boardside"]
}
Rules: 2-4 weaknesses. 3-6 blocks whose minutes add up to exactly ${total}. Start with a short warm-up; end with a short wrap-up. Attach mistake positions (by id, only ids listed above) to the blocks where they will be discussed; each id at most once. Be specific to this student's data, plain English, no invented games or moves.`;

  let raw: string;
  try {
    raw = await askGemini(prompt, { json: true, temperature: 0.5 });
  } catch (e) {
    const err = e instanceof GeminiError ? e : new GeminiError("Something went wrong.", 500);
    return NextResponse.json({ error: err.message }, { status: err.status });
  }

  const plan = normalize(raw, total, positions);
  if (!plan) return NextResponse.json({ error: "The AI's plan didn't come out right. Try again." }, { status: 502 });

  const { error } = await supabase.from("lessons").update({ plan }).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ plan });
}

/* ───────────────────────── evidence helpers ───────────────────────── */

type GameRow = { opponent: string; color: "w" | "b"; result: string; pgn: string; review: ReviewSummary | null; created_at: string };
type Candidate = LessonPosition & { swing: string; phase: string; loss: number };

const BAD = new Set(["blunder", "mistake", "miss"]);
const cap = (v: number) => Math.max(-1000, Math.min(1000, v));
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

function phaseOf(fen: string, moveNo: number) {
  const board = fen.split(" ")[0];
  const pieces = board.replace(/[^nbrqNBRQ]/g, "").length;
  if (moveNo <= 12) return "opening";
  return pieces <= 6 ? "endgame" : "middlegame";
}

function mistakesFrom(games: GameRow[]) {
  const all: Candidate[] = [];
  const gameLines: string[] = [];
  for (const g of games) {
    if (!g.review) continue;
    const chess = new Chess();
    try {
      chess.loadPgn(g.pgn);
    } catch {
      continue;
    }
    const history = chess.history({ verbose: true });
    const r = g.review;
    const mine = r.classes.filter((_, i) => history[i]?.color === g.color);
    const count = (c: string) => mine.filter((x) => x === c).length;
    gameLines.push(
      `- vs ${g.opponent} (${day(g.created_at)}), ${g.color === "w" ? "White" : "Black"}, ${g.result}, accuracy ${r.accuracy[g.color] ?? "unknown (few open moves)"}${r.accuracy[g.color] === null ? "" : "%"}, ${
        r.opening?.name ?? "opening unknown"
      }: ${count("blunder")} blunders, ${count("mistake")} mistakes, ${count("miss")} misses`,
    );
    history.forEach((m, i) => {
      if (m.color !== g.color || !BAD.has(r.classes[i])) return;
      const before = cap(r.evals[i]);
      const after = cap(r.evals[i + 1]);
      const loss = Math.max(0, g.color === "w" ? before - after : after - before);
      const moveNo = Number(m.before.split(" ")[5]);
      all.push({
        id: "",
        fen: m.before,
        played: m.san,
        best: r.bestSan[i],
        source: `vs ${g.opponent} · ${day(g.created_at)} · move ${moveNo}`,
        swing: `${(loss / 100).toFixed(1)} pawns`,
        phase: phaseOf(m.before, moveNo),
        loss,
      });
    });
    if (gameLines.length >= 10) break;
  }
  const positions = all
    .sort((a, b) => b.loss - a.loss)
    .slice(0, 10)
    .map((p, i) => ({ ...p, id: `p${i + 1}` }));
  return { positions, gameLines };
}

function onlineSummary(games: OnlineGame[]) {
  if (!games.length) return "No recent games.";
  const score = (list: OnlineGame[]) => {
    const w = list.filter((g) => g.result === "win").length;
    const d = list.filter((g) => g.result === "draw").length;
    return `${w}W ${d}D ${list.length - w - d}L`;
  };
  const lines = [`Last ${games.length} games: ${score(games)} (White ${score(games.filter((g) => g.color === "w"))}, Black ${score(games.filter((g) => g.color === "b"))}).`];
  const byOpening = new Map<string, OnlineGame[]>();
  for (const g of games) {
    if (!g.opening) continue;
    const key = `${g.opening.split(":")[0].slice(0, 60)} as ${g.color === "w" ? "White" : "Black"}`;
    byOpening.set(key, [...(byOpening.get(key) ?? []), g]);
  }
  const openings = [...byOpening.entries()].filter(([, l]) => l.length >= 2).sort((a, b) => b[1].length - a[1].length).slice(0, 6);
  if (openings.length) lines.push(`Openings: ${openings.map(([k, l]) => `${k}: ${score(l)}`).join("; ")}.`);
  return lines.join("\n");
}

/* ───────────────────────── output check ───────────────────────── */

function normalize(raw: string, total: number, candidates: Candidate[]): LessonPlan | null {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return null;
  }
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const strList = (v: unknown, max: number, n: number) => (Array.isArray(v) ? v.map((x) => str(x, n)).filter(Boolean).slice(0, max) : []);
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const used = new Set<string>();

  const blocks: LessonBlock[] = (Array.isArray(data.blocks) ? data.blocks : [])
    .slice(0, 8)
    .map((b: Record<string, unknown>) => ({
      minutes: Math.max(1, Math.round(Number(b.minutes) || 5)),
      title: str(b.title, 80) || "Block",
      kind: (BLOCK_KINDS as readonly string[]).includes(b.kind as string) ? (b.kind as LessonBlock["kind"]) : "strategy",
      goal: str(b.goal, 240),
      steps: strList(b.steps, 6, 240),
      positions: (Array.isArray(b.positions) ? b.positions : [])
        .map((pid) => byId.get(String(pid)))
        .filter((p): p is Candidate => !!p && !used.has(p.id) && !!used.add(p.id))
        .map(({ id, fen, played, best, source }) => ({ id, fen, played, best, source })),
    }));
  if (!blocks.length) return null;

  // Make the minutes add up to the lesson length.
  const sum = blocks.reduce((a, b) => a + b.minutes, 0);
  if (sum !== total) {
    blocks.forEach((b) => (b.minutes = Math.max(1, Math.round((b.minutes / sum) * total))));
    const drift = total - blocks.reduce((a, b) => a + b.minutes, 0);
    const longest = blocks.reduce((a, b) => (b.minutes > a.minutes ? b : a));
    longest.minutes = Math.max(1, longest.minutes + drift);
  }

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    summary: str(data.summary, 800),
    weaknesses: (Array.isArray(data.weaknesses) ? data.weaknesses : [])
      .slice(0, 5)
      .map((w: Record<string, unknown>) => ({ title: str(w.title, 80), evidence: str(w.evidence, 300) }))
      .filter((w) => w.title),
    blocks,
    homework: strList(data.homework, 5, 300),
  };
}
