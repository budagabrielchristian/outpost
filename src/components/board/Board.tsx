"use client";

import { Chess, type Move, type Square } from "chess.js";
import { AnimatePresence, motion } from "motion/react";
import { memo, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { defaultPieces } from "react-chessboard";
import { ANIMATION_MS, useSettings } from "@/lib/settings";
import { getBoardTheme } from "@/lib/board-themes";

/* ───────────────────────── types & helpers ───────────────────────── */

export type Orientation = "white" | "black";
export type PieceCode = `${"w" | "b"}${"P" | "N" | "B" | "R" | "Q" | "K"}`;
export type ArrowColor = "accent" | "green" | "red" | "blue";
export type Arrow = { from: Square; to: Square; color: ArrowColor };
export type Mark = { square: Square; color: ArrowColor };
export type BoardMove = { from: Square; to: Square; promotion?: "q" | "r" | "b" | "n" };
export type Badge = { square: Square; color: string; label: React.ReactNode };

type Placed = { id: string; code: PieceCode; square: Square; instant?: boolean; moved?: boolean };

const FILES = "abcdefgh";
const EASE = [0.22, 0.8, 0.32, 1] as const;

const SHAPE_COLORS: Record<ArrowColor, string> = {
  accent: "rgb(255 150 30 / 0.82)",
  green: "rgb(80 190 110 / 0.82)",
  red: "rgb(235 80 80 / 0.82)",
  blue: "rgb(70 150 235 / 0.82)",
};

function parseFen(fen: string): Map<Square, PieceCode> {
  const map = new Map<Square, PieceCode>();
  const rows = fen.split(" ")[0].split("/");
  rows.forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) {
        f += Number(ch);
      } else {
        const color = ch === ch.toUpperCase() ? "w" : "b";
        map.set(`${FILES[f]}${8 - r}` as Square, `${color}${ch.toUpperCase()}` as PieceCode);
        f++;
      }
    }
  });
  return map;
}

const fileOf = (sq: Square) => FILES.indexOf(sq[0]);
const rankOf = (sq: Square) => Number(sq[1]) - 1;

function squareDist(a: Square, b: Square) {
  return Math.hypot(fileOf(a) - fileOf(b), rankOf(a) - rankOf(b));
}

/** Column/row (0..7, top-left origin) of a square for a given orientation. */
function toGrid(sq: Square, o: Orientation) {
  const f = fileOf(sq);
  const r = rankOf(sq);
  return o === "white" ? { col: f, row: 7 - r } : { col: 7 - f, row: r };
}

function fromGrid(col: number, row: number, o: Orientation): Square {
  const f = o === "white" ? col : 7 - col;
  const r = o === "white" ? 7 - row : row;
  return `${FILES[f]}${r + 1}` as Square;
}

/** The position once the queued moves have been played, without checking that they are legal. */
function withPremoves(position: Map<Square, PieceCode>, premoves: BoardMove[]): Map<Square, PieceCode> {
  if (!premoves.length) return position;
  const map = new Map(position);
  for (const { from, to, promotion } of premoves) {
    const code = map.get(from);
    if (!code) continue;
    map.delete(from);
    map.set(to, promotion ? (`${code[0]}${promotion.toUpperCase()}` as PieceCode) : code);
    if (code[1] === "K" && Math.abs(fileOf(from) - fileOf(to)) === 2) {
      const short = fileOf(to) > fileOf(from);
      const corner = `${short ? "h" : "a"}${from[1]}` as Square;
      const rook = map.get(corner);
      if (rook) {
        map.delete(corner);
        map.set(`${short ? "f" : "d"}${from[1]}` as Square, rook);
      }
    }
  }
  return map;
}

const NO_PREMOVES: BoardMove[] = [];

let uid = 0;

/**
 * Gives every piece a stable id across positions, so a piece that moved keeps
 * its id and slides instead of popping. New pieces fade in, removed ones fade out.
 */
