"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Board } from "@/components/board/Board";
import { Button, Card, buttonClass } from "@/components/ui";
import { useStrengths } from "@/lib/data/useStrengths";
import { getEngine } from "@/lib/engine/engine";
import { guideAt, judge, moveText, replay, squaresOf, type Stats } from "@/lib/guides";
import { theoryReport, type Departure } from "@/lib/theory";

/** How much the move cost, in centipawns, and what Stockfish would play. */
type Cost = { cost: number; best: string | null };
const STEP = 8;

/** The player's own games held against what masters play, with Stockfish deciding whether leaving theory cost anything. */
export function YourGames({ stats }: { stats: Stats | null }) {
  const { games, ready, onlineGames } = useStrengths();
  const report = useMemo(() => (ready && stats ? theoryReport(games, stats) : null), [ready, stats, games]);
  const [costs, setCosts] = useState<Record<string, Cost>>({});
  const [show, setShow] = useState(STEP);
  const [picked, setPicked] = useState<string | null>(null);

  const list = useMemo(() => report?.departures.slice(0, show) ?? [], [report, show]);
  useEffect(() => {
    let stop = false;
    (async () => {
      for (const d of list) {
        if (stop) return;
        const before = await judge(d.before, 500);
        const after = !stop && (await judge(d.after, 500));
        if (stop || !before || !after) return;
        const cost = d.color === "w" ? before.cp - after.cp : after.cp - before.cp;
        setCosts((c) => ({ ...c, [d.key]: { cost: Math.max(0, cost), best: before.best } }));
      }
    })();
    return () => {
      stop = true;
      getEngine("openings").cancelAll();
    };
  }, [list]);

  if (!report)
    return (
      <div className="space-y-3">
        <div className="skeleton h-24" />
        <div className="skeleton h-72" />
      </div>
    );
  if (!report.games)
    return (
      <Card className="p-8 md:p-10">
        <h2 className="text-2xl font-bold">No games to compare yet</h2>
        <p className="mt-2 max-w-[60ch] leading-relaxed text-muted">Play a game here, or link your Chess.com or Lichess account. This page then shows where you leave what masters play, and whether it cost you anything.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/play" className={buttonClass("primary")}>
            Play a game
          </Link>
          <Link href="/account" className={buttonClass("secondary")}>
            Link an account
          </Link>
        </div>
      </Card>
    );

  const open = list.find((d) => d.key === picked) ?? list[0];
  return (
    <div>
      <p className="max-w-[62ch] text-xl leading-relaxed">
        In {report.games} {report.games === 1 ? "game" : "games"} you followed master moves for {report.average.toFixed(1)} moves on average. You left them first in {report.you}, your opponent in {report.them}.
      </p>
      <p className="mt-2 text-sm text-muted">
        Leaving theory is not always wrong, so Stockfish checks each move.
        {onlineGames ? ` ${onlineGames} recent games come from your linked accounts.` : ""}
      </p>

      {open && (
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:items-start">
          <div className="order-2 border-t border-line-strong lg:order-1">
            {list.map((d) => (
              <Row key={d.key} d={d} cost={costs[d.key]} active={d === open} onPick={() => setPicked(d.key)} />
            ))}
            {show < report.departures.length && (
              <Button className="mt-4" onClick={() => setShow(show + STEP)}>
                Show more
              </Button>
            )}
          </div>
          <Detail d={open} cost={costs[open.key]} />
        </div>
      )}
    </div>
  );
}

function verdict(c: Cost | undefined, san: string) {
  if (!c) return { text: "Checking", tone: "text-faint" };
  if (c.best === san || c.cost < 40) return { text: "Fine, just rare", tone: "text-success" };
  if (c.cost < 100) return { text: "A little worse", tone: "text-muted" };
  if (c.cost < 250) return { text: `Costs ${(c.cost / 100).toFixed(1)} pawns`, tone: "text-danger" };
  return { text: "Loses material or worse", tone: "text-danger" };
}

function Row({ d, cost, active, onPick }: { d: Departure; cost?: Cost; active: boolean; onPick: () => void }) {
  const v = verdict(cost, d.san);
  return (
    <button onClick={onPick} aria-pressed={active} className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-l-2 border-b-line px-4 py-3.5 text-left transition-colors ${active ? "border-l-accent bg-surface" : "border-l-transparent hover:bg-surface"}`}>
      <span className="min-w-0">
        <span className="block truncate font-semibold">
          You played {moveText([...d.line, d.san], d.line.length)}
          <span className="font-normal text-muted">, masters play {d.theory[0].san}</span>
        </span>
        <span className="mt-0.5 block truncate text-sm text-muted">
          {guideAt(replay(d.line).map((m) => m.fen))?.name ?? (d.color === "w" ? "With White" : "With Black")}, {d.games} {d.games === 1 ? "game" : "games"}: {d.win} won, {d.draw} drawn, {d.loss} lost
        </span>
      </span>
      <span className={`text-right text-sm font-medium ${v.tone}`}>{v.text}</span>
    </button>
  );
}

function Detail({ d, cost }: { d: Departure; cost?: Cost }) {
  const yours = squaresOf(d.before, d.san);
  const theirs = squaresOf(d.before, d.theory[0].san);
  const last = replay(d.line).at(-1);
  const guide = guideAt(replay(d.line).map((m) => m.fen));
  return (
    <div className="order-1 lg:sticky lg:top-8 lg:order-2">
      <Board
        fen={d.before}
        orientation={d.color === "w" ? "white" : "black"}
        movable="none"
        lastMove={last ? [last.from, last.to] : null}
        shapes={[...(yours ? [{ ...yours, color: "red" as const }] : []), ...(theirs ? [{ ...theirs, color: "green" as const }] : [])]}
      />
      <p className="mt-4 leading-relaxed">
        Red is your {d.san}. Green is {d.theory[0].san}, played in {Math.round(d.theory[0].share * 100)}% of master games here
        {d.theory[1] ? `, ahead of ${d.theory[1].san} with ${Math.round(d.theory[1].share * 100)}%` : ""}.{cost?.best && cost.best !== d.san ? ` Stockfish picks ${cost.best}.` : ""}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {guide && (
          <Link href={`/openings?open=${guide.slug}`} className={buttonClass("primary", "sm")}>
            Study the {guide.name}
          </Link>
        )}
        <Link href={`/openings?line=${encodeURIComponent(d.line.join(","))}&side=${d.color}`} className={buttonClass("secondary", "sm")}>
          Explore this position
        </Link>
      </div>
    </div>
  );
}
