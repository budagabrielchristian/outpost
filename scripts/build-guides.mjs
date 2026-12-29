/**
 * Turns content/openings/*.txt into public/data/guides/<slug>.json and src/lib/data/opening-index.json.
 *   node scripts/build-guides.mjs           builds, and stops on any illegal move or missing reason
 *   node scripts/build-guides.mjs --engine  also checks every line and trap with Stockfish
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { cpus } from "node:os";
import { Chess } from "chess.js";

const DIR = "content/openings";
const key = (fen) => fen.split(" ").slice(0, 4).join(" ");
const problems = [];
/** The move that gives a gambit its name. The engine dislikes it, and the text says so. */
const NAMED = new Set(["danish 4.Bc4"]);

/** "e4 {why} e5 Nf3" → moves with the reason after each, and where the "?" move is. */
function parse(text, where) {
  const chess = new Chess();
  const moves = [];
  let bad = -1;
  for (const t of text.match(/\{[^}]*\}|\S+/g) ?? []) {
    if (t[0] === "{") {
      moves.at(-1).note = t.slice(1, -1).trim();
      continue;
    }
    const before = chess.fen();
    if (t.endsWith("?")) bad = moves.length;
    try {
      const m = chess.move(t.replace("?", ""));
      moves.push({ san: m.san, color: m.color, before, after: chess.fen() });
    } catch {
      problems.push(`${where}: ${t} is not legal after ${moves.map((m) => m.san).join(" ")}`);
      break;
    }
  }
  return { moves, bad };
}

const topics = new Map(readFileSync(`${DIR}/topics.txt`, "utf8").trim().split("\n").map((l) => l.trim().split("|")).map(([slug, name, side, moves]) => [slug, { slug, name, side, moves: moves.split(" ") }]));
const shared = new Map();
const guides = [];
for (const f of readdirSync(DIR).filter((f) => /^\d.*\.txt$/.test(f)).sort()) {
  let g;
  for (const raw of readFileSync(`${DIR}/${f}`, "utf8").split("\n")) {
    const l = raw.trim();
    if (!l || l[0] === "#") continue;
    if (l[0] === "@") {
      const [slug, eco, from, style] = l.slice(1).split(" ");
      g = { ...topics.get(slug), eco, from: +from, style, lessons: [], traps: [] };
      if (!g.slug) problems.push(`${slug} is not in topics.txt`);
      guides.push(g);
      continue;
    }
    const [, tag, rest] = /^(~|[A-Z]:)\s*(.*)$/.exec(l) ?? [];
    const two = () => rest.split(/ :: /);
    const items = () => rest.split(" | ").map((s) => s.trim());
    if (tag === "~") g.overview = rest;
    else if (tag === "S:") g.structure = rest;
    else if (tag === "W:") g.white = items();
    else if (tag === "B:") g.black = items();
    else if (tag === "M:") g.mistakes = items();
    else if (tag === "N:") {
      const { moves } = parse(two()[0], f);
      const m = moves.at(-1);
      shared.set(key(m.before) + m.san, two()[1]);
    } else if (tag === "L:" || tag === "T:") {
      const [name, line] = two();
      (tag === "L:" ? g.lessons : g.traps).push({ name, ...parse(line, `${g.slug} / ${name}`) });
    } else problems.push(`${f}: can't read "${l.slice(0, 40)}"`);
  }
}
for (const g of guides) for (const l of g.lessons) for (const m of l.moves) if (m.note) shared.set(key(m.before) + m.san, shared.get(key(m.before) + m.san) ?? m.note);
for (const g of guides) {
  const start = parse(g.moves.join(" "), g.slug).moves.at(-1).after;
  for (const l of g.lessons) {
    for (const m of l.moves) {
      m.note ??= shared.get(key(m.before) + m.san);
      if (m.color === g.side && !m.note) problems.push(`${g.slug} / ${l.name}: no reason for ${m.san}`);
    }
    if (!l.moves.some((m) => key(m.after) === key(start)) && l === g.lessons[0]) problems.push(`${g.slug} / ${l.name}: never reaches the opening`);
  }
  for (const t of g.traps) if (t.bad < 0) problems.push(`${g.slug} / ${t.name}: no mistake marked`);
}
for (const t of topics.keys()) if (!guides.some((g) => g.slug === t)) problems.push(`${t}: no guide`);

