import { Chess, type Color, type Move } from "chess.js";
import { attacks, pieces, score, told } from "@/lib/ask-prompt";
import { emptyKnown, findProblems, learnLine, learnScore, plain, type Known } from "@/lib/coach-check";

/**
 * The coach's summary of a game. The engine decides which moments matter and what was better;
 * the AI only words it, part by part. A part that fails the check is replaced with the plain facts.
 */

export type GameIn = {
  startFen: string;
  sans: string[];
  evals: number[];
  /** Engine's best move at every position, UCI. */
  best: (string | null)[];
  book: number;
  opening: string | null;
  result: string;
  player: Color;
  accuracy: { w: number | null; b: number | null };
};

type Phase = "opening" | "middlegame" | "endgame";
type Moment = { i: number; move: Move; label: string; before: string; after: string; best: Move | null; reply: Move | null; drop: number; mine: boolean; good: boolean };

export type Draft = { summary: string; opening: string; moments: string[]; practice: string[] };

const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);

/** Body from the browser, or null when it isn't a real game with a matching review. */
export function readGame(x: unknown): GameIn | null {
  const g = x as GameIn;
  if (!g || typeof g.startFen !== "string" || !Array.isArray(g.sans) || !Array.isArray(g.evals) || !Array.isArray(g.best)) return null;
  const n = g.sans.length;
  if (n < 2 || n > 600 || g.evals.length !== n + 1 || g.best.length !== n + 1) return null;
  if (!g.evals.every(num) || (g.player !== "w" && g.player !== "b")) return null;
  const pct = (v: unknown) => (num(v) && (v as number) >= 0 && (v as number) <= 100 ? (v as number) : null);
  return {
    startFen: g.startFen,
    sans: g.sans.map(String),
    evals: g.evals,
    best: g.best.map((b) => (typeof b === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(b) ? b : null)),
    book: num(g.book) ? Math.max(0, Math.min(n, Math.floor(g.book))) : 0,
    opening: typeof g.opening === "string" ? g.opening.replace(/[\r\n<>]/g, " ").slice(0, 100) : null,
    result: ["1-0", "0-1", "1/2-1/2"].includes(g.result) ? g.result : "*",
    player: g.player,
    accuracy: { w: pct(g.accuracy?.w), b: pct(g.accuracy?.b) },
  };
}

const win = (cp: number) => (cp >= 9000 ? 100 : cp <= -9000 ? 0 : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1));

function tryMove(fen: string, uci: string | null): Move | null {
  if (!uci) return null;
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return null;
  }
}

function phaseOf(fen: string, i: number): Phase {
  const big = new Chess(fen).board().flat().filter((p) => p && p.type !== "p" && p.type !== "k").length;
  return big <= 6 ? "endgame" : i < 20 ? "opening" : "middlegame";
}

/** Replays the game and picks what is worth talking about. Null when a move isn't legal. */
export function studyGame(g: GameIn) {
  const all: Moment[] = [];
  let c: Chess;
  try {
    c = new Chess(g.startFen);
    for (let i = 0; i < g.sans.length; i++) {
      const before = c.fen();
      const n = c.moveNumber();
      const move = c.move(g.sans[i]);
      const sign = move.color === "w" ? 1 : -1;
      const best = tryMove(before, g.best[i]);
      all.push({
        i,
        move,
        label: `${n}${move.color === "w" ? "." : "..."} ${move.san}`,
        before,
        after: c.fen(),
        best,
        reply: tryMove(c.fen(), g.best[i + 1]),
        drop: Math.max(0, win(sign * g.evals[i]) - win(sign * g.evals[i + 1])),
        mine: move.color === g.player,
        good: false,
      });
    }
  } catch {
    return null;
  }
  const wrong = all.filter((m) => m.i >= g.book && m.drop >= 7 && m.best?.san !== m.move.san);
  // Without the engine's better move there is nothing to explain, but it still counts as a slip.
  const errors = wrong.filter((m) => m.best).sort((a, b) => b.drop - a.drop);
  const mine = errors.filter((m) => m.mine).slice(0, 3);
  const theirs = errors.filter((m) => !m.mine).slice(0, 1);
  // Something done well: the engine's own move, straight after the opponent's slip.
  const found = all
    .filter((m) => m.mine && m.i >= g.book && m.best?.san === m.move.san && (all[m.i - 1]?.drop ?? 0) >= 7)
    .sort((a, b) => all[b.i - 1].drop - all[a.i - 1].drop)
    .slice(0, 1)
    .map((m) => ({ ...m, good: true }));
  const moments = [...mine, ...theirs, ...found].sort((a, b) => a.i - b.i);

  const slips: Record<Phase, number> = { opening: 0, middlegame: 0, endgame: 0 };
  let missed = 0;
  for (const m of wrong)
    if (m.mine) {
      slips[phaseOf(m.before, m.i)]++;
      if (m.best?.captured) missed++;
    }
  const outcome = g.result === "*" ? undefined : g.result === "1/2-1/2" ? ("drew" as const) : (g.result === "1-0") === (g.player === "w") ? ("won" as const) : ("lost" as const);
  return { g, all, moments, slips, missed, outcome };
}
export type Study = NonNullable<ReturnType<typeof studyGame>>;

