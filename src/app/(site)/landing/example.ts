import type { OpeningRow, PhaseRow, ThemeRow } from "@/lib/strengths";

/** Made-up numbers for the landing page, always labelled "Example student" there. */

const theme = (id: string, label: string, solved: number, tries: number): ThemeRow => ({ id, label, solved, tries, rate: solved / tries });
export const EXAMPLE_THEMES = [
  theme("rookEndgame", "Rook endgame", 4, 13),
  theme("deflection", "Deflection", 5, 12),
  theme("pin", "Pin", 13, 23),
  theme("backRankMate", "Back-rank mate", 12, 19),
  theme("fork", "Fork", 25, 34),
  theme("mateIn2", "Mate in 2", 22, 27),
];
export const EXAMPLE_USUAL = EXAMPLE_THEMES.reduce((a, t) => a + t.solved, 0) / EXAMPLE_THEMES.reduce((a, t) => a + t.tries, 0);

export const EXAMPLE_PHASES: PhaseRow[] = [
  { id: "opening", label: "Opening", moves: 164, accuracy: 88, errors: 9 },
  { id: "middlegame", label: "Middlegame", moves: 241, accuracy: 81, errors: 26 },
  { id: "endgame", label: "Endgame", moves: 118, accuracy: 67, errors: 31 },
];

const opening = (name: string, color: "w" | "b", win: number, draw: number, loss: number): OpeningRow => {
  const games = win + draw + loss;
  return { name, color, slot: null, win, draw, loss, games, score: (win + draw / 2) / games, moves: [] };
};
export const EXAMPLE_OPENINGS = [
  opening("Italian Game", "w", 7, 1, 3),
  opening("Sicilian Defense", "b", 2, 1, 6),
  opening("Queen's Gambit Declined", "b", 3, 1, 2),
];