function diffPieces(prev: Placed[], next: Map<Square, PieceCode>, drop: BoardMove | null): Placed[] {
  const result: Placed[] = [];
  const bySquare = new Map(prev.map((p) => [p.square, p]));
  const used = new Set<string>();
  const unmatched: [Square, PieceCode][] = [];

  for (const [sq, code] of next) {
    const p = bySquare.get(sq);
    if (p && p.code === code) {
      result.push({ id: p.id, code, square: sq });
      used.add(p.id);
    } else {
      unmatched.push([sq, code]);
    }
  }

  const pool = prev.filter((p) => !used.has(p.id));
  for (const [sq, code] of unmatched) {
    let best = -1;
    let bestD = Infinity;
    pool.forEach((p, i) => {
      if (p.code !== code) return;
      const d = squareDist(p.square, sq);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best >= 0) {
      const p = pool.splice(best, 1)[0];
      const instant = !!drop && drop.from === p.square && drop.to === sq;
      result.push({ id: p.id, code, square: sq, instant, moved: true });
    } else {
      result.push({ id: `p${uid++}`, code, square: sq });
    }
  }
  return result;
}

function initialPieces(fen: string): Placed[] {
  return [...parseFen(fen)].map(([square, code]) => ({ id: `p${uid++}`, code, square }));
}

/** Squares a piece could reach on an empty board (premove targets, like Lichess). */
function premoveDests(sq: Square, code: PieceCode): Square[] {
  const f = fileOf(sq);
  const r = rankOf(sq);
  const out: Square[] = [];
  const add = (df: number, dr: number) => {
    const nf = f + df;
    const nr = r + dr;
    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) out.push(`${FILES[nf]}${nr + 1}` as Square);
  };
  const ray = (df: number, dr: number) => {
    for (let i = 1; i < 8; i++) add(df * i, dr * i);
  };
  const type = code[1];
  const white = code[0] === "w";
  if (type === "P") {
    const dir = white ? 1 : -1;
    add(0, dir);
    if ((white && r === 1) || (!white && r === 6)) add(0, 2 * dir);
    add(-1, dir);
    add(1, dir);
  } else if (type === "N") {
    for (const [a, b] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) add(a, b);
  } else if (type === "K") {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) add(a, b);
    if ((white && sq === "e1") || (!white && sq === "e8")) {
      add(2, 0);
      add(-2, 0);
    }
  } else {
    if (type === "R" || type === "Q") [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => ray(a, b));
    if (type === "B" || type === "Q") [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => ray(a, b));
  }
  return out;
}

export function PieceSvg({ code }: { code: PieceCode }) {
  const render = defaultPieces[code];
  return render ? render() : null;
}

/* ───────────────────────────── component ───────────────────────────── */

type Props = {
  fen: string;
  orientation?: Orientation;
  /** Which side the user may move. Only the side to move can actually move. */
  movable?: "w" | "b" | "both" | "none";
  lastMove?: [Square, Square] | null;
  onMove?: (move: BoardMove) => void;
  /** Extra arrows drawn by the app (e.g. engine suggestions). */
  shapes?: Arrow[];
  /** Moves queued for the side that is not to move, in order. onPremove adds one; null clears them all. */
  premoves?: BoardMove[];
  onPremove?: (move: BoardMove | null) => void;
  /** Small labels in a square's corner (e.g. move quality in reviews). */
  badges?: Badge[];
  /** Circles drawn by the app (e.g. puzzle hints). */
  marks?: Mark[];
};

