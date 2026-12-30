import type { Metadata } from "next";
import Link from "next/link";
import type { Square } from "chess.js";
import { OpeningChart, PhaseFigures, ThemeChart } from "@/components/strengths/charts";
import { StaticBoard } from "@/components/board/StaticBoard";
import { InView } from "@/components/fx/InView";
import { Logo } from "@/components/shell/Logo";
import { BOTS } from "@/lib/engine/bot-data";
import { EXAMPLE_OPENINGS, EXAMPLE_PHASES, EXAMPLE_THEMES, EXAMPLE_USUAL } from "./example";
import { CHAPTERS } from "@/lib/learn-index";
import { MateInTwo } from "./MateInTwo";

// Guests see this page at "/" (see proxy.ts). Signed-in players get their Home there.
export const metadata: Metadata = {
  title: { absolute: "Boardside: learn chess one lesson at a time" },
  description: "Short chess lessons on a real board, from the first move up. Your own mistakes become lessons, and you can add a real coach when you want one.",
  alternates: { canonical: "/" },
};

const COACH = { href: "/signup?as=coach", label: "Sign up as a coach" };
const LEARN = { href: "/learn", label: "Start learning" };
const START = { href: "/signup", label: "Create a free account" };
const wrap = "mx-auto max-w-[1400px] px-5 md:px-10";

// The Opera Game (Morphy, Paris 1858) after 9...b5.
const WHY = { fen: "rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10", last: ["b7", "b5"] as [Square, Square] };

const LESSON = [
  { when: "Before", text: "Get a lesson plan built from the student's latest mistakes, with the positions to show. Change whatever you like." },
  { when: "During", text: "Share one live board. Hand over the pieces, start a game from any position, or watch the student play a bot." },
  { when: "After", text: "Set puzzles, opening lines or bot games as homework, and see when each one is done." },
];

