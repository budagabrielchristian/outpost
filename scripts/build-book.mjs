/**
 * Works out the opening book once, so browsers don't replay 3,800 lines on every visit.
 * Run after changing public/data/openings.json:  node scripts/build-book.mjs
 *
 * public/data/book.json:
 *   lines: [eco, name, moves]
 *   pos:   { "<position>": [line that names it, or -1, "san count line san count line ..."] }
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";

const rows = JSON.parse(readFileSync("public/data/openings.json", "utf8"));
const key = (fen) => fen.split(" ").slice(0, 4).join(" ");
const named = new Map();
const next = new Map();
rows.forEach(([, name, moves], n) => {
  const chess = new Chess();
  for (const san of moves.split(" ")) {
    const from = key(chess.fen());
    chess.move(san);
    if (!next.has(from)) next.set(from, new Map());
    const e = next.get(from).get(san) ?? { lines: 0, to: key(chess.fen()) };
    e.lines++;
    next.get(from).set(san, e);
  }
  const end = key(chess.fen());
  // Prefer the shorter (more general) name when two lines reach the same position.
  if (!named.has(end) || name.length < rows[named.get(end)][1].length) named.set(end, n);
});
const pos = {};
for (const k of new Set([...next.keys(), ...named.keys()]))
  pos[k] = [named.get(k) ?? -1, [...(next.get(k) ?? [])].map(([san, e]) => `${san} ${e.lines} ${named.get(e.to) ?? -1}`).join(" ")];
writeFileSync("public/data/book.json", JSON.stringify({ lines: rows, pos }));
console.log(`${rows.length} lines, ${Object.keys(pos).length} positions`);
