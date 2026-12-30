"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Chess, DEFAULT_POSITION } from "chess.js";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { Board } from "@/components/board/Board";
import { Button, Card, buttonClass } from "@/components/ui";
import { toPlayed, type PlayedMove } from "@/lib/chess/useGame";
import { useAutoplay } from "@/lib/chess/useAutoplay";
import { useGames } from "@/lib/data/games";
import { useSession } from "@/lib/data/session";
import { toShown, useShowcase, type ShownGame } from "@/lib/data/showcase";
import { GUIDES } from "@/lib/guide-index";
import { playSound } from "@/lib/sounds";
import { useSettings } from "@/lib/settings";
import { PinButton } from "./PinButton";

/** What the server gives visitors (migration 0014). */
export type PublicShowcase = { games: ShownGame[]; openings: string[]; pretty: { id: string; ply: number } | null };

type Entry = { game: ShownGame; pretty: boolean; ply?: number };

export function Showcase({ username, shared }: { username: string; shared: PublicShowcase | null }) {
  const { profile, userId } = useSession();
  if (userId === undefined) return null;
  return profile?.username === username ? <Own shared={shared} /> : <View data={shared} />;
}

const entriesOf = (d: PublicShowcase): Entry[] => {
  const pretty = d.pretty && d.games.find((g) => g.id === d.pretty!.id);
  return [...(pretty ? [{ game: pretty, pretty: true, ply: d.pretty!.ply }] : []), ...d.games.filter((g) => g !== pretty).map((game) => ({ game, pretty: false }))];
};

function View({ data }: { data: PublicShowcase | null }) {
  if (!data || (!data.games.length && !data.openings.length)) return null;
  return (
    <>
      <Games entries={entriesOf(data)} />
      <Openings slugs={data.openings} />
    </>
  );
}

function Own({ shared }: { shared: PublicShowcase | null }) {
  const { games, loaded } = useGames();
  const { showcase, setShowcase, toggle, loaded: ready } = useShowcase({ track: true });
  if (!loaded || !ready) return <div className="skeleton mt-6 h-80" />;

  // This browser's games first, then the account's copy for games played on another device.
  const find = (id: string) => {
    const local = games.find((g) => g.id === id);
    return local ? toShown(local) : shared?.games.find((g) => g.id === id);
  };
  const ids = [...new Set([...(showcase.pretty ? [showcase.pretty.id] : []), ...showcase.games])];
  const data: PublicShowcase = { games: ids.flatMap((id) => find(id) ?? []), openings: showcase.openings, pretty: showcase.pretty };
  return (
    <>
      {data.games.length ? (
        <Games
          entries={entriesOf(data)}
          tools={(e) => (
            <>
              <Link href={`/review?game=${e.game.id}`} className={buttonClass("secondary", "sm")}>
                Open review
              </Link>
              {e.pretty && (
                <Button size="sm" variant="ghost" onClick={() => setShowcase((s) => ({ ...s, hidePretty: !s.hidePretty }))}>
                  {showcase.hidePretty ? "Show to visitors" : "Hide from visitors"}
                </Button>
              )}
              {!e.pretty && <PinButton pinned full={false} what="this game" onToggle={() => toggle("games", e.game.id)} />}
            </>
          )}
        />
      ) : (
        <Card className="mt-6 p-6">
          <h2 className="font-semibold">Your prettiest game</h2>
          <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-muted">Review a game you won and the prettiest one shows up here. You can also pin any game from Game review, or an opening from your library.</p>
          <Link href="/review" className={`${buttonClass("secondary", "sm")} mt-4`}>
            Go to Game review
          </Link>
        </Card>
      )}
      <Openings slugs={data.openings} onUnpin={(s) => toggle("openings", s)} />
    </>
  );
}

