/**
 * Checks the model games and adds them to content/openings/extra.json with the turning point found by Stockfish.
 *   node scripts/build-games.mjs <picked.json from the Lichess masters explorer>
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { Chess } from "chess.js";

const picked = JSON.parse(readFileSync(process.argv[2], "utf8"));
const FILE = "content/openings/extra.json";
const extra = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {};
const rows = readFileSync("content/openings/games.txt", "utf8").trim().split("\n").map((l) => l.trim().split("|"));
const FIRST = { "Carlsen": "Magnus Carlsen" };
const name = (n) => {
  const [last, first = ""] = n.split(",").map((s) => s.trim());
  return FIRST[last] ?? (first ? `${first.replace(/\.+$/, ".").replace(/^(\w)$/, "$1.")} ${last}` : last);
};
const bad = [];
const queue = rows.slice();
async function worker() {
  const p = spawn("node", ["node_modules/stockfish/scripts/cli.js"], { stdio: ["pipe", "pipe", "ignore"] });
  let buf = "";
  let cb;
  p.stdout.on("data", (d) => {
    buf += d;
    const ls = buf.split("\n");
    buf = ls.pop();
    ls.forEach((l) => cb?.(l));
  });
  const ev = (fen) =>
    new Promise((r) => {
      let cp = 0;
      let pv = "";
      cb = (l) => {
        const m = /score (cp|mate) (-?\d+).* pv (\S+)/.exec(l);
        if (m) ((cp = m[1] === "cp" ? +m[2] : Math.sign(+m[2]) * 2000), (pv = m[3]));
        if (l.startsWith("bestmove")) r({ cp: Math.max(-1000, Math.min(1000, fen.split(" ")[1] === "w" ? cp : -cp)), pv });
      };
      p.stdin.write(`position fen ${fen}\ngo movetime 70\n`);
    });
  for (let row; (row = queue.shift()); ) {
    const [slug, about, ...notes] = row;
    const g = picked[slug];
    if (!g) {
      bad.push(`${slug}: no game`);
      continue;
    }
    const c = new Chess();
    const evs = [await ev(c.fen())];
    const fens = [c.fen()];
    for (const m of g.m) {
      c.move(m);
      fens.push(c.fen());
      evs.push(c.isGameOver() ? { cp: c.isCheckmate() ? (c.turn() === "w" ? -1000 : 1000) : 0, pv: "" } : await ev(c.fen()));
    }
    const out = {};
    for (const n of notes) {
      const [, no, dots, san, text] = /^(\d+)(\.\.\.|\.)([^:]+):(.*)$/.exec(n) ?? [];
      const ply = (no - 1) * 2 + (dots === "..." ? 1 : 0);
      if (g.m[ply] !== san) bad.push(`${slug}: ${no}${dots}${san} is really ${g.m[ply]}`);
      out[ply] = text;
    }
    // The loser's move that gave away the most, judged by winning chances rather than pawns.
    const win = (cp) => 1 / (1 + Math.exp(-0.00368 * cp));
    const loser = g.h.Result === "1-0" ? 1 : 0;
    let turn = null;
    g.m.forEach((san, i) => {
      if (i % 2 !== loser || i < 8) return;
      const drop = (loser ? 1 : -1) * (win(evs[i + 1].cp) - win(evs[i].cp));
      if (drop > (turn?.drop ?? 0.12)) {
        const u = evs[i].pv;
        const best = new Chess(fens[i]).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;
        if (best !== san) turn = { ply: i, best, drop };
      }
    });
    if (turn) out[turn.ply] = `${out[turn.ply] ? out[turn.ply] + " " : ""}The turning point. Stockfish prefers ${turn.best} here.`;
    extra[slug] = { ...extra[slug], game: { id: g.id, white: name(g.h.White), black: name(g.h.Black), year: +g.h.Date.slice(0, 4), result: g.h.Result, moves: g.m, about, notes: out } };
    console.log(slug, evs[notes.length && 0].cp, notes.map((n) => { const m = /^(\d+)(\.+)/.exec(n); const p = (m[1] - 1) * 2 + (m[2].length > 1 ? 1 : 0); return `${n.split(":")[0]} ${evs[p].cp}>${evs[p + 1].cp}`; }).join("; "), "| turn", turn ? `${Math.floor(turn.ply / 2) + 1}${turn.ply % 2 ? "..." : "."}${g.m[turn.ply]} (${turn.best})` : "none");
  }
  p.kill();
}
await Promise.all(Array.from({ length: 6 }, worker));
writeFileSync(FILE, JSON.stringify(extra, null, 1));
console.log(bad.join("\n") || "all move references right");
