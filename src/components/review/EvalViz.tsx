"use client";

import { motion } from "motion/react";
import { formatScore, winPercent } from "@/lib/engine/engine";
import { CLASS_META, type MoveClass } from "@/lib/engine/review";

/** Vertical evaluation bar. White's share grows from the bottom (flipped for Black). */
export function EvalBar({ score, flipped }: { score: number; flipped?: boolean }) {
  const white = winPercent(score);
  const label = formatScore(score).replace("+", "");
  const whiteAhead = score >= 0;
  return (
    <div className="relative w-6 shrink-0 overflow-hidden rounded-[5px] bg-[#3a3a40]" style={{ transform: flipped ? "rotate(180deg)" : undefined }}>
      <motion.div
        className="absolute inset-x-0 bottom-0 bg-[#efefef]"
        initial={false}
        animate={{ height: `${white}%` }}
        transition={{ type: "spring", stiffness: 120, damping: 22 }}
      />
      <span
        className={`absolute inset-x-0 text-center text-[9px] font-bold tabular ${whiteAhead ? "bottom-1 text-[#333]" : "top-1 text-[#eee]"}`}
        style={{ transform: flipped ? "rotate(180deg)" : undefined }}
      >
        {label}
      </span>
    </div>
  );
}

/** Area chart of the evaluation over the game. Click to jump to a move. */
export function EvalGraph({
  evals,
  classes,
  ply,
  onSelect,
}: {
  evals: number[];
  classes?: MoveClass[];
  ply: number;
  onSelect: (ply: number) => void;
}) {
  const W = 600;
  const H = 110;
  const n = Math.max(1, evals.length - 1);
  const x = (i: number) => (i / n) * W;
  const y = (s: number) => H - (winPercent(s) / 100) * H;
  const area = `M0,${H} ` + evals.map((s, i) => `L${x(i)},${y(s)}`).join(" ") + ` L${W},${H} Z`;
  const line = evals.map((s, i) => `${i ? "L" : "M"}${x(i)},${y(s)}`).join(" ");

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="h-[90px] w-full cursor-pointer overflow-visible rounded-lg bg-[#2c2c31]"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        onSelect(Math.round(((e.clientX - rect.left) / rect.width) * n));
      }}
    >
      <path d={area} fill="#ececec" />
      <path d={line} fill="none" stroke="#bdbdbd" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="rgb(128 128 128 / 0.5)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      {classes?.map((c, i) =>
        c === "blunder" || c === "mistake" || c === "brilliant" || c === "miss" ? (
          <circle key={i} cx={x(i + 1)} cy={y(evals[i + 1])} r={3.5} fill={CLASS_META[c].color} vectorEffect="non-scaling-stroke" />
        ) : null,
      )}
      <line x1={x(ply)} x2={x(ply)} y1={0} y2={H} stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function ClassIcon({ cls, size = 16 }: { cls: MoveClass; size?: number }) {
  const meta = CLASS_META[cls];
  return (
    <span
      title={meta.label}
      className="inline-grid shrink-0 place-items-center rounded-full font-extrabold leading-none text-white"
      style={{ width: size, height: size, background: meta.color, fontSize: size * 0.55 }}
    >
      {meta.symbol}
    </span>
  );
}
