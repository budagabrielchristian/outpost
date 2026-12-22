"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { Lock, Sparkles } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { CLASS_META } from "@/lib/engine/review";

const PREVIEW: { cls: keyof typeof CLASS_META; n: number }[] = [
  { cls: "brilliant", n: 1 },
  { cls: "best", n: 14 },
  { cls: "good", n: 9 },
  { cls: "inaccuracy", n: 3 },
  { cls: "mistake", n: 2 },
  { cls: "blunder", n: 1 },
];

/** Shown instead of game review for guests: what review gives, and that it needs an account. */
export function AccountGate({ gameSaved }: { gameSaved?: boolean }) {
  return (
    <div className="mx-auto grid min-h-[calc(100dvh-8rem)] max-w-5xl items-center gap-10 p-5 md:grid-cols-2 md:p-10">
      <div className="rise">
        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-accent">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Game review
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-balance md:text-[42px] md:leading-[1.1]">Game review needs a free account</h1>
        <p className="mt-4 max-w-md leading-relaxed text-muted">
          Review runs Stockfish on every move, grades each one, estimates how strong you played, and lets the AI coach explain the key moments.
          It&apos;s tied to your account so your reviews are saved and your coach can see them.
        </p>
        {gameSaved && <p className="mt-3 max-w-md text-sm text-muted">Your game is kept in this browser and moves to your account when you sign up.</p>}
        <div className="mt-7 flex flex-wrap gap-2">
          <Link href="/signup" className={buttonClass("primary", "lg")}>
            <Sparkles size={16} /> Create a free account
          </Link>
          <Link href="/login?next=/review" className={buttonClass("ghost", "lg")}>
            I have one
          </Link>
        </div>
      </div>

      {/* a blurred look at a finished review */}
      <motion.div
        initial={{ opacity: 0, y: 20, rotate: 2 }}
        animate={{ opacity: 1, y: 0, rotate: 0 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
        className="relative"
        aria-hidden
      >
        <div className="card rounded-3xl p-5 [filter:blur(1.5px)] select-none">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[#ececec] px-3 py-2.5 text-[#1a1a1a]">
              <p className="text-xs opacity-70">You</p>
              <p className="text-2xl font-semibold tabular">84.6</p>
              <p className="mt-1 border-t border-black/10 pt-1 text-xs">
                <span className="opacity-60">Played like </span>
                <b>~1450</b>
              </p>
            </div>
            <div className="rounded-xl bg-[#2a2a2f] px-3 py-2.5 text-white">
              <p className="text-xs opacity-70">Opponent</p>
              <p className="text-2xl font-semibold tabular">71.2</p>
              <p className="mt-1 border-t border-white/15 pt-1 text-xs">
                <span className="opacity-60">Played like </span>
                <b>~1200</b>
              </p>
            </div>
          </div>
          <div className="mt-4 space-y-1.5">
            {PREVIEW.map((p) => (
              <div key={p.cls} className="flex items-center justify-between text-sm">
                <span className="text-muted">{CLASS_META[p.cls].label}</span>
                <span className="font-medium tabular" style={{ color: CLASS_META[p.cls].color }}>
                  {p.n}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-xl border border-line bg-surface-2 p-3 text-sm leading-relaxed text-muted">
            <p className="font-medium text-text">AI coach</p>
            Move 18 was the turning point: Qd2 let the knight jump to e4. Rxe6 first would have kept the pressure on…
          </div>
        </div>
        <div className="absolute inset-0 grid place-items-center">
          <motion.span
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.6, type: "spring", stiffness: 260, damping: 16 }}
            className="grid h-14 w-14 place-items-center rounded-2xl border border-accent/30 bg-bg/80 text-accent shadow-[0_0_50px_-8px_var(--accent-glow)] backdrop-blur"
          >
            <Lock size={22} />
          </motion.span>
        </div>
      </motion.div>
    </div>
  );
}