/* ── what each part may say ── */

function knownFor(s: Study, m: Moment): Known {
  const { g } = s;
  const k = emptyKnown(g.player);
  // The played move and the engine's answer, then the better move.
  learnLine(k, m.before, [m.move.san, ...(m.reply ? [m.reply.san] : [])]);
  if (m.best) learnLine(k, m.before, [m.best.san]);
  learnScore(k, g.evals[m.i]);
  learnScore(k, g.evals[m.i + 1]);
  for (const b of [m.best, m.reply]) if (b) [k.best, k.good].forEach((set) => set.add(plain(b.san)));
  k.outcome = s.outcome;
  return k;
}

function knownGame(s: Study, until = Infinity): Known {
  const { g } = s;
  const k = emptyKnown(g.player);
  const some = s.all.filter((m) => m.i < until);
  learnLine(k, g.startFen, some.map((m) => m.move.san));
  for (const m of some) learnScore(k, g.evals[m.i + 1]);
  for (const m of s.moments)
    if (m.best && m.i < until) {
      learnLine(k, m.before, [m.best.san]);
      k.best.add(plain(m.best.san));
      k.good.add(plain(m.best.san));
    }
  k.percents = [g.accuracy.w, g.accuracy.b].filter((v) => v !== null);
  k.outcome = s.outcome;
  return k;
}

/* ── the same parts without AI ── */

const who = (m: Moment) => (m.mine ? "You" : "Your opponent");

export function plainMoment(s: Study, m: Moment) {
  const shift = `The evaluation went from ${score(s.g.evals[m.i])} to ${score(s.g.evals[m.i + 1])} (plus is good for White).`;
  if (m.good) return `${who(m)} found the engine's first choice right after your opponent slipped.`;
  return `The engine preferred ${told(m.best!)}. ${shift}${m.reply ? ` The best answer to ${m.move.san} is ${told(m.reply)}.` : ""}`;
}

function plainParts(s: Study): Draft {
  const { g, outcome, slips, missed } = s;
  const mine = g.accuracy[g.player];
  const theirs = g.accuracy[g.player === "w" ? "b" : "w"];
  const worst = [...s.moments].filter((m) => !m.good).sort((a, b) => b.drop - a.drop)[0];
  const tips: string[] = [];
  if (missed) tips.push("Before every move, look at all captures and checks first, yours and your opponent's.");
  const order = (Object.keys(slips) as Phase[]).filter((p) => slips[p]).sort((a, b) => slips[b] - slips[a]);
  const PHASE: Record<Phase, string> = {
    opening: "Go over the first moves of this opening in the opening trainer, and learn the plan behind them.",
    middlegame: "Solve a few puzzles every day: most of your slips came in the middlegame.",
    endgame: "Practise simple endgames: part of your trouble came once the pieces were off.",
  };
  for (const p of order) tips.push(PHASE[p]);
  tips.push("Step through the key moments on the board and try the engine's move yourself.");
  return {
    summary: [
      outcome ? `You ${outcome} ${outcome === "drew" ? "this game" : "the game"} with ${g.player === "w" ? "White" : "Black"}.` : "",
      mine !== null && theirs !== null ? `Your accuracy was ${mine}%, your opponent's ${theirs}%.` : "",
      worst ? `The biggest swing came with ${worst.label}.` : "Neither side made a big mistake.",
    ]
      .filter(Boolean)
      .join(" "),
    opening: g.opening ? `This was the ${g.opening}.${slips.opening ? " You slipped in the opening, so it is worth another look." : " You came out of it without a big mistake."}` : slips.opening ? "You slipped in the opening, so it is worth another look." : "You came out of the opening without a big mistake.",
    moments: s.moments.map((m) => plainMoment(s, m)),
    practice: tips.slice(0, 3),
  };
}

/* ── asking the AI ── */

