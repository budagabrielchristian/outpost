"use client";

/** Opening names from the Lichess chess-openings dataset (CC0). */

export type OpeningLine = { eco: string; name: string; moves: string[] };
export type Continuation = { san: string; lines: number; name?: string };

type Book = {
  lines: OpeningLine[];
  /** Position key → [line that names this position or -1, moves played from it as "san count line ..."]. */
  pos: Record<string, [number, string]>;
};

let bookPromise: Promise<Book> | null = null;

/** FEN without the move counters, so transpositions match. */
export function positionKey(fen: string) {
  return fen.split(" ").slice(0, 4).join(" ");
}

/** The index is worked out ahead of time by scripts/build-book.mjs; replaying it here froze the page for seconds. */
export function loadBook(): Promise<Book> {
  bookPromise ??= fetch("/data/book.json")
    .then((r) => r.json() as Promise<{ lines: [string, string, string][]; pos: Book["pos"] }>)
    .then(({ lines, pos }) => ({ lines: lines.map(([eco, name, moves]) => ({ eco, name, moves: moves.split(" ") })), pos }))
    .catch((e) => {
      bookPromise = null; // Try again next time instead of remembering the failure.
      throw e;
    });
  return bookPromise;
}

/** The deepest named opening along a sequence of positions (FENs after each move, oldest first). */
export function openingFor(book: Book, fens: string[]): { eco: string; name: string } | null {
  for (let i = fens.length - 1; i >= 0; i--) {
    const line = book.lines[book.pos[positionKey(fens[i])]?.[0] ?? -1];
    if (line) return { eco: line.eco, name: line.name };
  }
  return null;
}

export function continuations(book: Book, fen: string): Continuation[] {
  const moves = book.pos[positionKey(fen)]?.[1];
  if (!moves) return [];
  const parts = moves.split(" ");
  const out: Continuation[] = [];
  for (let i = 0; i < parts.length; i += 3) out.push({ san: parts[i], lines: Number(parts[i + 1]), name: book.lines[Number(parts[i + 2])]?.name });
  return out.sort((a, b) => b.lines - a.lines);
}

export function isBookPosition(book: Book, fen: string) {
  return positionKey(fen) in book.pos;
}

export function searchOpenings(book: Book, query: string, limit = 30): OpeningLine[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  return book.lines
    .filter((l) => {
      const hay = `${l.eco} ${l.name}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => a.moves.length - b.moves.length)
    .slice(0, limit);
}
