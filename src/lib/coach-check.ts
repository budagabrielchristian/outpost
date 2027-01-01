import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";

/**
 * The coach may only say what the board and the engine say. An AI writes the sentences; this file
 * reads them back and tests every chess claim it recognises. One wrong claim and the text isn't shown.
 */

/** Everything a text is allowed to rely on. */
export type Known = {
  /** Positions it may talk about: the game's own and those inside engine lines. */
  positions: string[];
  /** Moves it may name, without "x", "+" and "#", each with the move numbers it belongs to. */
  moves: Map<string, Set<number>>;
  /** The engine's first choices, and moves at least as good as the one played. */
  best: Set<string>;
  good: Set<string>;
  /** Centipawns from White's side; mates as ±(10000 − n). */
  scores: number[];
  /** Most piece value either side comes out ahead by, in any line. */
  gain: number;
  mate: boolean;
  check: boolean;
  percents: number[];
  player: Color;
  /** How the game ended for the player, when the text may say so. */
  outcome?: "won" | "lost" | "drew";
};

export const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const plain = (san: string) => san.replace(/0/g, "O").replace(/[x+#=!?]/g, "");

export function emptyKnown(player: Color): Known {
  return { positions: [], moves: new Map(), best: new Set(), good: new Set(), scores: [], gain: 0, mate: false, check: false, percents: [], player };
}

/** Plays moves from a position, adding each to what may be said. Stops at the first illegal one. */
export function learnLine(known: Known, fen: string, moves: string[]) {
  const c = new Chess(fen);
  known.positions.push(c.fen());
  let net = 0;
  const played = [];
  for (const text of moves) {
    const number = c.moveNumber();
    let m;
    try {
      m = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(text) ? c.move({ from: text.slice(0, 2), to: text.slice(2, 4), promotion: text[4] }) : c.move(text);
    } catch {
      break;
    }
    const key = plain(m.san);
    known.moves.set(key, (known.moves.get(key) ?? new Set()).add(number));
    net += (m.color === "w" ? 1 : -1) * ((m.captured ? VALUE[m.captured] : 0) + (m.promotion ? VALUE[m.promotion] - 1 : 0));
    known.gain = Math.max(known.gain, Math.abs(net));
    if (c.isCheckmate()) known.mate = true;
    if (c.isCheck()) known.check = true;
    known.positions.push(c.fen());
    played.push(m);
  }
  return { moves: played, net };
}

export function learnScore(known: Known, score: unknown) {
  if (typeof score !== "number" || !Number.isFinite(score)) return;
  known.scores.push(score);
  if (Math.abs(score) >= 9000) known.mate = true;
}

/* ── reading pieces and squares ── */

const PIECES: [RegExp, PieceSymbol][] = [
  [/^(king|rege)/i, "k"],
  [/^(queen|dam)/i, "q"],
  [/^(rook|turn)/i, "r"],
  [/^(bishop|nebun)/i, "b"],
  [/^(knight|cal|cai)/i, "n"],
  [/^(pawn|pion)/i, "p"],
];
const pieceOf = (word: string) => PIECES.find(([re]) => re.test(word))![1];
const NAME = "(?:kings?|queens?|rooks?|bishops?|knights?|pawns?|regele|rege|dama|damă|damei|turnul|turnului|turn|nebunul|nebunului|nebun|calul|calului|cal|pionul|pionului|pion)";
const SQ = "[a-h][1-8]";
const AT = `(${NAME})\\s+(?:(?:on|at|from|standing on|de pe|aflat pe|pe|din|de la)\\s+)?\\*{0,2}(${SQ})\\b`;
const OWNER = "(?:(white|black|your opponent|opponent|your|their)(?:['’]s)?\\s+(?:\\w+\\s+)?)?";

type Spot = { type: PieceSymbol; square: Square; color?: Color };

const other = (c: Color): Color => (c === "w" ? "b" : "w");

function ownerColor(word: string | undefined, player: Color): Color | undefined {
  if (!word) return undefined;
  const w = word.toLowerCase();
  if (w === "white") return "w";
  if (w === "black") return "b";
  return w === "your" ? player : other(player);
}

const holds = (c: Chess, s: Spot) => {
  const p = c.get(s.square);
  return !!p && p.type === s.type && (!s.color || p.color === s.color);
};

/** Pieces that can't move without giving up the king or queen behind them. */
function pinned(c: Chess): Square[] {
  const out: Square[] = [];
  const pieces = c.board().flat();
  for (const target of pieces) {
    if (!target || (target.type !== "k" && target.type !== "q")) continue;
    const foe = other(target.color);
    const direct = new Set(c.attackers(target.square, foe));
    for (const p of pieces) {
      if (!p || p.color !== target.color || p.type === "k" || p.square === target.square) continue;
      c.remove(p.square);
      const more = c.attackers(target.square, foe).some((s) => !direct.has(s) && (target.type === "k" || VALUE[c.get(s)!.type] < VALUE.q));
      c.put({ type: p.type, color: p.color }, p.square);
      if (more) out.push(p.square);
    }
  }
  return out;
}

/** Pieces attacking two things worth taking at once. */
function forking(c: Chess): boolean {
  const pieces = c.board().flat().filter((p) => !!p);
  return pieces.some((a) => {
    const hits = pieces.filter(
      (t) =>
        t.color !== a.color &&
        c.attackers(t.square, a.color).includes(a.square) &&
        (t.type === "k" || VALUE[t.type] > VALUE[a.type] || !c.attackers(t.square, t.color).length),
    );
    return hits.length >= 2;
  });
}

const loose = (c: Chess, only?: Square[]) =>
  c
    .board()
    .flat()
    .some((p) => p && p.type !== "k" && (!only || only.includes(p.square)) && c.attackers(p.square, other(p.color)).length > 0 && !c.attackers(p.square, p.color).length);
const unguarded = (c: Chess, only: Square[]) => only.some((s) => !!c.get(s) && !c.attackers(s, c.get(s)!.color).length);

/* ── the check ── */

/** Every claim in the text that the facts don't support. Empty: nothing wrong was found. */
export function findProblems(text: string, known: Known): string[] {
  const out = new Set<string>();
  const boards = [...new Set(known.positions)].map((f) => new Chess(f));
  const some = (test: (c: Chess) => boolean) => boards.some(test);

  const words = text.trim().split(/\s+/).length;
  if (!text.trim()) return ["The text is empty."];
  if (words > 260) out.add("The text is too long.");

  /* moves */
  const MOVE = /(?:(\d{1,3})\s*\.{1,3}\s*)?\b((?:O-O-O|O-O|0-0-0|0-0)|[A-Z][a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBN])?|[a-h]x[a-h][1-8](?:=?[QRBN])?|[a-h][18]=[QRBN])/g;
  const numberFits = (key: string, n: string | undefined) => !n || known.moves.get(key)!.has(Number(n));
  for (const [, n, raw] of text.matchAll(MOVE)) {
    const key = plain(raw);
    if (!known.moves.has(key)) out.add(`${raw} isn't one of the checked moves.`);
    else if (!numberFits(key, n)) out.add(`${raw} wasn't move ${n}.`);
  }
  // "On move 22 you played Bxf5", when it was move 21.
  for (const [, n, raw] of text.matchAll(/\bmove (\d{1,3}),?\s[^.;!?\d]{0,40}?\b([KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|O-O-O|O-O)/g)) {
    const key = plain(raw);
    if (known.moves.has(key) && !numberFits(key, n)) out.add(`${raw} wasn't move ${n}.`);
  }
  // A pawn move looks like a square, so it only counts where the sentence uses it as a move.
  const pawnMoves = [
    new RegExp(`(\\d{1,3})\\s*\\.{1,3}\\s*(${SQ})\\b`, "g"),
    new RegExp(`\\b()(?:play(?:ed|ing|s)?|push(?:ed|ing|es)?|advanc(?:e|ed|ing)|instead of|the move|after|with|joac[aă]|jucat|jucând|mutarea|după|în loc de)\\s+\\*{0,2}(${SQ})\\b(?!=|\\s+${NAME})`, "gi"),
    new RegExp(`\\b()(${SQ})\\*{0,2}\\s+(?:was|is|would be|would have been|era|este|ar fi fost)\\s+(?:even\\s+|much\\s+|simply\\s+)?(?:better|best|stronger|the (?:best|right|better|correct|stronger)|a (?:good|better|stronger|natural|strong|bad) move|a (?:mistake|blunder)|mai bun|cea mai)`, "gi"),
  ];
  for (const re of pawnMoves)
    for (const [, n, sq] of text.matchAll(re)) {
      const key = sq.toLowerCase();
      if (!known.moves.has(key)) out.add(`${sq} isn't one of the checked moves.`);
      else if (!numberFits(key, n)) out.add(`${sq} wasn't move ${n}.`);
    }

  /* advice: "the best move was …", "you should have played …" */
  const ANY = `\\*{0,2}((?:O-O-O|O-O)|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)`;
  const advice: [RegExp, Set<string>, string][] = [
    [new RegExp(`\\b(?:best|strongest|correct|right)(?: move| choice| option| reply)?(?: here)?,? (?:was|is|would be|would have been)(?: to play)? ${ANY}`, "g"), known.best, "isn't the engine's best move"],
    [new RegExp(`${ANY}[+#]?\\*{0,2} (?:was|is|would be|would have been) the (?:best|strongest|correct|right) (?:move|choice|option|reply)`, "g"), known.best, "isn't the engine's best move"],
    [new RegExp(`\\bengine(?:'s|’s)? (?:prefer(?:s|red)|wants|wanted|recommend(?:s|ed)|suggest(?:s|ed)|choice (?:is|was)) ${ANY}`, "g"), known.best, "isn't the engine's best move"],
    [new RegExp(`\\b(?:should have played|should play|could have played|better was|stronger was|trebuia să joci) ${ANY}`, "g"), known.good, "isn't better than the move played"],
    [new RegExp(`${ANY}[+#]?\\*{0,2} (?:was|is|would be|would have been) (?:much |even |simply )?(?:better|stronger)`, "g"), known.good, "isn't better than the move played"],
  ];
  for (const [re, allowed, why] of advice) for (const m of text.matchAll(re)) if (!allowed.has(plain(m[1]))) out.add(`${m[1]} ${why}.`);

  /* pieces on squares */
  const spotRe = new RegExp(OWNER + AT, "gi");
  for (const [all, owner, piece, sq] of text.matchAll(spotRe)) {
    const spot: Spot = { type: pieceOf(piece), square: sq.toLowerCase() as Square, color: ownerColor(owner, known.player) };
    if (!some((c) => holds(c, spot))) out.add(`There is no such piece: "${all.trim()}".`);
  }
  for (const [all, sq, piece] of text.matchAll(new RegExp(`\\b(${SQ})[\\s-](${NAME})\\b(?!\\s+(?:on|at|from|${SQ}))`, "gi")))
    if (!some((c) => holds(c, { type: pieceOf(piece), square: sq.toLowerCase() as Square }))) out.add(`There is no such piece: "${all.trim()}".`);
  for (const [all, piece, sq] of text.matchAll(new RegExp(`(${NAME})\\s+to\\s+\\*{0,2}(${SQ})\\b`, "gi"))) {
    const type = pieceOf(piece);
    const letter = type === "p" ? "" : type.toUpperCase();
    const arrives = [...known.moves.keys()].some((k) => (letter ? k.startsWith(letter) : /^[a-h]/.test(k)) && k.replace(/[QRBN]$/, "").endsWith(sq.toLowerCase()));
    if (!arrives) out.add(`No checked move does this: "${all.trim()}".`);
  }

  /* who attacks and defends what */
  const relation = (verbs: string, foes: boolean) => {
    const re = new RegExp(`${AT}\\*{0,2}[^.;!?]{0,25}?\\b(?:${verbs})\\b[^.;!?]{0,25}?${AT}`, "gi");
    for (const [all, p1, s1, p2, s2] of text.matchAll(re)) {
      if (/\b(?:not|no longer|nu)\b|n['’]t\b/i.test(all)) continue;
      const a: Spot = { type: pieceOf(p1), square: s1.toLowerCase() as Square };
      const b: Spot = { type: pieceOf(p2), square: s2.toLowerCase() as Square };
      const ok = some((c) => {
        if (!holds(c, a) || !holds(c, b)) return false;
        const from = c.get(a.square)!.color;
        return (c.get(b.square)!.color !== from) === foes && c.attackers(b.square, from).includes(a.square);
      });
      if (!ok) out.add(`This isn't true on the board: "${all.replace(/\*/g, "")}".`);
    }
  };
  relation("attacks?|attacking|hits?|hitting|threatens|eyes|atacă|amenință", true);
  // "the rook on a8 is attacked by the queen on e4 and the knight on c7"
  const passive = new RegExp(`${AT}\\*{0,2}[^.;!?]{0,20}?\\b(attacked|threatened|hit|defended|protected|guarded) by ((?:[^.;!?]{0,20}?${NAME}\\s+(?:on\\s+|at\\s+)?${SQ}\\b(?:,| and)?)+)`, "gi");
  for (const [, p1, s1, verb, rest] of text.matchAll(passive)) {
    const target: Spot = { type: pieceOf(p1), square: s1.toLowerCase() as Square };
    const foes = /attacked|threatened|hit/i.test(verb);
    // "attacked by the queen on e4 but defended by …" changes verb halfway: only read up to there.
    const list = rest.split(/\b(?:but|while|attacked|defended|protected)\b/i)[0];
    for (const [, p2, s2] of list.matchAll(new RegExp(AT, "gi"))) {
      const by: Spot = { type: pieceOf(p2), square: s2.toLowerCase() as Square };
      const ok = some((c) => holds(c, target) && holds(c, by) && (c.get(by.square)!.color !== c.get(target.square)!.color) === foes && c.attackers(target.square, c.get(by.square)!.color).includes(by.square));
      if (!ok) out.add(`The ${p1} on ${s1} isn't ${verb} by the ${p2} on ${s2}.`);
    }
  }
  relation("defends?|defending|protects?|protecting|guards?|guarding|apără", false);

  /* words that are only true in some positions */
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const squares = [...sentence.matchAll(new RegExp(`\\b(${SQ})\\b`, "g"))].map((m) => m[1] as Square);
    const denied = /\b(?:not|no|never|nothing|none|cannot|nu|nimic)\b|n['’]t\b/i.test(sentence);
    if (!denied && /\b(?:hanging|en prise|free (?:pawn|piece|knight|bishop|rook|queen))\b/i.test(sentence) && !some((c) => loose(c))) out.add("Nothing is hanging.");
    if (/\b(?:undefended|unprotected|not (?:defended|protected)|isn['’]t (?:defended|protected)|neapărat[ăe]?)\b/i.test(sentence)) {
      const real = squares.filter((s) => some((c) => !!c.get(s)));
      if (!some((c) => (real.length ? unguarded(c, real) : loose(c)))) out.add("That piece is defended.");
    }
    if (denied) continue;
    if (/\b(?:queen (?:trade|exchange|swap)|(?:trad|exchang|swapp?)(?:e|es|ed|ing) (?:of )?(?:the )?queens|schimb(?:ul)? de dame)\b/i.test(sentence) && !some((c) => !c.board().flat().some((p) => p?.type === "q"))) out.add("The queens aren't traded.");
    if (/\b(?:pins?|pinned|pinning|legat[ăe]?|leagă)\b/i.test(sentence)) {
      const named = squares.filter((s) => some((c) => !!c.get(s)));
      if (!some((c) => pinned(c).some((s) => !named.length || named.includes(s) || c.attackers(s, other(c.get(s)!.color)).some((a) => named.includes(a))))) out.add("There is no such pin.");
    }
    if (/\b(?:forks?|forked|forking|furculiț[ăa])\b/i.test(sentence) && !some(forking)) out.add("There is no fork.");
    if (/\b(?:skewers?|skewered|trapped|traps|smothered|discovered (?:attack|check)|zugzwang)\b/i.test(sentence)) out.add("Don't use the words skewer, trapped, discovered attack or zugzwang: they weren't checked.");
  }

  /* material, mate and check: what a sentence denies isn't claimed */
  const claimed = text
    .split(/(?<=[.!?,;])\s+/)
    .filter((part) => !/\b(?:not|no|never|nothing|without|cannot|nu|fără)\b|n['’]t\b/i.test(part))
    .join(" ");
  const NEED: Record<string, number> = { pawn: 1, exchange: 2, piece: 2, knight: 2, bishop: 2, rook: 2, queen: 4, material: 1 };
  for (const [all, what] of claimed.matchAll(/\b(?:wins?|winning|won|loses?|losing|lost)\s+(?:back\s+)?(?:a|an|the|your|his|her|their)?\s*(?:whole |full |clean |free )?(pawn|exchange|piece|knight|bishop|rook|queen|material)\b/gi))
    if (known.gain < NEED[what.toLowerCase()]) out.add(`No checked line does this: "${all}".`);
  if (/\b(?:checkmates?|checkmated|mates?|mated|mating|mat)\b/i.test(claimed) && !known.mate) out.add("There is no checkmate in the checked lines.");
  for (const [, n] of text.matchAll(/\b(?:mates?|mat) (?:in|în) (\d+)/gi))
    if (!known.scores.some((s) => Math.abs(s) >= 9000 && Math.max(1, Math.round(10000 - Math.abs(s))) === Number(n))) out.add(`It isn't mate in ${n}.`);
  if (/\b(?:with check|gives? check|giving check|in check|cu șah)\b/i.test(claimed) && !known.check) out.add("There is no check in the checked lines.");

  /* numbers */
  for (const [raw, sign, value] of text.replace(MOVE, " ").matchAll(/([+\-−–])?(\d{1,3}[.,]\d{1,2})(?!\d|\s*%)/g)) {
    const v = Number(value.replace(",", "."));
    const fits = known.scores.some((s) => Math.abs(Math.abs(s / 100) - v) < 0.06 && (!sign || sign === "+" ? sign !== "+" || s >= 0 : s <= 0));
    if (!fits) out.add(`${raw.trim()} isn't an engine evaluation here.`);
  }
  for (const [raw, value] of text.matchAll(/(\d{1,3}(?:[.,]\d+)?)\s*(?:%|percent)/g))
    if (!known.percents.some((p) => Math.abs(p - Number(value.replace(",", "."))) < 0.6)) out.add(`${raw} isn't one of the given numbers.`);

  /* who stands better */
  const side = (w: string): Color => (/^(white|alb)/i.test(w) ? "w" : /^(black|negr)/i.test(w) ? "b" : /opponent|they/i.test(w) ? other(known.player) : known.player);
  const stands = (color: Color, least: number) => known.scores.some((s) => (color === "w" ? s : -s) >= least);
  const claims = text.matchAll(
    /\b(white|black|your opponent|you|they|albul|negrul)\s+(?:(?!not\b|no\b)\w+\s+){0,2}?(?:is|are|was|were|has|have|had|gets?|got|stands?|stays?|stayed|remains?|este|e|are|avea|rămâne|stă)\s+(?:(?!not\b|no\b|nu\b)[\p{L}]+\s+){0,2}?(winning|better|advantage|ahead|losing|lost|worse|avantaj|câștigat|câștigată|pierdut|pierdută|mai bine|mai rău)\b(?!\s+(?:off|move|moves|the|a|an|your|their))/giu,
  );
  for (const [all, who, word] of claims) {
    const c = side(who);
    const w = word.toLowerCase();
    const ok = /winning|câștigat/.test(w) ? stands(c, 200) : /losing|lost|pierdut/.test(w) ? stands(other(c), 200) : /worse|rău/.test(w) ? stands(other(c), 30) : stands(c, 30);
    if (!ok) out.add(`The engine disagrees: "${all}".`);
  }
  if (/\b(?:position|game) (?:is|was|stays|stayed|remains|remained) (?:\w+ )?(?:equal|level|balanced|even)\b/i.test(text) && !known.scores.some((s) => Math.abs(s) <= 70)) out.add("The position isn't equal.");

  /* the result */
  if (known.outcome) {
    if (/\byou won the game\b|\byour (?:win|victory)\b/i.test(text) && known.outcome !== "won") out.add(`The player ${known.outcome} the game.`);
    if (/\byou lost the game\b|\byour (?:loss|defeat)\b/i.test(text) && known.outcome !== "lost") out.add(`The player ${known.outcome} the game.`);
  }
  return [...out];
}

/** Sent back to the AI after a failed check, for its one second try. */
export const correction = (answer: string, problems: string[]) =>
  `\n\nYou already wrote this, and a check against the board found mistakes in it:\n<<<\n${answer}\n>>>\nMistakes:\n${problems
    .slice(0, 12)
    .map((p) => `- ${p}`)
    .join("\n")}\nWrite it again in the same form without these mistakes. Leave out anything you aren't given above.`;
