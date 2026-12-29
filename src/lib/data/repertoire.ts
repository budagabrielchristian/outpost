"use client";

import { useSynced } from "./synced";

export type RepLine = { id: string; moves: string[]; name?: string; addedAt: string; fromCoach?: boolean };
export type Repertoire = { id: string; name: string; color: "w" | "b"; lines: RepLine[] };
export type Srs = { due: number; interval: number; ease: number; reps: number; lapses: number };

const DAY = 86_400_000;

export function useRepertoires() {
  return useSynced<Repertoire[]>("repertoires", []);
}

export function useSrs() {
  return useSynced<Record<string, Srs>>("srs", {});
}

/** Lessons and traps played without a slip, by opening. */
export type LessonLog = Record<string, string[]>;
export function useLessonLog() {
  return useSynced<LessonLog>("openingLessons", {});
}

export function newId() {
  return crypto.randomUUID();
}

/** Spaced repetition (SM-2 style). A clean run grows the interval; a mistake resets it. */
export function schedule(prev: Srs | undefined, mistakes: number, now = Date.now()): Srs {
  const s = prev ?? { due: now, interval: 0, ease: 2.5, reps: 0, lapses: 0 };
  if (mistakes === 0) {
    const reps = s.reps + 1;
    const interval = reps === 1 ? 1 : reps === 2 ? 3 : Math.round(s.interval * s.ease);
    return { due: now + interval * DAY, interval, ease: Math.min(3, s.ease + 0.1), reps, lapses: s.lapses };
  }
  return { due: now + 10 * 60_000, interval: 0, ease: Math.max(1.3, s.ease - 0.2), reps: 0, lapses: s.lapses + 1 };
}

export function isDue(s: Srs | undefined, now = Date.now()) {
  return !s || s.due <= now;
}

/** Adds a line unless the repertoire already contains it (or a longer line starting with it). */
export function addLine(rep: Repertoire, moves: string[], name?: string, fromCoach = false): Repertoire {
  const key = moves.join(" ");
  if (rep.lines.some((l) => l.moves.join(" ").startsWith(key))) return rep;
  // Replace shorter lines this one extends.
  const lines = rep.lines.filter((l) => !key.startsWith(l.moves.join(" ") + " "));
  return { ...rep, lines: [...lines, { id: newId(), moves, name, addedAt: new Date().toISOString(), fromCoach }] };
}

/** Adds lines to the first repertoire of that colour, making one if there is none. */
export function addToColor(reps: Repertoire[], color: "w" | "b", lines: { moves: string[]; name: string }[]): Repertoire[] {
  const mine = reps.find((r) => r.color === color);
  const rep: Repertoire = mine ?? { id: newId(), name: color === "w" ? "My White repertoire" : "My Black repertoire", color, lines: [] };
  const full = lines.reduce((r, l) => addLine(r, l.moves, l.name), rep);
  return mine ? reps.map((r) => (r.id === mine.id ? full : r)) : [...reps, full];
}
