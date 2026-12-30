/**
 * Checks content/learn/chapters.mjs and writes public/data/learn.json and src/lib/learn-index.ts.
 *   node scripts/build-learn.mjs           checks every position and move
 *   node scripts/build-learn.mjs --engine  also compares each answer with Stockfish
 */
import { readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { Chess } from "chess.js";
import { CHAPTERS } from "../content/learn/chapters.mjs";

const problems = [];
const puzzles = JSON.parse(readFileSync("public/data/puzzles.json", "utf8")).map(([id, fen, moves, rating, themes]) => ({ id, fen, moves: moves.split(" "), rating, themes: themes.split(" ") }));
const full = (fen) => (fen.includes(" ") ? fen : `${fen} w - - 0 1`);
const uci = (m) => m.from + m.to + (m.promotion ?? "");
const examples = new Set();
const checks = [];

/** Fewest moves for one white piece to take every pawn, with Black standing still. */
function fewest(fen) {
  const goal = (c) => !/p/.test(c.fen().split(" ")[0]);
  const from = new Chess(fen).board().flat().find((p) => p && p.color === "w" && p.type !== "k").square;
  let level = [{ fen, at: from }];
  const seen = new Set([fen.split(" ")[0]]);
  for (let n = 1; n < 9; n++) {
    const next = [];
    for (const s of level) {
      for (const m of new Chess(s.fen).moves({ verbose: true })) {
        if (m.from !== s.at || m.captured === "k") continue;
        const c = new Chess(m.after);
        if (goal(c)) return n;
        if (c.inCheck()) continue;
        const f = m.after.replace(/ b (\S+) \S+/, " w $1 -");
        const k = f.split(" ")[0];
        if (!seen.has(k)) (seen.add(k), next.push({ fen: f, at: m.to }));
      }
    }
    level = next;
  }
  return null;
}

function step(raw, where, chapter, nextElo) {
  const s = { ...raw };
  try {
    if (s.t === "puzzles") {
      const pool = puzzles.filter((p) => p.themes.some((t) => s.themes.includes(t)));
      const lo = chapter.elo, hi = Math.max(nextElo, 700) + 250;
      const near = pool.filter((p) => p.rating >= lo - 150 && p.rating <= hi).length;
      if (near < s.n + 2) problems.push(`${where}: only ${near} puzzles for ${s.themes} near ${lo}-${hi}`);
      return s;
    }
    if (s.example) {
      const target = Math.max(chapter.elo, 600) + 50;
      const p = puzzles.filter((x) => x.themes.includes(s.example) && (s.example === "veryLong" || x.moves.length <= 6) && !examples.has(x.id)).sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target))[0];
      examples.add(p.id);
      const c = new Chess(p.fen);
      const mv = (u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      const setup = mv(p.moves[0]);
      const fen = c.fen();
      const first = mv(p.moves[1]);
      return { t: "say", text: s.text, fen, last: uci(setup), arrows: [uci(first)], note: `From a real game: here the move is ${first.san}.` };
    }
    s.fen = full(s.fen);
    const c = new Chess(s.fen);
    const other = s.fen.split(" ").map((x, i) => (i === 1 ? (x === "w" ? "b" : "w") : i === 3 ? "-" : x)).join(" ");
    if (new Chess(other).inCheck()) problems.push(`${where}: the side not to move is in check`);
    if (s.arrows) s.arrows = s.arrows.split(" ");
    if (s.t === "move") {
      const answers = s.moves.map((san) => {
        const m = new Chess(s.fen).move(san);
        if (m.san !== san) problems.push(`${where}: ${san} should be written ${m.san}`);
        return m;
      });
      s.moves = answers.map(uci);
      checks.push({ where, fen: s.fen, answers: answers.map((m) => m.san), only: !!s.only, step: s });
      delete s.only;
    }
    if (s.t === "line") {
      const sans = s.line.split(" ");
      s.line = sans.map((san, i) => {
        if (i % 2 === 0) checks.push({ where: `${where} ${san}`, fen: c.fen(), answers: [san], only: true });
        const m = c.move(san);
        if (m.san !== san) problems.push(`${where}: ${san} should be written ${m.san}`);
        return uci(m);
      });
      if (sans.length % 2 === 0) problems.push(`${where}: the line must end with the player's move`);
    }
    if (s.t === "collect") {
      s.best = fewest(s.fen);
      if (!s.best) problems.push(`${where}: can't be done`);
    }
    if (s.t === "pick" && !s.options[s.answer]) problems.push(`${where}: no answer`);
    if (/[—–]/.test(JSON.stringify(s))) problems.push(`${where}: dash in the text`);
  } catch (e) {
    problems.push(`${where}: ${e.message}`);
  }
  return s;
}

