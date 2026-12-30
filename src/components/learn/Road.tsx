"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Check, Target } from "lucide-react";
import { Button, buttonClass } from "@/components/ui";
import { dayKey, streakNow } from "@/lib/daily";
import { useRatings } from "@/lib/data/progress";
import { useDaily } from "@/lib/data/useDaily";
import { useLearn } from "@/lib/data/useLearn";
import { chapterDone, chapterFor, ENDLESS, levelOf, nextStop, ROAD, TOP, type Learn, type Stop } from "@/lib/learn";
import { CHAPTERS } from "@/lib/learn-index";
import { ChapterArt } from "./ChapterArt";
import { pieceOf, walks, type Point, type Walk } from "./walk";
import { Walker } from "./Walker";

const lessonHref = (id: string) => `/learn/lesson?id=${id}`;
const chapterId = (i: number) => `chapter-${CHAPTERS[i].id}`;

type RoadState = ReturnType<typeof useLearn>;

/** The whole road on its own page. It opens at the player's stop. */
export function LearnRoad() {
  const road = useLearn();
  const [learn, , , shown] = road;
  return (
    <>
      {(!shown || !learn.placed) && (
        <div className="mb-10">
          <RoadNow road={road} />
        </div>
      )}
      <Road road={road} whole />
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

/* ───────────────────────── the road ───────────────────────── */

/**
 * One path over a long board. Every chapter is walked by its own piece, so the road bends the way that piece moves.
 * `whole` is the full road; without it (Home) only the chapter being played and the gate to the next one.
 */
export function Road({ road, whole = false }: { road: RoadState; whole?: boolean }) {
  const [learn, , , shown] = road;
  const [cols, setCols] = useState<number | null>(null);
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setCols(e.contentRect.width < 520 ? 3 : e.contentRect.width < 740 ? 5 : 6));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const next = nextStop(learn);
  const now = learn.placed ? next : null;
  const ready = shown && cols !== null;
  const nowId = now?.id;

  // Open at the player's stop, or at the chapter in the address.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!whole || !ready) return;
    if (!nowId) {
      // The start is chosen on this page: glide to the first stop instead of opening there.
      opened.current = "";
      return;
    }
    if (opened.current === nowId) return;
    const first = opened.current === null;
    opened.current = nowId;
    const chapter = first && window.location.hash ? document.getElementById(window.location.hash.slice(1)) : null;
    if (chapter) chapter.scrollIntoView({ block: "start", behavior: "instant" });
    else toStop(nowId, first ? "instant" : "smooth", !first);
  }, [whole, ready, nowId]);

  if (!ready)
    return (
      <div ref={measure}>
        <div className="skeleton h-[40rem]" aria-busy />
      </div>
    );

  const plan = walks(cols);
  const at = now === ENDLESS ? CHAPTERS.length - 1 : (now?.chapter ?? 0);
  const list = whole ? CHAPTERS.map((_, i) => i) : [at];
  return (
    <div ref={measure} style={{ ["--cols" as string]: cols }} className="@container relative">
      <Rail learn={learn} now={now} whole={whole} />
      <ol aria-label="Chapters" className="[--sq:calc(100cqw/var(--cols))]">
        {list.map((i) => (
          <Chapter key={CHAPTERS[i].id} index={i} learn={learn} now={now} plan={plan} cols={cols} whole={whole} />
        ))}
        {!whole && now !== ENDLESS && at + 1 < CHAPTERS.length && (
          <li>
            <Gate index={at + 1} learn={learn} now={now} />
          </li>
        )}
        {(whole || at === CHAPTERS.length - 1) && <Top now={now} col={plan.at(-1)!.at.at(-1)![0]} whole={whole} />}
      </ol>
      {(!whole || now) && (
        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold">
          {!whole && (
            <Link href="/learn" className="inline-flex items-center gap-2 py-1 hover:text-accent">
              See the whole road <ArrowRight size={16} />
            </Link>
          )}
          {now && (
            <Link href={lessonHref("level")} className="py-1 text-muted hover:text-text hover:underline">
              Take the level test again
            </Link>
          )}
        </div>
      )}
      {whole && nowId && <BackToStop key={`${nowId}-${cols}`} id={nowId} />}
    </div>
  );
}

function toStop(id: string, behavior: ScrollBehavior, focus: boolean) {
  const el = document.getElementById(`stop-${id}`);
  if (!el) return;
  // The stop sits a little above the middle, so the lesson card under it is in view too.
  const y = el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.3;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: Math.max(0, y), behavior: reduce ? "instant" : behavior });
  if (focus) el.querySelector("a")?.focus({ preventScroll: true });
}

