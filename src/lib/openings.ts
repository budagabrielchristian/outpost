"use client";

import { Chess } from "chess.js";

/** Opening names from the Lichess chess-openings dataset (CC0). */

export type OpeningLine = { eco: string; name: string; moves: string[] };
export type Continuation = { san: string; lines: number; name?: string };

type Book = {
  lines: OpeningLine[];
  /** Position key → the opening named exactly at that position. */
  named: Map<string, { eco: string; name: string }>;
  /** Position key → moves played from it in the dataset. */
  next: Map<string, Map<string, { lines: number; name?: string }>>;
};

let bookPromise: Promise<Book> | null = null;

/** FEN without the move counters, so transpositions match. */
export function positionKey(fen: string) {
  return fen.split(" ").slice(0, 4).join(" ");
}

export function loadBook(): Promise<Book> {
  if (!bookPromise) {
    bookPromise = fetch("/data/openings.json")
      .then((r) => r.json() as Promise<[string, string, string][]>)
      .then((rows) => {
        const lines: OpeningLine[] = rows.map(([eco, name, moves]) => ({ eco, name, moves: moves.split(" ") }));
        const named = new Map<string, { eco: string; name: string }>();
        const next = new Map<string, Map<string, { lines: number; name?: string }>>();
        for (const line of lines) {
          const chess = new Chess();
          for (let i = 0; i < line.moves.length; i++) {
            const key = positionKey(chess.fen());
            const san = line.moves[i];
            chess.move(san);
            let m = next.get(key);
            if (!m) next.set(key, (m = new Map()));
            const entry = m.get(san) ?? { lines: 0 };
            entry.lines++;
            m.set(san, entry);
          }
          const endKey = positionKey(chess.fen());
          const existing = named.get(endKey);
          // Prefer the shorter (more general) name when two lines reach the same position.
          if (!existing || line.name.length < existing.name.length) named.set(endKey, { eco: line.eco, name: line.name });
        }
        // Label each continuation with the name of the position it reaches, if any.
        for (const [key, moves] of next) {
          const chess = new Chess(key + " 0 1");
          for (const [san, entry] of moves) {
            const c = new Chess(chess.fen());
            c.move(san);
            entry.name = named.get(positionKey(c.fen()))?.name;
          }
        }
        return { lines, named, next };
      });
  }
  return bookPromise;
}

/** The deepest named opening along a sequence of positions (FENs after each move, oldest first). */
export function openingFor(book: Book, fens: string[]): { eco: string; name: string } | null {
  for (let i = fens.length - 1; i >= 0; i--) {
    const hit = book.named.get(positionKey(fens[i]));
    if (hit) return hit;
  }
  return null;
}

export function continuations(book: Book, fen: string): Continuation[] {
  const m = book.next.get(positionKey(fen));
  if (!m) return [];
  return [...m.entries()].map(([san, v]) => ({ san, ...v })).sort((a, b) => b.lines - a.lines);
}

export function isBookPosition(book: Book, fen: string) {
  const key = positionKey(fen);
  return book.named.has(key) || book.next.has(key);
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