const out = CHAPTERS.map((ch, i) => ({
  ...ch,
  lessons: ch.lessons.map((l) => {
    const steps = l.steps.map((s, n) => step(s, `${ch.id}/${l.id}#${n + 1}`, ch, CHAPTERS[i + 1]?.elo ?? 2000));
    // Text is shown from White's side, unless the player is about to play as Black.
    for (const [n, s] of steps.entries()) {
      const shown = s.last ? s : steps[n + 1];
      if (s.t === "say" && shown?.t !== "pick" && shown?.fen?.split(" ")[1] === "b") s.black = true;
    }
    return { ...l, steps };
  }),
}));
const ids = out.flatMap((c) => c.lessons.map((l) => l.id));
if (new Set(ids).size !== ids.length) problems.push("two lessons share an id");

if (process.argv.includes("--engine")) {
  const queue = [...checks];
  const run = () =>
    new Promise((done) => {
      const p = spawn("node", ["node_modules/stockfish/scripts/cli.js"], { stdio: ["pipe", "pipe", "ignore"] });
      let buf = "", job, lines = {};
      const next = () => {
        job = queue.pop();
        if (!job) return (p.kill(), done());
        lines = {};
        p.stdin.write(`setoption name MultiPV value 12\nposition fen ${job.fen}\ngo movetime 900\n`);
      };
      p.stdout.on("data", (d) => {
        buf += d;
        const ls = buf.split("\n");
        buf = ls.pop();
        for (const l of ls) {
          const m = /multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(l);
          if (m) lines[m[1]] = { cp: m[2] === "cp" ? +m[3] : Math.sign(+m[3]) * (9999 - Math.abs(+m[3])), u: m[4] };
          if (!l.startsWith("bestmove")) continue;
          const all = Object.values(lines).map((x) => ({ cp: x.cp, u: x.u, san: new Chess(job.fen).move({ from: x.u.slice(0, 2), to: x.u.slice(2, 4), promotion: x.u[4] }).san }));
          const best = Math.max(...all.map((x) => x.cp));
          const mine = all.filter((x) => job.answers.includes(x.san));
          // Won stays won: far ahead, a small difference doesn't matter.
          const ok = (x) => best - x.cp <= 40 || (best > 9000 ? x.cp === best : best > 500 && x.cp > best * 0.7);
          for (const a of job.answers) if (!mine.some((x) => x.san === a && ok(x))) console.log(`CHECK ${job.where}: ${a} is ${mine.find((x) => x.san === a)?.cp ?? "not in the top 12"}, best is ${all.map((x) => `${x.san} ${x.cp}`).slice(0, 4).join(", ")}`);
          if (!job.only) console.log(`${job.where}: also good ${all.filter((x) => ok(x) && !job.answers.includes(x.san)).map((x) => x.san).join(" ") || "nothing"}`);
          next();
        }
      });
      next();
    });
  await Promise.all([run(), run(), run(), run()]);
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
writeFileSync("public/data/learn.json", JSON.stringify(Object.fromEntries(out.flatMap((c) => c.lessons.map((l) => [l.id, l.steps])))));
const index = out.map((c) => ({ id: c.id, title: c.title, elo: c.elo, about: c.about, lessons: c.lessons.map((l) => ({ id: l.id, title: l.title })) }));
writeFileSync("src/lib/learn-index.ts", `// Written by scripts/build-learn.mjs. Change content/learn/chapters.mjs instead.\nexport type Chapter = { id: string; title: string; elo: number; about: string; lessons: { id: string; title: string }[] };\n\nexport const CHAPTERS: Chapter[] = ${JSON.stringify(index, null, 2)};\n`);
console.log(`${out.length} chapters, ${ids.length} lessons, ${checks.length} moves checked`);