if (process.argv.includes("--engine")) {
  const jobs = new Map();
  const want = (fen) => jobs.set(key(fen), fen);
  for (const g of guides) for (const l of [...g.lessons, ...g.traps]) for (const m of l.moves) (want(m.before), want(m.after));
  let queue = [...jobs.values()];
  const evals = new Map();
  let ms = Number(process.argv[process.argv.indexOf("--engine") + 1]) || 250;
  const worker = () =>
    new Promise((done) => {
      const p = spawn("node", ["node_modules/stockfish/scripts/cli.js"], { stdio: ["pipe", "pipe", "ignore"] });
      let buf = "";
      let fen;
      let cp = 0;
      let pv = "";
      const next = () => {
        fen = queue.pop();
        if (!fen) return (p.kill(), done());
        const c = new Chess(fen);
        if (c.isCheckmate()) return (evals.set(key(fen), { cp: c.turn() === "w" ? -9999 : 9999, best: "" }), next());
        p.stdin.write(`position fen ${fen}\ngo movetime ${ms}\n`);
      };
      p.stdout.on("data", (d) => {
        buf += d;
        const ls = buf.split("\n");
        buf = ls.pop();
        for (const l of ls) {
          const m = /score (cp|mate) (-?\d+).* pv (\S+)/.exec(l);
          if (m) ((cp = m[1] === "cp" ? +m[2] : Math.sign(+m[2]) * (9999 - Math.abs(+m[2]))), (pv = m[3]));
          if (l.startsWith("bestmove")) {
            evals.set(key(fen), { cp: fen.split(" ")[1] === "w" ? cp : -cp, best: pv });
            next();
          }
        }
      });
      next();
    });
  const analyse = () => Promise.all(Array.from({ length: Math.max(2, Math.min(6, cpus().length - 2)) }, worker));
  await analyse();
  const best = (m) => {
    try {
      const u = evals.get(key(m.before)).best;
      return new Chess(m.before).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;
    } catch {
      return "?";
    }
  };
  const review = () => {
  const found = [];
  const flag = (text, ...fens) => found.push({ text, fens });
  for (const g of guides) {
    for (const [kind, list] of [["lesson", g.lessons], ["trap", g.traps]])
      for (const l of list) {
        l.moves.forEach((m, i) => {
          const a = evals.get(key(m.before)).cp;
          const b = evals.get(key(m.after)).cp;
          m.loss = m.color === "w" ? a - b : b - a;
          const limit = kind === "lesson" ? (m.color === g.side ? 65 : 90) : i > l.bad ? 90 : 1e9;
          if (kind === "trap" && i === l.bad && m.loss < 65) flag(`TRAP ${g.slug} / ${l.name}: ${m.san}? only loses ${m.loss}`, m.before, m.after);
          if (kind === "trap" && i > l.bad && m.color === l.moves[l.bad].color) return;
          // When the engine would play the move itself, the swing is only its search getting deeper.
          if (i !== l.bad && !NAMED.has(`${g.slug} ${Math.floor(i / 2) + 1}${i % 2 ? "..." : "."}${m.san}`) && best(m) !== m.san && m.loss >= limit && i >= g.moves.length) flag(`${kind.toUpperCase()} ${g.slug} / ${l.name}: ${Math.floor(i / 2) + 1}${i % 2 ? "..." : "."}${m.san} loses ${m.loss} (best ${best(m)}, now ${b})`, m.before, m.after);
        });
        const end = evals.get(key(l.moves.at(-1).after)).cp;
        l.end = end;
        if (kind === "trap" && l.bad >= 0) {
          const win = l.moves[l.bad].color === "w" ? -end : end;
          if (win < 100) flag(`TRAP ${g.slug} / ${l.name}: ends at only ${win}`, l.moves.at(-1).after);
        }
      }
  }
  return found;
  };
  // A short search is noisy, so everything it flags gets a second, ten times longer look.
  const doubts = review();
  queue = [...new Map(doubts.flatMap((d) => d.fens).map((f) => [key(f), f])).values()];
  ms *= 10;
  await analyse();
  for (const d of review()) if (doubts.some((x) => x.fens.some((f) => d.fens.includes(f)))) problems.push(d.text);
  const stats = JSON.parse(readFileSync("public/data/stats.json", "utf8"));
  for (const g of guides)
    for (const l of g.lessons)
      l.moves.forEach((m, i) => {
        if (i > 13) return;
        const at = ["masters", "club"].map((k) => stats[k].pos[key(m.before)]).filter(Boolean);
        if (at.length && !at.some((s) => s.split(" ").includes(m.san))) problems.push(`RARE ${g.slug} / ${l.name}: ${Math.floor(i / 2) + 1}${i % 2 ? "..." : "."}${m.san}`);
      });
}

if (problems.length) {
  console.log(problems.join("\n"));
  console.log(`${problems.length} problems`);
}
console.log(guides.length, "openings,", guides.reduce((n, g) => n + g.lessons.length, 0), "lessons,", guides.reduce((n, g) => n + g.traps.length, 0), "traps");
const hard = problems.filter((p) => !/^(RARE)/.test(p));
if (hard.length) process.exit(1);

const links = JSON.parse(readFileSync(`${DIR}/links.json`, "utf8"));
const extra = existsSync(`${DIR}/extra.json`) ? JSON.parse(readFileSync(`${DIR}/extra.json`, "utf8")) : {};
mkdirSync("public/data/guides", { recursive: true });
const line = (l) => ({ name: l.name, moves: l.moves.map((m) => m.san), notes: l.moves.map((m) => m.note ?? "") });
for (const g of guides) {
  const out = {
    slug: g.slug, name: g.name, eco: g.eco, side: g.side, from: g.from, style: g.style, moves: g.moves,
    overview: g.overview, structure: g.structure, white: g.white, black: g.black, mistakes: g.mistakes,
    lessons: g.lessons.map(line),
    traps: g.traps.map((t) => ({ name: t.name, moves: t.moves.map((m) => m.san), bad: t.bad, idea: t.moves.at(-1).note ?? "" })),
    ...extra[g.slug],
    ...links[g.slug],
  };
  writeFileSync(`public/data/guides/${g.slug}.json`, JSON.stringify(out));
}
writeFileSync(
  "src/lib/data/opening-index.json",
  JSON.stringify(guides.map((g) => ({ slug: g.slug, name: g.name, eco: g.eco, side: g.side, from: g.from, style: g.style, moves: g.moves.join(" "), lessons: g.lessons.length, traps: g.traps.length, game: Boolean(extra[g.slug]?.game), overview: g.overview })), null, 0),
);