export default function Landing() {
  return (
    <div>
      <header className={`${wrap} flex h-16 items-center justify-between gap-4`}>
        <Link href="/" aria-label="Boardside home">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1 text-sm font-semibold sm:gap-3">
          <Link href="/coaches" className="btn btn-ghost hidden h-10 items-center px-3 sm:inline-flex">
            Find a coach
          </Link>
          <Link href="/login" className="btn btn-ghost inline-flex h-10 items-center px-3">
            Sign in
          </Link>
          <Link href={START.href} className="btn btn-primary hidden h-10 items-center px-4 whitespace-nowrap md:inline-flex">
            {START.label}
          </Link>
        </nav>
      </header>

      <main>
        <section className="on-amber bg-accent text-accent-ink">
          <div className={`${wrap} grid items-center gap-10 py-10 md:min-h-[min(calc(100dvh-4rem),60rem)] md:grid-cols-[3fr_2fr] md:gap-14 md:py-12`}>
            <div>
              <h1 className="text-[clamp(3.6rem,7.9vw,8.4rem)]">Learn chess one lesson at a time</h1>
              <p className="mt-6 max-w-lg text-lg font-medium md:text-xl">
                Start from your first move or from your level. Your own mistakes become lessons. Add a real coach when you want one.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href={LEARN.href} className="btn btn-ink inline-flex h-13 items-center px-6 font-semibold whitespace-nowrap">
                  {LEARN.label}
                </Link>
                <Link href={COACH.href} className="btn btn-ink-line inline-flex h-13 items-center px-6 font-semibold whitespace-nowrap">
                  {COACH.label}
                </Link>
              </div>
            </div>
            <div className="w-full max-w-[min(100%,calc(100dvh-12rem))] md:justify-self-end">
              <MateInTwo />
            </div>
          </div>
        </section>

        <section className={`${wrap} py-20 md:py-28`}>
          <h2 className="display text-5xl md:text-8xl">Climb the road</h2>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Twelve chapters of short lessons. Start at zero, or take a level test and skip what you know. Every chapter has stops made only from what you got wrong.
          </p>
          <ol className="mt-12 border-b border-line md:columns-2 md:gap-14 md:border-b-0">
            {CHAPTERS.map((c) => (
              <li key={c.id} className="flex break-inside-avoid items-baseline gap-5 border-t border-line py-4">
                <span className="display w-16 shrink-0 text-3xl text-muted tabular md:text-4xl">{c.elo}</span>
                <span className="display text-3xl md:text-4xl">{c.title}</span>
              </li>
            ))}
          </ol>
          <Link href={LEARN.href} className="btn btn-secondary mt-10 inline-flex h-13 items-center px-6 font-semibold whitespace-nowrap">
            See the road
          </Link>
        </section>

        <section className={`${wrap} pb-20 md:pb-28`}>
          <h2 className="display text-5xl md:text-8xl">Ask why</h2>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Stockfish finds the mistake. Then ask about it in your own words, in any language, and keep asking until it makes sense.
          </p>
          <div className="mt-12 grid gap-8 md:grid-cols-[2fr_3fr] md:items-center md:gap-14">
            <div className="w-full max-w-md">
              <StaticBoard fen={WHY.fen} lastMove={WHY.last} />
              <p className="mt-3 text-sm text-muted">An example: Morphy&apos;s opponents play 9... b5, Paris 1858</p>
            </div>
            <div>
              <p className="border-l-4 border-accent pl-5 text-2xl font-bold md:text-3xl">Why is 9... b5 wrong? It attacks the bishop.</p>
              <p className="mt-5 max-w-[60ch] pl-6 text-lg leading-relaxed">
                It does, but White doesn&apos;t have to retreat. After 10. Nxb5 cxb5 11. Bxb5+ White has given a knight for two pawns, and your king is stuck
                in the middle while White&apos;s pieces come at it. Get the king safe before you start pushing pawns.
              </p>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-surface">
          <div className={`${wrap} py-20 md:py-28`}>
            <InView amount={0.5}>
              <h2 className="display press text-6xl md:text-[10rem]">Five minutes a day</h2>
            </InView>
            <p className="mt-6 max-w-2xl text-xl md:text-2xl">
              Five positions, picked for you every day: homework your coach set, moves you got wrong in your own games, and the puzzles you find hardest.
            </p>
            <Link href="/today" className="btn btn-secondary mt-8 inline-flex h-13 items-center px-6 font-semibold whitespace-nowrap">
              Try today&apos;s five
            </Link>
          </div>
        </section>

        <section className={`${wrap} py-20 md:py-28`}>
          <h2 className="display max-w-5xl text-5xl md:text-8xl">Coaches see what to teach next</h2>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Every game, puzzle and question adds to one page per student. Amber marks what needs work.
          </p>
          <p className="mt-12 mb-3 text-sm font-medium">Example student</p>
          <PhaseFigures rows={EXAMPLE_PHASES} />
          <div className="mt-12 grid gap-12 md:grid-cols-[3fr_2fr]">
            <div>
              <h3 className="mb-3 text-lg font-bold">Puzzles solved, by theme</h3>
              <ThemeChart rows={EXAMPLE_THEMES} usual={EXAMPLE_USUAL} />
            </div>
            <div>
              <h3 className="mb-3 text-lg font-bold">Score by opening</h3>
              <OpeningChart rows={EXAMPLE_OPENINGS} />
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-surface">
          <div className={`${wrap} py-20 md:py-28`}>
            <h2 className="sr-only">Before, during and after the lesson</h2>
            <dl className="space-y-12 md:space-y-16">
              {LESSON.map((l) => (
                <InView key={l.when} amount={0.6} className="grid items-end gap-3 md:grid-cols-[1fr_1fr] md:gap-12">
                  <dt className="display press text-7xl md:text-[9rem]">{l.when}</dt>
                  <dd className="max-w-md text-lg">{l.text}</dd>
                </InView>
              ))}
            </dl>
          </div>
        </section>

        <section className={`${wrap} py-20 md:py-28`}>
          <h2 className="display text-5xl md:text-8xl">Pick an opponent</h2>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Always someone to play, at your level or above it, plus an opening trainer and a weekly league. You can play the bots without an account.
          </p>
          <ul className="display mt-12 flex flex-wrap gap-x-8 gap-y-4 text-5xl md:gap-x-12 md:text-7xl">
            {BOTS.map((b) => (
              <li key={b.id}>
                <Link href={`/play?bot=${b.id}`} className="group inline-flex items-start gap-1.5 transition-colors hover:text-accent">
                  {b.name}
                  <span className="mt-1 text-lg text-muted tabular group-hover:text-accent md:text-2xl">{b.rating}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="on-amber bg-accent text-accent-ink">
          <div className={`${wrap} py-20 md:py-28`}>
            <h2 className="display text-6xl md:text-[9rem]">Coaching? Start with one student</h2>
            <p className="mt-6 max-w-xl text-lg font-medium">
              Coach accounts are switched on by hand after you sign up. You then get an invite code, your student enters it, and their games show up on your page.
            </p>
            <Link href={COACH.href} className="btn btn-ink mt-8 inline-flex h-13 items-center px-6 font-semibold whitespace-nowrap">
              {COACH.label}
            </Link>
          </div>
        </section>
      </main>

      <footer className={`${wrap} flex flex-wrap items-center justify-between gap-4 py-8 text-sm text-muted`}>
        <Logo />
        <nav className="flex gap-5">
          <Link href="/privacy" className="hover:text-text">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-text">
            Terms
          </Link>
        </nav>
      </footer>
    </div>
  );
}
