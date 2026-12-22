"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, CloudOff, Minus, Sparkles } from "lucide-react";
import { Button, buttonClass } from "@/components/ui";
import { AnimatedNumber } from "@/components/fx/AnimatedNumber";
import { useIsGuest } from "@/lib/data/session";
import { useGames } from "@/lib/data/games";
import { usePuzzleStats } from "@/lib/puzzles";
import { useRepertoires } from "@/lib/data/repertoire";

const HIDE_KEY = "outpost.guestPanel.hiddenUntil";

const ROWS: { label: string; guest: boolean | string }[] = [
  { label: "Play the bots, puzzles and openings", guest: true },
  { label: "Progress saved", guest: "This browser only" },
  { label: "Game review with engine and AI coach", guest: false },
  { label: "Rating placement", guest: false },
  { label: "Join a coach: lessons and homework", guest: false },
  { label: "Leagues and live games", guest: false },
];

/** For guests: what they'd lose, and what an account adds. Easy to dismiss. */
export function GuestPanel() {
  const guest = useIsGuest();
  const { games } = useGames();
  const [stats] = usePuzzleStats();
  const [reps] = useRepertoires();
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the dismissal from this browser
    setHidden(Number(localStorage.getItem(HIDE_KEY) ?? 0) > Date.now());
  }, []);

  const lines = reps.reduce((a, r) => a + r.lines.length, 0);
  const atRisk = [
    { n: games.length, label: games.length === 1 ? "game" : "games" },
    { n: stats.solved, label: "puzzles solved" },
    { n: lines, label: lines === 1 ? "opening line" : "opening lines" },
  ].filter((x) => x.n > 0);

  return (
    <AnimatePresence>
      {guest && !hidden && (
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, height: 0, marginTop: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="card relative mt-4 overflow-hidden rounded-2xl"
        >
          <div className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,var(--accent-glow),transparent)] opacity-70" />
          <div className="relative grid gap-6 p-6 md:p-7 xl:grid-cols-[1fr_1.1fr]">
            <div className="flex flex-col">
              <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-muted">
                <CloudOff size={13} /> Playing as a guest
              </p>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-[-0.03em] text-balance">
                {atRisk.length ? "Your progress lives only in this browser" : "Keep what you play"}
              </h2>
              {atRisk.length > 0 ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {atRisk.map((x) => (
                    <span key={x.label} className="rounded-xl border border-line bg-surface-2/70 px-3 py-2">
                      <span className="text-lg font-semibold tabular"><AnimatedNumber value={x.n} /></span> <span className="text-sm text-muted">{x.label}</span>
                    </span>
                  ))}
                </div>
              ) : null}
              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
                Clear your browser data or switch devices and it&apos;s gone. A free account saves it, and unlocks game review. Everything you&apos;ve
                done so far comes with you.
              </p>
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
                <Link href="/signup" className={buttonClass("primary")}>
                  <Sparkles size={15} /> Create a free account
                </Link>
                <Button
                  variant="ghost"
                  onClick={() => {
                    localStorage.setItem(HIDE_KEY, String(Date.now() + 3 * 86_400_000));
                    setHidden(true);
                  }}
                >
                  Not now
                </Button>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-surface/60">
              <div className="grid grid-cols-[1fr_5rem_5rem] border-b border-line px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-muted">
                <span />
                <span className="text-center">Guest</span>
                <span className="text-center text-accent">Account</span>
              </div>
              {ROWS.map((r, i) => (
                <motion.div
                  key={r.label}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.25 + i * 0.06 }}
                  className="grid grid-cols-[1fr_5rem_5rem] items-center border-b border-line px-4 py-2.5 text-sm last:border-0"
                >
                  <span>{r.label}</span>
                  <span className="grid place-items-center text-center">
                    {r.guest === true ? (
                      <Check size={15} className="text-muted" />
                    ) : r.guest === false ? (
                      <Minus size={15} className="text-faint" />
                    ) : (
                      <span className="text-[11px] leading-tight text-faint">{r.guest}</span>
                    )}
                  </span>
                  <span className="grid place-items-center">
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: 0.4 + i * 0.06, type: "spring", stiffness: 400, damping: 18 }}
                      className="grid h-5 w-5 place-items-center rounded-full bg-accent/15 text-accent"
                    >
                      <Check size={12} strokeWidth={3} />
                    </motion.span>
                  </span>
                </motion.div>
              ))}
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