/** The pieces, redrawn only when one of them changes (not on every clock tick). Remounted on flip so they don't slide across the board. */
const Pieces = memo(function Pieces({ pieces, orientation, dragFrom, duration }: { pieces: Placed[]; orientation: Orientation; dragFrom: Square | null; duration: number }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      <AnimatePresence initial={false}>
        {pieces.map((p) => {
          const { col, row } = toGrid(p.square, orientation);
          const dragging = dragFrom === p.square;
          const moveDur = p.instant ? 0 : duration;
          return (
            <motion.div
              key={p.id}
              className="absolute left-0 top-0 h-[12.5%] w-[12.5%]"
              style={{ zIndex: p.moved ? 3 : 2 }}
              initial={{ x: `${col * 100}%`, y: `${row * 100}%`, opacity: 0, scale: 0.85 }}
              animate={{ x: `${col * 100}%`, y: `${row * 100}%`, opacity: dragging ? 0.3 : 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9, zIndex: 1, transition: { duration: 0.1, delay: duration * 0.55 } }}
              transition={{
                x: { duration: moveDur, ease: EASE },
                y: { duration: moveDur, ease: EASE },
                opacity: { duration: dragging ? 0 : 0.15 },
                scale: { duration: 0.15 },
              }}
            >
              <PieceSvg code={p.code} />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
});

type DragState = { from: Square; code: PieceCode; wasSelected: boolean; size: number; x: number; y: number };

export function Board({
  fen,
  orientation = "white",
  movable = "both",
  lastMove = null,
  onMove,
  shapes = [],
  premoves = NO_PREMOVES,
  onPremove,
  badges = [],
  marks: appMarks = [],
}: Props) {
  const { settings } = useSettings();
  const theme = getBoardTheme(settings.boardTheme);
  const duration = ANIMATION_MS[settings.animationSpeed] / 1000;

  const rootRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);

  // Pieces are re-derived whenever the position (fen) changes.
  const position = useMemo(() => withPremoves(parseFen(fen), premoves), [fen, premoves]);
  const [placed, setPlaced] = useState(() => ({ fen, position, pieces: initialPieces(fen), drop: null as BoardMove | null }));
  const [selected, setSelected] = useState<Square | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [hover, setHover] = useState<Square | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [drawing, setDrawing] = useState<Arrow | null>(null);

  if (placed.position !== position) {
    setPlaced({ fen, position, pieces: diffPieces(placed.pieces, position, placed.drop), drop: null });
    // A piece picked up for a premove stays picked up when the opponent moves.
    if (!selected || !onPremove || placed.position.get(selected) !== position.get(selected)) setSelected(null);
    if (placed.fen !== fen) {
      setPromo(null);
      setArrows([]);
      setMarks([]);
    }
  }

  const { movesFrom, turn, checkSquare } = useMemo(() => {
    const movesFrom = new Map<Square, Move[]>();
    let turn: "w" | "b" = "w";
    let checkSquare: Square | null = null;
    try {
      const chess = new Chess(fen);
      turn = chess.turn();
      for (const m of chess.moves({ verbose: true })) {
        const list = movesFrom.get(m.from) ?? [];
        list.push(m);
        movesFrom.set(m.from, list);
      }
      if (chess.inCheck()) {
        for (const [sq, code] of parseFen(fen)) if (code === `${turn}K`) checkSquare = sq;
      }
    } catch {
      /* invalid FEN: show position, allow nothing */
    }
    return { movesFrom, turn, checkSquare };
  }, [fen]);

  const isPremoveColor = (color: "w" | "b") => !!onPremove && movable === color && color !== turn;
  const canMoveColor = (color: "w" | "b") =>
    (color === turn && (movable === "both" || movable === color)) || isPremoveColor(color);
  const destsOf = (sq: Square | null) => {
    if (!sq) return [];
    const piece = position.get(sq);
    if (piece && isPremoveColor(piece[0] as "w" | "b")) return premoveDests(sq, piece);
    return (movesFrom.get(sq) ?? []).map((m) => m.to);
  };
  const selectedDests = new Set(destsOf(drag?.from ?? selected));

  function squareAt(clientX: number, clientY: number): Square | null {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return fromGrid(col, row, orientation);
  }

  function shapeColor(e: React.PointerEvent): ArrowColor {
    if (e.shiftKey) return "green";
    if (e.ctrlKey || e.metaKey) return "red";
    if (e.altKey) return "blue";
    return "accent";
  }

  function attemptMove(from: Square, to: Square, dropped: boolean) {
    const mover = position.get(from);
    if (mover && isPremoveColor(mover[0] as "w" | "b")) {
      const lastRank = mover[1] === "P" && (to[1] === "8" || to[1] === "1");
      setSelected(null);
      if (dropped) setPlaced((p) => ({ ...p, drop: { from, to } }));
      onPremove?.({ from, to, promotion: lastRank ? "q" : undefined });
      return;
    }
    const candidates = (movesFrom.get(from) ?? []).filter((m) => m.to === to);
    if (!candidates.length) return;
    if (dropped) setPlaced((p) => ({ ...p, drop: { from, to } }));
    if (candidates.some((m) => m.promotion)) {
      setPromo({ from, to });
      return;
    }
    setSelected(null);
    onMove?.({ from, to });
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const sq = squareAt(e.clientX, e.clientY);
    if (!sq) return;

    if (e.button === 2) {
      if (premoves.length) onPremove?.(null);
      setDrawing({ from: sq, to: sq, color: shapeColor(e) });
      return;
    }
    if (e.button !== 0) return;

    setArrows([]);
    setMarks([]);
    if (promo) {
      setPromo(null);
      return;
    }

    const piece = position.get(sq);
    if (selected && sq !== selected && selectedDests.has(sq)) {
      attemptMove(selected, sq, false);
      return;
    }
    if (piece && canMoveColor(piece[0] as "w" | "b") && onMove) {
      const rect = rootRef.current!.getBoundingClientRect();
      try {
        rootRef.current!.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic or already-released pointer */
      }
      setSelected(sq);
      setDrag({ from: sq, code: piece, wasSelected: selected === sq, size: rect.width / 8, x: e.clientX, y: e.clientY });
      setHover(sq);
      return;
    }
    // A click on the empty board takes the queued moves back.
    if (premoves.length) onPremove?.(null);
    setSelected(null);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (drag) {
      const g = ghostRef.current;
      if (g) g.style.transform = `translate(${e.clientX - drag.size / 2}px, ${e.clientY - drag.size / 2}px) scale(1.08)`;
      const sq = squareAt(e.clientX, e.clientY);
      if (sq !== hover) setHover(sq);
    } else if (drawing) {
      const sq = squareAt(e.clientX, e.clientY);
      if (sq && sq !== drawing.to) setDrawing({ ...drawing, to: sq });
    }
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (drawing && e.button === 2) {
      const d = drawing;
      setDrawing(null);
      if (d.from === d.to) {
        setMarks((ms) =>
          ms.some((m) => m.square === d.from && m.color === d.color)
            ? ms.filter((m) => m.square !== d.from)
            : [...ms.filter((m) => m.square !== d.from), { square: d.from, color: d.color }],
        );
      } else {
        setArrows((as) =>
          as.some((a) => a.from === d.from && a.to === d.to && a.color === d.color)
            ? as.filter((a) => !(a.from === d.from && a.to === d.to))
            : [...as.filter((a) => !(a.from === d.from && a.to === d.to)), d],
        );
      }
      return;
    }
    if (!drag) return;
    const sq = squareAt(e.clientX, e.clientY);
    const d = drag;
    setDrag(null);
    setHover(null);
    if (sq === d.from) {
      if (d.wasSelected) setSelected(null);
      return;
    }
    if (sq && selectedDests.has(sq)) attemptMove(d.from, sq, true);
  }

  function choosePromotion(piece: "q" | "r" | "b" | "n") {
    if (!promo) return;
    onMove?.({ ...promo, promotion: piece });
    setPromo(null);
    setSelected(null);
  }

  /* ───────────── render ───────────── */

  const squares: Square[] = [];
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) squares.push(fromGrid(col, row, orientation));

  const allArrows = [...shapes, ...arrows, ...(drawing && drawing.from !== drawing.to ? [drawing] : [])];
  const hlLast = "rgb(255 178 56 / 0.42)";
  const hlSelected = "rgb(255 178 56 / 0.62)";

  return (
    <div
      ref={rootRef}
      className="board-root @container relative aspect-square w-full touch-none"
      style={{ cursor: drag ? "grabbing" : undefined }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        setDrag(null);
        setHover(null);
        setDrawing(null);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Squares, highlights, coordinates */}
      <div className="absolute inset-0 grid grid-cols-8 grid-rows-8 overflow-hidden rounded-[6px]">
        {squares.map((sq) => {
          const { col, row } = toGrid(sq, orientation);
          const light = (fileOf(sq) + rankOf(sq)) % 2 === 1;
          const base = light ? theme.light : theme.dark;
          const ink = light ? theme.dark : theme.light;
          const piece = position.get(sq);
          const grabbable = piece && onMove && canMoveColor(piece[0] as "w" | "b");
          const isLast = lastMove && (lastMove[0] === sq || lastMove[1] === sq);
          const isSel = (drag?.from ?? selected) === sq;
          const isPre = premoves.some((m) => m.from === sq || m.to === sq);
          return (
            <div
              key={sq}
              className="relative"
              style={{ background: base, cursor: grabbable && !drag ? "grab" : undefined }}
            >
              {(isLast || isSel) && <div className="absolute inset-0" style={{ background: isSel ? hlSelected : hlLast }} />}
              {isPre && <div className="absolute inset-0" style={{ background: "rgb(214 84 64 / 0.55)" }} />}
              {checkSquare === sq && (
                <div
                  className="absolute inset-0"
                  style={{ background: "radial-gradient(circle, rgb(255 60 60 / 0.95) 0%, rgb(240 50 50 / 0.55) 38%, transparent 72%)" }}
                />
              )}
              {drag && hover === sq && selectedDests.has(sq) && (
                <div className="absolute inset-0" style={{ boxShadow: "inset 0 0 0 4px rgb(255 255 255 / 0.55)" }} />
              )}
              {settings.showCoordinates && col === 0 && (
                <span className="absolute left-[4%] top-[3%] font-semibold leading-none" style={{ color: ink, fontSize: "max(8px, 2.6cqw)" }}>
                  {sq[1]}
                </span>
              )}
              {settings.showCoordinates && row === 7 && (
                <span className="absolute bottom-[3%] right-[5%] font-semibold leading-none" style={{ color: ink, fontSize: "max(8px, 2.6cqw)" }}>
                  {sq[0]}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Marks (right-click circles) */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 8 8">
        {[...appMarks, ...marks].map((m) => {
          const { col, row } = toGrid(m.square, orientation);
          return (
            <circle key={m.square} cx={col + 0.5} cy={row + 0.5} r={0.44} fill="none" stroke={SHAPE_COLORS[m.color]} strokeWidth={0.07} />
          );
        })}
      </svg>

      <Pieces key={orientation} pieces={placed.pieces} orientation={orientation} dragFrom={drag?.from ?? null} duration={duration} />

      {/* Legal move hints */}
      {settings.showLegalMoves && (
        <div className="pointer-events-none absolute inset-0 z-[4]">
          {[...selectedDests].map((sq) => {
            const { col, row } = toGrid(sq, orientation);
            const capture = position.has(sq) || (movesFrom.get((drag?.from ?? selected)!) ?? []).some((m) => m.to === sq && m.flags.includes("e"));
            return (
              <motion.div
                key={sq}
                className="absolute h-[12.5%] w-[12.5%]"
                style={{ left: `${col * 12.5}%`, top: `${row * 12.5}%` }}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.12 }}
              >
                {capture ? (
                  <div className="absolute inset-0" style={{ background: "radial-gradient(transparent 0 79%, rgb(0 0 0 / 0.2) 80%)" }} />
                ) : (
                  <div className="absolute left-1/2 top-1/2 h-[30%] w-[30%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/20" />
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Badges */}
      <div className="pointer-events-none absolute inset-0 z-[6]">
        <AnimatePresence>
          {badges.map((b) => {
            const { col, row } = toGrid(b.square, orientation);
            return (
              <div
                key={`${b.square}-${fen}`}
                className="absolute h-[12.5%] w-[12.5%]"
                style={{ left: `${col * 12.5}%`, top: `${row * 12.5}%` }}
              >
                <motion.div
                  className="absolute -right-[14%] -top-[14%] grid h-[42%] w-[42%] place-items-center rounded-full text-white shadow-[0_2px_6px_rgb(0_0_0/0.35)] ring-2 ring-white/80"
                  style={{ background: b.color, fontSize: "max(8px, 2.1cqw)", fontWeight: 800 }}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 500, damping: 26, delay: duration * 0.8 }}
                >
                  {b.label}
                </motion.div>
              </div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Arrows */}
      <svg className="pointer-events-none absolute inset-0 z-[5] h-full w-full" viewBox="0 0 8 8">
        {allArrows.map((a, i) => (
          <ArrowShape key={`${a.from}${a.to}${i}`} arrow={a} orientation={orientation} />
        ))}
      </svg>

      {/* Promotion picker */}
      <AnimatePresence>
        {promo && (
          <PromotionPicker
            to={promo.to}
            color={turn}
            orientation={orientation}
            onPick={choosePromotion}
            onCancel={() => setPromo(null)}
          />
        )}
      </AnimatePresence>

      {/* Dragged piece, rendered on top of everything */}
      {drag &&
        createPortal(
          <div
            ref={ghostRef}
            className="pointer-events-none fixed left-0 top-0 z-[100] drop-shadow-[0_8px_10px_rgb(0_0_0/0.35)]"
            style={{
              width: drag.size,
              height: drag.size,
              transform: `translate(${drag.x - drag.size / 2}px, ${drag.y - drag.size / 2}px) scale(1.08)`,
            }}
          >
            <PieceSvg code={drag.code} />
          </div>,
          document.body,
        )}
    </div>
  );
}

/* ───────────────────────────── arrows ───────────────────────────── */

function ArrowShape({ arrow, orientation }: { arrow: Arrow; orientation: Orientation }) {
  const a = toGrid(arrow.from, orientation);
  const b = toGrid(arrow.to, orientation);
  const x1 = a.col + 0.5;
  const y1 = a.row + 0.5;
  const x2 = b.col + 0.5;
  const y2 = b.row + 0.5;
  const color = SHAPE_COLORS[arrow.color];
  const width = 0.2;
  const head = 0.42;

  // Knight moves get an L-shaped arrow
  const dx = b.col - a.col;
  const dy = b.row - a.row;
  const isKnight = (Math.abs(dx) === 1 && Math.abs(dy) === 2) || (Math.abs(dx) === 2 && Math.abs(dy) === 1);
  const points: [number, number][] = isKnight
    ? Math.abs(dy) === 2
      ? [[x1, y1], [x1, y2], [x2, y2]]
      : [[x1, y1], [x2, y1], [x2, y2]]
    : [[x1, y1], [x2, y2]];

  const [px, py] = points[points.length - 2];
  const len = Math.hypot(x2 - px, y2 - py);
  const ux = (x2 - px) / len;
  const uy = (y2 - py) / len;
  // Shorten the last segment so the line ends at the arrowhead base
  const endX = x2 - ux * head;
  const endY = y2 - uy * head;
  const linePts = [...points.slice(0, -1), [endX, endY] as [number, number]];
  // Start a little inside the origin square
  const [sx, sy] = linePts[0];
  const [nx, ny] = linePts[1];
  const sl = Math.hypot(nx - sx, ny - sy);
  linePts[0] = [sx + ((nx - sx) / sl) * 0.18, sy + ((ny - sy) / sl) * 0.18];

  const tip: [number, number] = [x2 - ux * 0.08, y2 - uy * 0.08];
  const baseL: [number, number] = [endX - uy * head * 0.62, endY + ux * head * 0.62];
  const baseR: [number, number] = [endX + uy * head * 0.62, endY - ux * head * 0.62];

  return (
    <g opacity={0.9}>
      <polyline
        points={linePts.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinejoin="round"
      />
      <polygon points={[tip, baseL, baseR].map((p) => p.join(",")).join(" ")} fill={color} />
    </g>
  );
}

/* ───────────────────────────── promotion ───────────────────────────── */

function PromotionPicker({
  to,
  color,
  orientation,
  onPick,
  onCancel,
}: {
  to: Square;
  color: "w" | "b";
  orientation: Orientation;
  onPick: (p: "q" | "r" | "b" | "n") => void;
  onCancel: () => void;
}) {
  const { col, row } = toGrid(to, orientation);
  const fromTop = row === 0;
  const options: ("q" | "n" | "r" | "b")[] = ["q", "n", "r", "b"];
  return (
    <motion.div
      className="absolute inset-0 z-[20] rounded-[6px] bg-black/45"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.12 }}
      onPointerDown={(e) => {
        e.stopPropagation();
        onCancel();
      }}
    >
      <motion.div
        className="absolute flex w-[12.5%] flex-col overflow-hidden rounded-[6px] bg-surface shadow-2xl ring-1 ring-line"
        style={{
          left: `${col * 12.5}%`,
          top: fromTop ? 0 : undefined,
          bottom: fromTop ? undefined : 0,
          flexDirection: fromTop ? "column" : "column-reverse",
        }}
        initial={{ y: fromTop ? -12 : 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 600, damping: 35 }}
      >
        {options.map((p) => (
          <button
            key={p}
            className="aspect-square w-full p-[6%] transition-colors hover:bg-accent-soft"
            onPointerDown={(e) => {
              e.stopPropagation();
              onPick(p);
            }}
          >
            <PieceSvg code={`${color}${p.toUpperCase()}` as PieceCode} />
          </button>
        ))}
      </motion.div>
    </motion.div>
  );
}
