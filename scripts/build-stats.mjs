/**
 * Counts what people really play in the opening, from Lichess's public game files.
 *   node scripts/build-stats.mjs <folder with club.pgn.zst and lichess_db_broadcast_*.pgn.zst>
 *
 * Club:    rated blitz, rapid and classical games, both players 1000 to 1800 (CC0).
 * Masters: tournament games from Lichess broadcasts, both players 2300 or higher (CC BY-SA 4.0).
 *
 * public/data/stats.json:
 *   { club: { games, pos }, masters: { games, pos } }
 *   pos: { "<position>": "san games white% draw% ..." }
 */
import { openSync, readSync, closeSync, readdirSync, writeFileSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";
import { join } from "node:path";
import { Chess } from "chess.js";

const dir = process.argv[2];
const PLIES = 24;
const key = (fen) => fen.split(" ").slice(0, 4).join(" ");

/**
 * Lichess packs its files in blocks: a 12-byte header holding the size of the next block, then the block.
 * The club file is only the first part of a much bigger one, so its last block is cut off and skipped.
 */
function* lines(file) {
  const fd = openSync(file, "r");
  const head = Buffer.alloc(12);
  const text = new TextDecoder();
  let tail = "";
  while (readSync(fd, head, 0, 12, null) === 12) {
    if (head.readUInt32LE(0) !== 0x184d2a50) throw new Error(`Unexpected block in ${file}`);
    const block = Buffer.alloc(head.readUInt32LE(8));
    if (readSync(fd, block, 0, block.length, null) < block.length) break;
    const raw = zstdDecompressSync(block);
    for (let i = 0; i < raw.length; i += 1 << 24) {
      const part = (tail + text.decode(raw.subarray(i, i + (1 << 24)), { stream: true })).split("\n");
      tail = part.pop();
      yield* part;
    }
  }
  closeSync(fd);
}

function read(file, keep, out) {
  let h = {};
  for (const line of lines(file)) {
      if (line[0] === "[") {
        const m = /^\[(\w+) "(.*)"\]$/.exec(line);
        if (m) h[m[1]] = m[2];
      } else if (line) {
        const r = { "1-0": "w", "0-1": "b", "1/2-1/2": "d" }[h.Result];
        if (r && !h.FEN && (!h.Variant || h.Variant === "Standard") && keep(h)) {
          const moves = line
            .slice(0, 4000)
            .replace(/\{[^}]*\}?/g, " ")
            .replace(/\([^)]*\)/g, " ")
            .split(/\s+/)
            .filter((t) => /^[a-hKQRBNO]/.test(t))
            .slice(0, PLIES)
            .map((t) => t.replace(/[?!]+$/, ""));
          if (moves.length >= 6) out.push(moves.join(" ") + "|" + r);
        }
        h = {};
      }
    }
}

/** Sorted games put equal starts side by side, so only starts that were played often are ever replayed. */
function count(games, min, minMove) {
  games.sort();
  const split = games.map((g) => g.slice(0, -2).split(" "));
  const res = games.map((g) => g.at(-1));
  const pos = new Map();
  const chess = new Chess();
  const walk = (lo, hi, ply) => {
    if (hi - lo < min / 4 || ply >= PLIES) return;
    const k = key(chess.fen());
    if (!pos.has(k)) pos.set(k, new Map());
    const at = pos.get(k);
    for (let i = lo; i < hi; ) {
      const san = split[i][ply];
      let j = i;
      let w = 0;
      let d = 0;
      while (j < hi && split[j][ply] === san) {
        if (res[j] === "w") w++;
        else if (res[j] === "d") d++;
        j++;
      }
      if (san) {
        const e = at.get(san) ?? [0, 0, 0];
        e[0] += j - i;
        e[1] += w;
        e[2] += d;
        at.set(san, e);
        if (j - i >= min / 4) {
          let ok = true;
          try {
            chess.move(san);
          } catch {
            ok = false;
          }
          if (ok) {
            walk(i, j, ply + 1);
            chess.undo();
          } else at.delete(san);
        }
      }
      i = j;
    }
  };
  walk(0, games.length, 0);
  const out = {};
  for (const [k, moves] of pos) {
    const total = [...moves.values()].reduce((n, e) => n + e[0], 0);
    if (total < min) continue;
    const top = [...moves].filter(([, e]) => e[0] >= minMove && e[0] / total >= 0.01).sort((a, b) => b[1][0] - a[1][0]).slice(0, 8);
    if (top.length) out[k] = top.map(([san, [n, w, d]]) => `${san} ${n} ${Math.round((100 * w) / n)} ${Math.round((100 * d) / n)}`).join(" ");
  }
  return { games: games.length, pos: out };
}

const elo = (h, lo, hi) => [h.WhiteElo, h.BlackElo].every((e) => +e >= lo && +e < hi);
const club = [];
const masters = [];
read(join(dir, "club.pgn.zst"), (h) => /Rated (Blitz|Rapid|Classical)/i.test(h.Event ?? "") && elo(h, 1000, 1801), club);
for (const f of readdirSync(dir).filter((f) => /^lichess_db_broadcast_.*zst$/.test(f))) read(join(dir, f), (h) => elo(h, 2300, 3000), masters);
const stats = { club: count(club, 150, 10), masters: count(masters, 20, 3) };
const json = JSON.stringify(stats);
writeFileSync("public/data/stats.json", json);
for (const k of ["club", "masters"]) console.log(k, stats[k].games, "games,", Object.keys(stats[k].pos).length, "positions");
console.log(Math.round(json.length / 1024), "KB");