const verb = { win: "Won", loss: "Lost", draw: "Drew" } as const;
const title = (e: Entry) => (e.pretty ? "Prettiest game" : `${verb[e.game.result]} against ${e.game.opponent ?? "another player"}`);
const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function Games({ entries, tools }: { entries: Entry[]; tools?: (e: Entry) => React.ReactNode }) {
  const [picked, setPicked] = useState<string | null>(null);
  const open = entries.find((e) => e.game.id === picked) ?? entries[0];
  if (!open) return null;
  return (
    <section className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_300px] md:items-start">
      <Viewer key={open.game.id} entry={open} tools={tools?.(open)} />
      {entries.length > 1 && (
        <div className="border-t border-line-strong">
          {entries.map((e) => (
            <button
              key={e.game.id}
              onClick={() => setPicked(e.game.id)}
              aria-pressed={e === open}
              className={`block w-full border-b border-l-2 border-b-line px-4 py-3 text-left transition-colors ${e === open ? "border-l-accent bg-surface" : "border-l-transparent hover:bg-surface"}`}
            >
              <span className="block truncate font-semibold">{title(e)}</span>
              <span className="mt-0.5 block truncate text-sm text-muted">{e.pretty ? `${verb[e.game.result]} against ${e.game.opponent ?? "another player"}` : date(e.game.at)}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function read(pgn: string): { start: string; moves: PlayedMove[] } {
  try {
    const c = new Chess();
    c.loadPgn(pgn);
    const start = c.getHeaders().FEN ?? DEFAULT_POSITION;
    const r = new Chess(start);
    return { start, moves: c.history().map((san) => toPlayed(r.move(san), r)) };
  } catch {
    return { start: DEFAULT_POSITION, moves: [] };
  }
}

function Viewer({ entry, tools }: { entry: Entry; tools?: React.ReactNode }) {
  const { settings } = useSettings();
  const { game } = entry;
  const { start, moves } = useMemo(() => read(game.pgn), [game.pgn]);
  const [ply, setPly] = useState(Math.min(entry.ply ?? moves.length, moves.length));
  const last = ply ? moves[ply - 1] : null;
  const go = (p: number) => {
    const to = Math.max(0, Math.min(moves.length, p));
    const s = to ? moves[to - 1].sound : "move";
    if (settings.sound && to !== ply) playSound(s === "end" ? "check" : s, settings.volume);
    setPly(to);
  };
  const auto = useAutoplay(ply, moves.length, go);
  const number = last ? `${last.fen.split(" ")[1] === "b" ? last.fen.split(" ")[5] + "." : Number(last.fen.split(" ")[5]) - 1 + "..."}${last.san}` : "Start";
  return (
    <div>
      <h2 className="text-2xl font-bold">{title(entry)}</h2>
      <p className="mt-1 text-sm text-muted">
        {entry.pretty ? `${verb[game.result]} against ${game.opponent ?? "another player"}, ` : ""}
        {date(game.at)}
      </p>
      <div className="mt-4 max-w-[min(100%,calc(100dvh-14rem))]">
        <Board fen={last?.fen ?? start} orientation={game.color === "w" ? "white" : "black"} movable="none" lastMove={last ? [last.from, last.to] : null} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => go(ply - 1)} disabled={!ply} aria-label="Back">
            <ChevronLeft size={16} />
          </Button>
          <Button size="sm" variant="primary" onClick={auto.toggle} disabled={!moves.length}>
            {auto.playing ? <Pause size={15} /> : <Play size={15} />} {auto.playing ? "Pause" : "Play"}
          </Button>
          <Button size="sm" onClick={() => go(ply + 1)} disabled={ply === moves.length} aria-label="Next move">
            <ChevronRight size={16} />
          </Button>
          <span className="min-w-20 text-sm font-semibold tabular">{number}</span>
          {tools && <span className="ml-auto flex flex-wrap items-center gap-1">{tools}</span>}
        </div>
      </div>
    </div>
  );
}

function Openings({ slugs, onUnpin }: { slugs: string[]; onUnpin?: (slug: string) => void }) {
  const list = slugs.flatMap((s) => GUIDES.find((g) => g.slug === s) ?? []);
  if (!list.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-2xl font-bold">Favourite openings</h2>
      <div className="mt-3 grid border-t border-line-strong sm:grid-cols-2 sm:gap-x-8">
        {list.map((g) => (
          <div key={g.slug} className="flex items-center gap-2 border-b border-line">
            <Link href={`/openings?open=${g.slug}`} className="min-w-0 flex-1 py-3 transition-colors hover:text-accent">
              <span className="display block truncate text-[26px]">{g.name}</span>
              <span className="mt-1 block text-xs text-muted">With {g.side === "w" ? "White" : "Black"}</span>
            </Link>
            {onUnpin && <PinButton pinned full={false} what={g.name} onToggle={() => onUnpin(g.slug)} />}
          </div>
        ))}
      </div>
    </section>
  );
}
