/** Openings we suggest: a short list a club player can learn, each with the kind of game it leads to. */

export type Slot = "white" | "e4" | "d4";
export type Style = "sharp" | "solid";

export type OpeningPick = {
  slot: Slot;
  style: Style;
  /** Bot rating from which it's worth the study time. */
  from: number;
  /** Name in the opening book, up to the colon. */
  name: string;
  /** What players call it, when the book's name says less. */
  label?: string;
  moves: string[];
  why: string;
};

export const SLOT_LABEL: Record<Slot, string> = { white: "With White", e4: "Against 1.e4", d4: "Against 1.d4" };

export const OPENING_PICKS: OpeningPick[] = [
  { slot: "white", style: "sharp", from: 0, name: "Italian Game", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4"], why: "Quick development and early pressure on f7." },
  { slot: "white", style: "sharp", from: 900, name: "Scotch Game", moves: ["e4", "e5", "Nf3", "Nc6", "d4"], why: "Opens the centre on move three, so your pieces get active fast." },
  { slot: "white", style: "sharp", from: 1100, name: "Vienna Game", moves: ["e4", "e5", "Nc3"], why: "Prepares f4 and an attack on the king with little theory." },
  { slot: "white", style: "solid", from: 0, name: "Queen's Pawn Game", label: "London System", moves: ["d4", "d5", "Bf4"], why: "The same safe setup against almost anything." },
  { slot: "white", style: "solid", from: 1000, name: "Queen's Gambit", moves: ["d4", "d5", "c4"], why: "Steady central pressure and clear plans in the middlegame." },
  { slot: "white", style: "solid", from: 1500, name: "English Opening", moves: ["c4"], why: "Slow manoeuvring that rewards planning over memory." },

  { slot: "e4", style: "sharp", from: 0, name: "Scandinavian Defense", moves: ["e4", "d5"], why: "You pick the opening on move one, with very little to memorise." },
  { slot: "e4", style: "sharp", from: 1300, name: "Sicilian Defense", moves: ["e4", "c5"], why: "Unbalanced from the start, with real winning chances for Black." },
  { slot: "e4", style: "solid", from: 0, name: "Caro-Kann Defense", moves: ["e4", "c6"], why: "A sound pawn structure and good endgames." },
  { slot: "e4", style: "solid", from: 1000, name: "French Defense", moves: ["e4", "e6"], why: "A closed centre with a clear plan: hit it with c5." },

  { slot: "d4", style: "sharp", from: 900, name: "King's Indian Defense", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7"], why: "Let White build a centre, then attack on the kingside." },
  { slot: "d4", style: "sharp", from: 1300, name: "Dutch Defense", moves: ["d4", "f5"], why: "Fights for e4 and the kingside from move one." },
  { slot: "d4", style: "solid", from: 0, name: "Queen's Gambit Declined", moves: ["d4", "d5", "c4", "e6"], why: "Holds the centre and develops naturally." },
  { slot: "d4", style: "solid", from: 1000, name: "Slav Defense", moves: ["d4", "d5", "c4", "c6"], why: "Solid like the QGD, but the light-squared bishop stays free." },
];
