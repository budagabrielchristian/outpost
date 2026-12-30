"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, ChevronDown, Lock, Target } from "lucide-react";
import { Button, buttonClass } from "@/components/ui";
import { dayKey, streakNow } from "@/lib/daily";
import { useRatings } from "@/lib/data/progress";
import { useDaily } from "@/lib/data/useDaily";
import { useLearn } from "@/lib/data/useLearn";
import { chapterDone, chapterFor, ENDLESS, levelOf, nextStop, ROAD, TOP, type Learn, type Stop } from "@/lib/learn";
import { CHAPTERS } from "@/lib/learn-index";
import type { Preset } from "@/lib/preset-avatar";

const Piece = dynamic(() => import("@/components/profile/PieceAvatar"));

/** The road walks like a bishop: one square over, one square down. */
const WALK = [0, 1, 2, 3, 2, 1];
/** The piece on the road grows with the chapters, from pawn to king. */
const RANKS: Preset["code"][] = ["wP", "wP", "wN", "wN", "wB", "wB", "wR", "wR", "wR", "wQ", "wQ", "wK"];

const lessonHref = (id: string) => `/learn/lesson?id=${id}`;

type RoadState = ReturnType<typeof useLearn>;

/** The whole road on its own page. */
export function LearnRoad() {
  const road = useLearn();
  return (
    <>
      <RoadNow road={road} />
      <div className="mt-10">
        <Road road={road} />
      </div>
    </>
  );
}

/** What to do now: pick a start, or go on with the next lesson. */
export function RoadNow({ road }: { road: RoadState }) {
  const [learn, setLearn, , shown] = road;
  const [daily] = useDaily();
  const [ratings] = useRatings();
  const [today] = useState(() => dayKey());
  if (!shown) return <div className="skeleton h-64" aria-busy />;
  if (!learn.placed) {
    const played = ratings.puzzles.games > 0 || ratings.bots.games > 0;
    const rating = Math.round(ratings.puzzles.games > 0 ? ratings.puzzles.r : ratings.bots.r);
    const begin = (start: number) => setLearn((l) => ({ ...l, placed: true, start }));
    return (
      <section className="slab on-amber bg-accent p-6 text-accent-ink md:p-10">
        <h2 className="display text-5xl md:text-7xl">Where do you start?</h2>
        <p className="mt-3 max-w-lg font-medium">Twelve chapters, from the first move to {TOP}. You can change this at any time.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          {played && (
            <button onClick={() => begin(chapterFor(rating))} className="btn btn-ink inline-flex h-12 items-center px-5 font-semibold">
              At my rating, {rating}
            </button>
          )}
          <Link href={lessonHref("level")} className={`btn ${played ? "btn-ink-line" : "btn-ink"} inline-flex h-12 items-center px-5 font-semibold`}>
            Find my level
          </Link>
          <button onClick={() => begin(0)} className="btn btn-ink-line inline-flex h-12 items-center px-5 font-semibold">
            I&apos;m new to chess
          </button>
        </div>
      </section>
    );
  }
  const next = nextStop(learn);
  const streak = streakNow(daily, today);
  return (
    <section className="slab on-amber flex flex-wrap items-end justify-between gap-x-10 gap-y-6 bg-accent p-6 text-accent-ink md:p-8">
      <div>
        <p className="font-semibold">
          {next === ENDLESS ? "You finished the road" : `Chapter ${next.chapter + 1}: ${CHAPTERS[next.chapter].title}`}
        </p>
        <h2 className="display mt-2 text-5xl md:text-7xl">{next.title}</h2>
        <Link href={lessonHref(next.id)} className="btn btn-ink mt-6 inline-flex h-12 items-center gap-2 px-6 font-semibold">
          Start <ArrowRight size={17} />
        </Link>
      </div>
      <dl className="flex gap-8">
        <div className="flex flex-col-reverse">
          <dt className="text-sm font-semibold">level</dt>
          <dd className="display text-6xl tabular">{levelOf(learn)}</dd>
        </div>
        <div className="flex flex-col-reverse">
          <dt className="text-sm font-semibold">{streak === 1 ? "day in a row" : "days in a row"}</dt>
          <dd className="display text-6xl tabular">{streak}</dd>
        </div>
      </dl>
    </section>
  );
}