/** All twelve chapters in one row: where you are, and a way to jump around. Stays on top of the whole road. */
function Rail({ learn, now, whole }: { learn: Learn; now: Stop | null; whole: boolean }) {
  const [daily] = useDaily();
  const [today] = useState(() => dayKey());
  const streak = streakNow(daily, today);
  return (
    <nav aria-label="Chapters on the road" className={whole ? "sticky top-12 z-[15] bg-bg pt-3 pb-3 md:top-0" : "pb-4"}>
      {whole && now && (
        <p className="mb-2 flex justify-between gap-4 text-sm font-semibold">
          <span>
            Level <span className="tabular">{levelOf(learn)}</span>
          </span>
          <span>
            <span className="tabular">{streak}</span> {streak === 1 ? "day in a row" : "days in a row"}
          </span>
        </p>
      )}
      <ol className="grid grid-cols-12 gap-[3px]">
        {CHAPTERS.map((c, i) => {
          const size = ROAD[i].length;
          const done = chapterDone(learn, i);
          const current = !!now && now !== ENDLESS && now.chapter === i;
          const ahead = !now || (now !== ENDLESS && i > now.chapter);
          const look = done === size ? "bg-accent text-accent-ink" : current ? "bg-text text-bg" : ahead ? "bg-surface text-muted" : "bg-surface-3 text-text";
          return (
            <li key={c.id}>
              <Link
                href={whole ? `#${chapterId(i)}` : `/learn#${chapterId(i)}`}
                title={c.title}
                aria-current={current ? "step" : undefined}
                aria-label={`Chapter ${i + 1}, ${c.title}. ${done} of ${size} done`}
                className={`relative grid h-10 place-items-center font-bold tabular transition-transform hover:-translate-y-0.5 ${look}`}
              >
                {i + 1}
                {current && done > 0 && <span className="absolute bottom-0 left-0 h-1.5 bg-accent" style={{ width: `${(100 * done) / size}%` }} />}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The poster at the start of a chapter. The road runs in at the top and out at the bottom. */
function Gate({ index, learn, now }: { index: number; learn: Learn; now: Stop | null }) {
  const c = CHAPTERS[index];
  const size = ROAD[index].length;
  const done = chapterDone(learn, index);
  const locked = !now || (now !== ENDLESS && index > now.chapter);
  const current = !!now && now !== ENDLESS && now.chapter === index;
  const look = current ? "bg-text text-bg" : locked ? "bg-surface" : "bg-surface-3";
  const quiet = current ? "" : "text-muted";
  return (
    <div className={`relative flex items-stretch justify-between gap-3 overflow-hidden ${look}`}>
      <div className="min-w-0 flex-1 py-6 pl-5 @2xl:py-8 @2xl:pl-8">
        <p className={`text-sm font-semibold ${quiet}`}>
          Chapter {index + 1}, {c.elo ? `level ${c.elo}` : "from zero"}
        </p>
        <h3 className="display mt-2 text-4xl @md:text-5xl @2xl:text-7xl">{c.title}</h3>
        <p className={`mt-3 max-w-md text-sm @2xl:text-base ${quiet}`}>{c.about}</p>
        {!locked && (
          <p className="mt-3 text-sm font-semibold">{done === size ? "Finished" : done || current ? `${done} of ${size} done` : "Skipped, open whenever you like"}</p>
        )}
        {locked && now && (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href={lessonHref(`test-${index}`)} aria-label={`Jump to ${c.title} with a short test`} className={buttonClass("secondary", "md")}>
              Jump here
            </Link>
            <span className="text-sm text-muted">Pass a short test first.</span>
          </div>
        )}
      </div>
      <div className={`flex w-[34%] shrink-0 items-end p-3 @2xl:w-[36%] @2xl:p-6 ${current || done === size ? "bg-accent" : "bg-mark-mid"}`}>
        <ChapterArt chapter={index} className="w-full" />
      </div>
    </div>
  );
}

const PAD = 0.3;

function Chapter({ index, learn, now, plan, cols, whole }: { index: number; learn: Learn; now: Stop | null; plan: Walk[]; cols: number; whole: boolean }) {
  const stops = ROAD[index];
  const w = plan[index];
  const current = !!now && now !== ENDLESS && now.chapter === index;
  const locked = !now || (now !== ENDLESS && index > now.chapter);
  const on = current ? stops.findIndex((s) => s.id === now.id) : -1;
  const height = w.rows + 2 * PAD;
  // The card with the next lesson opens right under the player's row; the board goes on below it.
  const cut = on >= 0 && whole ? PAD + w.at[on][1] + 1 : height;
  const finished = chapterDone(learn, index) === stops.length;

  const line: Point[] = [[w.at[0][0] + 0.5, 0]];
  let walked = finished ? Infinity : 0;
  w.at.forEach(([c, r], i) => {
    const via = w.via[i];
    if (via) line.push([via[0] + 0.5, PAD + via[1] + 0.5]);
    line.push([c + 0.5, PAD + r + 0.5]);
    if (i === on) walked = line.length;
  });
  line.push([w.at.at(-1)![0] + 0.5, height]);
  const path = (points: Point[]) => points.map((p) => p.join(",")).join(" ");

  const part = (top: number, bottom: number) => (
    <BoardPart cols={cols} top={top} height={bottom - top} line={path(line)} walked={path(line.slice(0, walked))}>
      {stops.map((stop, i) => {
        const [c, r] = w.at[i];
        if (PAD + r < top || PAD + r >= bottom) return null;
        const state = learn.done[stop.id] !== undefined ? "done" : i === on ? "now" : locked || current ? "locked" : "open";
        const via = w.via[i];
        const before = i ? stops[i - 1] : index ? ROAD[index - 1].at(-1) : undefined;
        return (
          <li
            key={stop.id}
            id={`stop-${stop.id}`}
            className="absolute p-[calc(var(--sq)*0.05)]"
            style={{ left: `${(100 * c) / cols}%`, top: `${(100 * (PAD + r - top)) / (bottom - top)}%`, width: "var(--sq)", height: "var(--sq)", zIndex: state === "now" ? 10 : undefined }}
          >
            <Tile stop={stop} state={state} named={!whole}>
              {state === "now" && (
                <Walker
                  key={cols}
                  id={stop.id}
                  prev={before && learn.done[before.id] !== undefined ? before.id : undefined}
                  code={pieceOf(index)}
                  was={i || !index ? pieceOf(index) : pieceOf(index - 1)}
                  via={via && [via[0] - c, via[1] - r]}
                />
              )}
            </Tile>
          </li>
        );
      })}
    </BoardPart>
  );

  return (
    <li id={chapterId(index)} className="scroll-mt-36 md:scroll-mt-24">
      <Gate index={index} learn={learn} now={now} />
      {part(0, cut)}
      {cut < height && (
        <>
          <NextCard stop={stops[on]} col={w.at[on][0]} />
          {part(cut, height)}
        </>
      )}
    </li>
  );
}

function BoardPart({ cols, top, height, line, walked, children }: { cols: number; top: number; height: number; line: string; walked: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <div className="relative" style={{ height: `calc(var(--sq) * ${height})` }}>
      <svg aria-hidden viewBox={`0 ${top} ${cols} ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <pattern id={id} y={PAD} width="2" height="2" patternUnits="userSpaceOnUse">
          <path d="M0 0h1v1h1v1h-1v-1h-1z" className="fill-surface" />
        </pattern>
        <rect y={top} width={cols} height={height} fill={`url(#${id})`} />
        <polyline points={line} fill="none" strokeWidth="0.13" className="stroke-line-strong" />
        <polyline points={walked} fill="none" strokeWidth="0.13" className="stroke-accent" />
      </svg>
      <ol>{children}</ol>
    </div>
  );
}

const NAME = "display block text-[length:clamp(15px,calc(var(--sq)*0.148),24px)] leading-[0.95]";

type State = "done" | "now" | "locked" | "open";

/** One stop: a square big enough to hold its own name. */
function Tile({ stop, state, named = false, children }: { stop: Stop; state: State; named?: boolean; children?: React.ReactNode }) {
  const look = {
    done: "bg-accent text-accent-ink hover:bg-accent-strong",
    now: "bg-text text-bg",
    open: "bg-bg text-text outline-2 -outline-offset-2 outline-text hover:bg-text hover:text-bg",
    locked: "bg-surface-3 text-muted",
  }[state];
  const box = `relative flex h-full w-full flex-col justify-between p-[calc(var(--sq)*0.07)] ${look}`;
  if (state === "now")
    return (
      <Link href={lessonHref(stop.id)} aria-current="step" aria-label={`Start ${stop.title}`} className={`${box} group`}>
        <span className={`mx-auto block aspect-square transition-transform duration-300 ease-out-expo group-hover:-translate-y-[6%] ${named ? "h-[62%]" : "h-full"}`}>{children}</span>
        {named && <span className={NAME}>{stop.title}</span>}
      </Link>
    );
  const inner = (
    <>
      <span aria-hidden className="block h-[calc(var(--sq)*0.2)]">
        {state === "done" ? (
          <Check strokeWidth={3.5} className="h-full w-auto" />
        ) : stop.own ? (
          <Target strokeWidth={2.25} className="h-full w-auto" />
        ) : null}
      </span>
      <span className={NAME}>{stop.title}</span>
      {/* Lessons made from the player's own games wear a frame. */}
      {stop.own && <span aria-hidden className="pointer-events-none absolute inset-[calc(var(--sq)*0.03)] border-2 border-current opacity-60" />}
    </>
  );
  if (state === "locked")
    return (
      <div className={box}>
        {inner}
        <span className="sr-only">, locked</span>
      </div>
    );
  return (
    <Link href={lessonHref(stop.id)} className={`${box} transition-colors`}>
      {inner}
      {state === "done" && <span className="sr-only">, done</span>}
    </Link>
  );
}

/** The next lesson, opened under the square the piece stands on. */
function NextCard({ stop, col }: { stop: Stop; col: number }) {
  const place = ROAD[stop.chapter].findIndex((s) => s.id === stop.id) + 1;
  return (
    <div className="relative z-[11]">
      <span aria-hidden className="absolute bottom-full h-[calc(var(--sq)*0.12)] w-[calc(var(--sq)*0.3)] bg-accent [clip-path:polygon(50%_0,100%_100%,0_100%)]" style={{ left: `calc(var(--sq) * ${col + 0.35})` }} />
      <section aria-label="Your next lesson" className="slab on-amber flex flex-wrap items-end justify-between gap-x-8 gap-y-5 bg-accent p-5 text-accent-ink @2xl:p-8">
        <div className="min-w-0">
          <p className="font-semibold">{stop === ENDLESS ? "New positions every time" : `Lesson ${place} of ${ROAD[stop.chapter].length}`}</p>
          <h4 className="display mt-2 text-5xl @2xl:text-7xl">{stop.title}</h4>
          {stop.own && stop !== ENDLESS && <p className="mt-3 max-w-md font-medium">Made for you, from what you got wrong.</p>}
        </div>
        <Link href={lessonHref(stop.id)} className="btn btn-ink inline-flex h-14 items-center gap-2 px-8 text-lg font-semibold">
          Start <ArrowRight size={19} />
        </Link>
      </section>
    </div>
  );
}

/** Where the road ends, and the endless lessons begin. */
function Top({ now, col, whole }: { now: Stop | null; col: number; whole: boolean }) {
  const here = now === ENDLESS;
  return (
    <li>
      {here && (
        <div className="relative h-(--sq) bg-surface">
          <div id={`stop-${ENDLESS.id}`} className="absolute top-0 h-(--sq) w-(--sq) p-[calc(var(--sq)*0.05)]" style={{ left: `calc(var(--sq) * ${col})` }}>
            <Tile stop={ENDLESS} state="now">
              <Walker id={ENDLESS.id} prev={ROAD.at(-1)!.at(-1)!.id} code="wK" was="wK" />
            </Tile>
          </div>
        </div>
      )}
      {here && whole && <NextCard stop={ENDLESS} col={col} />}
      <div className={`px-5 py-8 @2xl:px-8 ${here ? "bg-text text-bg" : "bg-surface"}`}>
        <p className="display text-7xl tabular @2xl:text-9xl">{TOP}</p>
        <p className={`mt-3 max-w-md text-sm @2xl:text-base ${here ? "" : "text-muted"}`}>
          {here ? "You walked the whole road. Every finished lesson is still open." : "The end of the road. After this, lessons keep coming from your own games."}
        </p>
      </div>
    </li>
  );
}

/** Shows up when the player has scrolled away from their stop. */
function BackToStop({ id }: { id: string }) {
  const [away, setAway] = useState<"up" | "down" | null>(null);
  useEffect(() => {
    const el = document.getElementById(`stop-${id}`);
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setAway(e.isIntersecting ? null : e.boundingClientRect.top < 0 ? "up" : "down"), { rootMargin: "200px 0px 200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [id]);
  return (
    <div className="pointer-events-none sticky bottom-20 z-[15] mt-4 flex h-12 justify-center md:bottom-6">
      {away && (
        <button onClick={() => toStop(id, "smooth", true)} className="btn btn-primary pointer-events-auto inline-flex h-12 items-center gap-2 px-5 font-semibold">
          {away === "up" ? <ArrowUp size={18} /> : <ArrowDown size={18} />} Back to your stop
        </button>
      )}
    </div>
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