export function gamePrompt(s: Study) {
  const { g, moments, slips, outcome } = s;
  const side = g.player === "w" ? "White" : "Black";
  const pct = (v: number | null) => (v === null ? "too few moves to judge" : `${v}%`);
  const blocks = moments.map((m, k) => {
    const lines = [
      `MOMENT ${k + 1}: ${m.label}, played by ${m.mine ? "the student" : "the opponent"}${m.good ? " (a good move: the engine's first choice)" : " (a mistake)"}`,
      `Position before it:\n${pieces(new Chess(m.before))}`,
      `The move played: ${told(m.move)}. Evaluation before ${score(g.evals[m.i])}, after ${score(g.evals[m.i + 1])}.`,
      `Under attack after it (complete list):\n${attacks(new Chess(m.after))}`,
    ];
    if (!m.good && m.best) lines.push(`Engine's move instead: ${told(m.best)}.`);
    if (m.reply) lines.push(`Engine's best answer to the move played: ${told(m.reply)}.`);
    return lines.join("\n");
  });
  return `You are a warm, direct chess coach. You talk to a student about a game they played with ${side}. The engine has already decided what matters; you only put it into words.

Result for the student: ${outcome ?? "unfinished"}. Accuracy: White ${pct(g.accuracy.w)}, Black ${pct(g.accuracy.b)}.
Opening: ${g.opening ?? "not recognised, so don't name it"}.
First moves: ${s.all.slice(0, 16).map((m) => m.label).join(" ")}
The student's mistakes by phase: opening ${slips.opening}, middlegame ${slips.middlegame}, endgame ${slips.endgame}.

${blocks.join("\n\n") || "There were no big mistakes in this game."}

(Evaluations are in pawns from White's side: plus is good for White.)

Answer with JSON only:
{"summary": "2 or 3 sentences on how the game went", "opening": "1 or 2 sentences on the opening", "moments": [${moments.map((_, k) => `"2 or 3 sentences on moment ${k + 1}"`).join(", ")}], "practice": ["tip", "tip", "tip"]}

Rules:
- English, speaking to the student as "you". Short, clear sentences. No Markdown.
- In a moment, say why the move was good or bad in ideas: what it leaves attacked, what the better move does. Use only the facts of that same moment.
- Name only moves given above, in the notation given. Never work out further moves yourself.
- Every attack, defender, capture and piece you mention must be in the facts. Don't say a piece is pinned, trapped, forked or undefended unless the lists show it.
- Say a side wins material only when a capture above shows it.
- In the summary, opening and tips, don't describe positions or name squares. Tips are habits or things to train, drawn from the mistakes by phase.`;
}

export function readDraft(text: string, s: Study): Draft {
  let x: Partial<Draft> = {};
  try {
    x = JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, "")) as Partial<Draft>;
  } catch {
    /* an unreadable answer counts as empty */
  }
  // One paragraph each: no headings or lists sneaking into the page.
  const str = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
  const list = (v: unknown) => (Array.isArray(v) ? v.map(str) : []);
  return { summary: str(x?.summary), opening: str(x?.opening), moments: s.moments.map((_, k) => list(x?.moments)[k] ?? ""), practice: list(x?.practice).filter(Boolean).slice(0, 3) };
}

/** What is wrong with each part. An empty list means the part passed. */
export function checkDraft(d: Draft, s: Study) {
  const game = knownGame(s);
  return {
    summary: findProblems(d.summary, game),
    opening: findProblems(d.opening, knownGame(s, 24)),
    moments: d.moments.map((t, k) => findProblems(t, knownFor(s, s.moments[k]))),
    practice: d.practice.length ? d.practice.flatMap((t) => findProblems(t, game)) : ["There are no tips."],
  };
}

/** Takes each part from the first draft that passed, or from the plain facts. */
export function assemble(s: Study, drafts: { draft: Draft; problems: ReturnType<typeof checkDraft> }[]) {
  const facts = plainParts(s);
  let replaced = 0;
  const pick = <T,>(get: (d: Draft) => T, bad: (p: ReturnType<typeof checkDraft>) => string[], plainly: T): T => {
    const ok = drafts.find((d) => !bad(d.problems).length);
    if (!ok) replaced++;
    return ok ? get(ok.draft) : plainly;
  };
  const summary = pick((d) => d.summary, (p) => p.summary, facts.summary);
  const opening = pick((d) => d.opening, (p) => p.opening, facts.opening);
  const moments = s.moments.map((m, k) => `**${m.label}** ${m.mine ? "(you)" : "(your opponent)"}: ${pick((d) => d.moments[k], (p) => p.moments[k], facts.moments[k])}`);
  const practice = pick((d) => d.practice, (p) => p.practice, facts.practice);
  const markdown = [
    "## Summary",
    summary,
    "## Opening",
    opening,
    "## Key moments",
    moments.length ? moments.map((m) => `- ${m}`).join("\n") : "No big mistakes by either side.",
    "## What to practice",
    practice.map((t, i) => `${i + 1}. ${t}`).join("\n"),
  ].join("\n\n");
  return { markdown, replaced };
}