export function Road({ road }: { road: RoadState }) {
  const [learn, , , shown] = road;
  const now = nextStop(learn);
  const [open, setOpen] = useState<number | null | undefined>(undefined);
  if (!shown) return <div className="skeleton h-[40rem]" aria-busy />;
  const at = learn.placed ? (now === ENDLESS ? -1 : now.chapter) : -1;
  const shownChapter = open === undefined ? at : open;
  return (
    <div>
      <ol className="border-b border-line" aria-label="Chapters">
        {CHAPTERS.map((c, i) => (
          <Chapter key={c.id} index={i} learn={learn} now={learn.placed ? now : null} open={shownChapter === i} onToggle={() => setOpen(shownChapter === i ? null : i)} />
        ))}
      </ol>
      {learn.placed && (
        <Link href={lessonHref("level")} className="mt-4 inline-block text-sm font-medium text-muted hover:text-text hover:underline">
          Take the level test again
        </Link>
      )}
    </div>
  );
}

function Chapter({ index, learn, now, open, onToggle }: { index: number; learn: Learn; now: Stop | null; open: boolean; onToggle: () => void }) {
  const c = CHAPTERS[index];
  const reduce = useReducedMotion();
  const done = chapterDone(learn, index);
  const size = ROAD[index].length;
  const locked = !now || (now !== ENDLESS && index > now.chapter);
  const current = now?.chapter === index && now !== ENDLESS;
  return (
    <li className="border-t border-line">
      <h3>
        <button onClick={onToggle} aria-expanded={open} className="group flex w-full items-center gap-4 py-4 text-left md:gap-6">
          <span className={`display w-14 shrink-0 text-3xl tabular md:w-20 md:text-4xl ${current ? "text-accent" : "text-muted"}`}>{c.elo}</span>
          <span className="min-w-0 flex-1">
            <span className={`display block text-3xl transition-colors group-hover:text-accent md:text-4xl ${locked ? "text-muted" : ""}`}>{c.title}</span>
            <span className="mt-1 block text-sm font-normal text-muted">
              {done === size ? "Finished" : done ? `${done} of ${size} done` : !locked && !current ? "Skipped, open whenever you like" : c.about}
            </span>
          </span>
          {done === size ? <Check size={20} className="shrink-0 text-accent" /> : locked ? <Lock size={17} className="shrink-0 text-faint" /> : null}
          <ChevronDown size={18} className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={reduce ? false : { height: 0 }} animate={{ height: "auto" }} exit={reduce ? undefined : { height: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden">
            {locked && now && (
              <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3 bg-surface px-5 py-4">
                <p className="text-sm">Know this already? Pass a short test and start here.</p>
                <Link href={lessonHref(`test-${index}`)} className={buttonClass("secondary", "sm")}>
                  Jump here
                </Link>
              </div>
            )}
            <ol className="pt-1 pb-8 [--sq:3.25rem] md:[--sq:4.5rem]">
              {ROAD[index].map((s, i) => (
                <Square key={s.id} stop={s} at={i} state={learn.done[s.id] !== undefined ? "done" : now?.id === s.id ? "now" : locked || current ? "locked" : "open"} />
              ))}
            </ol>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

function Square({ stop, at, state }: { stop: Stop; at: number; state: "done" | "now" | "locked" | "open" }) {
  const box = {
    done: "bg-accent text-accent-ink",
    now: "bg-surface-2 outline-3 -outline-offset-3 outline-accent",
    open: "bg-surface-2 text-text",
    locked: "bg-surface text-faint",
  }[state];
  const inner = (
    <>
      <span className={`grid h-(--sq) w-(--sq) shrink-0 place-items-center ${box}`}>
        {state === "now" ? (
          <motion.span className="block h-4/5 w-4/5" initial={{ y: "-60%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 380, damping: 22, delay: 0.15 }}>
            <Piece code={RANKS[stop.chapter]} />
          </motion.span>
        ) : state === "done" ? (
          <Check size={24} strokeWidth={3} />
        ) : stop.own ? (
          <Target size={20} />
        ) : state === "locked" ? (
          <Lock size={16} />
        ) : null}
      </span>
      <span className="min-w-0 pl-4">
        <span className={`block leading-tight ${state === "now" ? "text-lg font-bold" : state === "locked" ? "text-muted" : "font-semibold"}`}>{stop.title}</span>
        {state === "now" && <span className="text-sm font-semibold text-accent">Start</span>}
      </span>
    </>
  );
  const row = "flex items-center";
  return (
    <li style={{ marginLeft: `calc(var(--sq) * ${WALK[at % WALK.length]})` }}>
      {state === "locked" ? (
        <div className={row}>{inner}</div>
      ) : (
        <Link href={lessonHref(stop.id)} className={`${row} transition-colors hover:text-accent`}>
          {inner}
        </Link>
      )}
    </li>
  );
}

export function RoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-md p-10">
      <p className="font-semibold">The lesson didn&apos;t load. Check your connection.</p>
      <Button className="mt-5" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
