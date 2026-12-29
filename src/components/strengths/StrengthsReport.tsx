"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { StaticBoard } from "@/components/board/StaticBoard";
import { buttonClass } from "@/components/ui";
import { NEEDS, openingLink, type Note, type Strengths, type Suggestion } from "@/lib/strengths";
import { SLOT_LABEL } from "@/lib/opening-picks";
import { Chess } from "chess.js";
import { OpeningChart, PhaseFigures, ThemeChart } from "./charts";

/** The whole picture of one player. `own`: shown to the player, with links to train. Coaches see it without them. */
export function StrengthsReport({ data, own = true }: { data: Strengths; own?: boolean }) {
  return (
    <div className="space-y-14">
      <Summary data={data} own={own} />

      <section>
        <Head title="Parts of the game" text="Accuracy over moves played while the game was still open. Taken from reviewed games." />
        {data.phases.length ? (
          <PhaseFigures rows={data.phases} />
        ) : (
          <Need
            text={data.reviewed ? `${data.reviewed === 1 ? "One reviewed game isn't" : `${data.reviewed} reviewed games aren't`} enough yet. A few more will fill this in.` : "Needs a few reviewed games."}
            href={own ? "/review" : undefined}
            action="Review a game"
          />
        )}
      </section>

      <div className="grid gap-14 lg:grid-cols-[3fr_2fr] lg:gap-12">
        <section>
          <Head title="Puzzle themes" text="How often each kind of puzzle gets solved." />
          {data.themes.length >= NEEDS.themes ? (
            <ThemeChart rows={data.themes} usual={data.usual} />
          ) : (
            <Need text={`Needs at least ${NEEDS.themeTries} puzzles in ${NEEDS.themes} different themes. Around 20 puzzles usually does it.`} href={own ? "/puzzles" : undefined} action="Solve puzzles" />
          )}
        </section>
        <section>
          <Head title="Openings played" text="Longer bars mean more games. The number is the score: a draw counts half." />
          {data.openings.length ? <OpeningChart rows={data.openings.slice(0, 7)} /> : <Need text="Needs a few finished games." href={own ? "/play" : undefined} action="Play a bot" />}
        </section>
      </div>

      <section>
        <Head title="Openings to learn" text="One for each situation, picked from results and puzzle style." />
        <div className="grid border-t border-line md:grid-cols-3 md:border-l">
          {data.suggestions.map((s) => (
            <SuggestionCard key={s.slot} s={s} own={own} />
          ))}
        </div>
      </section>
    </div>
  );
}

function Head({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-5">
      <h2 className="display text-3xl md:text-4xl">{title}</h2>
      <p className="mt-2 max-w-lg text-sm text-muted">{text}</p>
    </div>
  );
}

function Need({ text, href, action }: { text: string; href?: string; action: string }) {
  return (
    <div className="border border-dashed border-line-strong p-6">
      <p className="max-w-md text-sm text-muted">{text}</p>
      {href && (
        <Link href={href} className={`${buttonClass("secondary", "sm")} mt-4`}>
          {action}
        </Link>
      )}
    </div>
  );
}

/* ───────────────────────── summary ───────────────────────── */

function Summary({ data, own }: { data: Strengths; own: boolean }) {
  const { weaknesses, strengths } = data;
  if (!weaknesses.length && !strengths.length)
    return (
      <div className="slab on-amber bg-accent p-6 text-accent-ink md:p-8">
        <p className="display max-w-2xl text-4xl md:text-5xl">{data.games || data.puzzles ? "Nothing stands out yet" : "Nothing to measure yet"}</p>
        <p className="mt-3 max-w-lg">
          {own ? "Play and review a few games, and solve about 20 puzzles. Strengths and weaknesses show up here as soon as there is a pattern." : "This fills in as your student plays, reviews games and solves puzzles."}
        </p>
        {own && (
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/puzzles" className="btn btn-ink inline-flex h-10 items-center px-4 text-sm font-semibold">
              Solve puzzles
            </Link>
            <Link href="/play" className="btn btn-ink-line inline-flex h-10 items-center px-4 text-sm font-semibold">
              Play a bot
            </Link>
          </div>
        )}
      </div>
    );
  return (
    <div className="grid lg:grid-cols-[3fr_2fr]">
      <section className="slab on-amber bg-accent p-6 text-accent-ink md:p-8">
        <h2 className="display text-4xl md:text-5xl">{own ? "Train this" : "Work on this"}</h2>
        {weaknesses.length ? (
          <ol className="mt-6 space-y-5">
            {weaknesses.map((n) => (
              <Weakness key={n.kind + n.title} n={n} own={own} />
            ))}
          </ol>
        ) : (
          <p className="mt-4 max-w-md">No clear weakness right now. Keep playing and reviewing, and this updates by itself.</p>
        )}
      </section>
      <section className="border border-line bg-surface p-6 md:p-8">
        <h2 className="display text-4xl md:text-5xl">Strong at</h2>
        {strengths.length ? (
          <ul className="mt-6 space-y-5">
            {strengths.map((n) => (
              <li key={n.kind + n.title}>
                <p className="font-semibold">{n.title}</p>
                <p className="mt-0.5 text-sm text-muted">{n.detail}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted">Nothing stands out yet.</p>
        )}
      </section>
    </div>
  );
}

function Weakness({ n, own }: { n: Note; own: boolean }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <p className="text-lg font-bold">{n.title}</p>
        <p className="text-sm">{n.detail}</p>
      </div>
      {own && n.href && (
        <Link href={n.href} className="btn btn-ink inline-flex h-9 shrink-0 items-center gap-2 px-3.5 text-sm font-semibold">
          {n.action} <ArrowRight size={15} />
        </Link>
      )}
    </li>
  );
}

/* ───────────────────────── suggestions ───────────────────────── */

function SuggestionCard({ s, own }: { s: Suggestion; own: boolean }) {
  const moves = s.keep?.moves ?? s.pick?.moves ?? [];
  const color = s.slot === "white" ? "w" : "b";
  const name = s.keep?.name ?? s.pick?.label ?? s.pick?.name;
  if (!name) return null;
  const c = new Chess();
  for (const m of moves) c.move(m);
  const text = moves.map((m, i) => (i % 2 ? m : `${i / 2 + 1}.${m}`)).join(" ");
  return (
    <article className="flex gap-4 border-b border-line p-5 md:flex-col md:border-r">
      <div className="pointer-events-none w-28 shrink-0 self-start md:w-full md:max-w-[220px]" aria-hidden>
        <StaticBoard fen={c.fen()} orientation={color === "w" ? "white" : "black"} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm text-muted">{SLOT_LABEL[s.slot]}</p>
        <h3 className="mt-0.5 text-lg font-bold">{s.keep ? `Keep the ${name}` : name}</h3>
        <p className="mt-0.5 font-mono text-xs text-muted">{text}</p>
        {s.pick && <p className="mt-3 text-sm">{s.pick.why}</p>}
        <p className="mt-2 text-sm text-muted">{s.reason}</p>
        {own && (
          <div className="mt-auto pt-4">
            <Link href={openingLink(moves, color)} className={`${buttonClass("secondary", "sm")} self-start`}>
              {s.keep ? "Go deeper" : "Learn it"}
            </Link>
          </div>
        )}
      </div>
    </article>
  );
}
