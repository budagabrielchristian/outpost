import { Chess } from "chess.js";

/** Read a PGN tag, e.g. tag(pgn, "White"). */
function tag(pgn: string, name: string) {
  return pgn.match(new RegExp(`\\[${name} "([^"]*)"\\]`))?.[1] ?? "";
}

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

/** "2026-12-22-edi-vs-ana.pgn" from the game's own tags. */
export function pgnFileName(pgn: string) {
  const date = tag(pgn, "Date").replace(/\./g, "-").replace(/\?/g, "");
  const players = [tag(pgn, "White"), tag(pgn, "Black")].filter(Boolean).map(slug);
  const name = [date, players.join("-vs-")].filter(Boolean).join("-");
  return `${name || "boardside-game"}.pgn`;
}

/** Tags worth keeping; the rest (clocks, links, time zones, site extras) is noise. */
const KEEP = ["Event", "Site", "Date", "Round", "White", "Black", "Result", "WhiteElo", "BlackElo", "TimeControl", "Termination", "ECO", "Opening", "SetUp", "FEN"];

/** The game without clock comments, other comments or extra tags. Unreadable PGNs come back as they were. */
export function cleanPgn(pgn: string) {
  try {
    const src = new Chess();
    src.loadPgn(pgn);
    const headers = src.getHeaders();
    const out = new Chess(headers.FEN || undefined);
    for (const m of src.history()) out.move(m);
    for (const key of KEEP) {
      const v = headers[key];
      if (v && v !== "?" && v !== "-" && v !== "????.??.??") out.setHeader(key, v);
    }
    return out.pgn({ maxWidth: 80 });
  } catch {
    return pgn.trim();
  }
}

/** Several games in one file: PGN keeps them apart with a blank line. */
export function joinPgns(pgns: string[]) {
  return pgns.map((p) => cleanPgn(p)).filter(Boolean).join("\n\n") + "\n";
}

export function downloadPgn(fileName: string, pgn: string) {
  const url = URL.createObjectURL(new Blob([pgn.trim() + "\n"], { type: "application/x-chess-pgn" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
