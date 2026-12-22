"use client";

import { motion } from "motion/react";
import { PieceSvg, type PieceCode } from "@/components/board/Board";
import type { Bot } from "@/lib/engine/bots";

export function botPiece(rating: number): PieceCode {
  if (rating <= 700) return "wP";
  if (rating <= 1300) return "wN";
  if (rating <= 1900) return "wB";
  if (rating <= 2500) return "wR";
  return "wK";
}

export function BotAvatar({ bot, size = 44 }: { bot: Bot; size?: number }) {
  return (
    <span
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-xl"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(145deg, hsl(${bot.hue} 62% 58%), hsl(${bot.hue + 25} 55% 38%))`,
        boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.25)",
      }}
    >
      <span className="block" style={{ width: size * 0.78, height: size * 0.78 }}>
        <PieceSvg code={botPiece(bot.rating)} />
      </span>
    </span>
  );
}

/* ───────────────────────── material ───────────────────────── */

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const START: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };

/** Pieces each side has captured, and the material difference (positive = White ahead). */
export function material(fen: string) {
  const board = fen.split(" ")[0];
  const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } } as Record<
    "w" | "b",
    Record<string, number>
  >;
  for (const ch of board) {
    const lower = ch.toLowerCase();
    if (!(lower in START)) continue;
    count[ch === lower ? "b" : "w"][lower]++;
  }
  const captured = { w: [] as PieceCode[], b: [] as PieceCode[] }; // pieces captured BY that color
  let diff = 0;
  for (const t of ["q", "r", "b", "n", "p"]) {
    const missingBlack = Math.max(0, START[t] - count.b[t]);
    const missingWhite = Math.max(0, START[t] - count.w[t]);
    for (let i = 0; i < missingBlack; i++) captured.w.push(`b${t.toUpperCase()}` as PieceCode);
    for (let i = 0; i < missingWhite; i++) captured.b.push(`w${t.toUpperCase()}` as PieceCode);
    diff += (count.w[t] - count.b[t]) * VALUES[t];
  }
  return { captured, diff };
}

export function CapturedPieces({ pieces, advantage }: { pieces: PieceCode[]; advantage: number }) {
  return (
    <span className="flex min-w-0 items-center">
      <span className="flex items-center">
        {pieces.map((p, i) => (
          <span
            key={i}
            className="-mr-1.5 inline-block h-[18px] w-[18px] opacity-90"
            style={{ marginLeft: i > 0 && pieces[i - 1] !== p ? 6 : 0 }}
          >
            <PieceSvg code={p} />
          </span>
        ))}
      </span>
      {advantage > 0 && <span className="ml-3 text-xs font-medium text-muted tabular">+{advantage}</span>}
    </span>
  );
}

/* ───────────────────────── clock ───────────────────────── */

export function formatClock(ms: number) {
  const clamped = Math.max(0, ms);
  const total = Math.floor(clamped / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (clamped < 20000) return `${m}:${String(s).padStart(2, "0")}.${Math.floor((clamped % 1000) / 100)}`;
  if (m >= 60) return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function Clock({ ms, active, low }: { ms: number; active: boolean; low: boolean }) {
  return (
    <motion.span
      animate={{ scale: active ? 1 : 0.98 }}
      className={`min-w-[92px] rounded-[10px] border px-3 py-1.5 text-right font-mono text-lg font-semibold tabular transition-[background-color,color,border-color,box-shadow] duration-300 ${
        active
          ? low
            ? "border-danger bg-danger text-white shadow-[0_0_24px_-4px_var(--danger)]"
            : "border-transparent bg-text text-bg shadow-[0_8px_24px_-10px_rgb(0_0_0/0.6)]"
          : "border-line bg-surface-2/70 text-muted"
      }`}
    >
      {formatClock(ms)}
    </motion.span>
  );
}

export function PlayerBar({
  avatar,
  name,
  rating,
  captured,
  advantage,
  clock,
  thinking,
}: {
  avatar: React.ReactNode;
  name: string;
  rating?: string | number;
  captured: PieceCode[];
  advantage: number;
  clock?: React.ReactNode;
  thinking?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      {avatar}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm">
          <span className="truncate font-semibold">{name}</span>
          {rating !== undefined && <span className="text-muted tabular">({rating})</span>}
          {thinking && (
            <span className="flex gap-0.5" aria-label="Thinking">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="h-1 w-1 rounded-full bg-accent"
                  animate={{ opacity: [0.2, 1, 0.2] }}
                  transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
                />
              ))}
            </span>
          )}
        </div>
        <div className="mt-0.5 h-[18px]">
          <CapturedPieces pieces={captured} advantage={advantage} />
        </div>
      </div>
      {clock}
    </div>
  );
}
