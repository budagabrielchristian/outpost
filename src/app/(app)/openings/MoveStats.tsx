"use client";

import { useEffect, useMemo, useState } from "react";
import { continuations, type loadBook } from "@/lib/openings";
import { loadStats, movesPlayed, type Source, type Stats } from "@/lib/guides";

type Book = Awaited<ReturnType<typeof loadBook>>;

export function useStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    void loadStats().then(setStats, () => {});
  }, []);
  return stats;
}

const count = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n.toLocaleString("en"));

/** The moves people play here, how often, and how those games end. */
export function MoveStats({ stats, book, fen, source, onSource, onPlay }: { stats: Stats | null; book: Book; fen: string; source: Source; onSource: (s: Source) => void; onPlay?: (san: string) => void }) {
  const names = useMemo(() => new Map(continuations(book, fen).map((c) => [c.san, c.name])), [book, fen]);
  const moves = useMemo(() => (stats ? movesPlayed(stats, source, fen) : []), [stats, source, fen]);

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex border border-line" role="group" aria-label="Whose games">
          {(["masters", "club"] as const).map((s) => (
            <button key={s} aria-pressed={source === s} onClick={() => onSource(s)} className={`h-8 px-3 text-[13px] font-medium transition-colors ${source === s ? "bg-accent text-accent-ink" : "text-muted hover:text-text"}`}>
              {s === "masters" ? "Masters" : "Club players"}
            </button>
          ))}
        </div>
        <span className="text-xs text-faint">{source === "masters" ? "2300 and up" : "1000 to 1800"}</span>
      </div>

      {!stats ? (
        <div className="skeleton mt-3 h-40" />
      ) : moves.length ? (
        <div className="mt-2 max-h-64 overflow-y-auto">
          {moves.map((m) => (
            <button
              key={m.san}
              disabled={!onPlay}
              onClick={() => onPlay?.(m.san)}
              title={`White wins ${m.white}%, draws ${m.draw}%, Black wins ${m.black}%`}
              className="grid w-full grid-cols-[3.25rem_minmax(0,1fr)_5.5rem] items-center gap-3 px-1 py-1.5 text-left enabled:hover:bg-surface-2"
            >
              <span className="font-semibold">{m.san}</span>
              <span className="min-w-0">
                <span className="block truncate text-xs text-muted">
                  <span className="tabular text-text">{Math.round(m.share * 100)}%</span> {names.get(m.san) ?? `${count(m.games)} games`}
                </span>
                <span className="mt-1 block h-1 bg-surface-3">
                  <span className="block h-full bg-accent" style={{ width: `${m.share * 100}%` }} />
                </span>
              </span>
              <span className="flex h-4 overflow-hidden border border-line-strong text-[10px] font-semibold leading-[14px] tabular" aria-label={`White wins ${m.white}%, draws ${m.draw}%, Black wins ${m.black}%`}>
                <span className="bg-[#edeae3] text-center text-[#12110f]" style={{ width: `${m.white}%` }}>
                  {m.white >= 30 && m.white}
                </span>
                <span className="bg-[#857f72]" style={{ width: `${m.draw}%` }} />
                <span className="flex-1 bg-[#12110f] text-center text-[#edeae3]">{m.black >= 30 && m.black}</span>
              </span>
            </button>
          ))}
        </div>
      ) : names.size && onPlay ? (
        <div className="mt-3">
          <p className="text-sm text-muted">Too few {source === "masters" ? "master" : "club"} games to count here. Named moves:</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[...names].map(([san, name]) => (
              <button key={san} title={name} onClick={() => onPlay(san)} className="border border-line px-2.5 py-1 text-sm font-semibold hover:border-text">
                {san}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">Too few {source === "masters" ? "master" : "club"} games to count here.</p>
      )}
    </div>
  );
}

export function StatsCredit() {
  const link = "underline decoration-line-strong underline-offset-2 hover:text-text";
  return (
    <p className="text-xs leading-relaxed text-faint">
      Counted from the{" "}
      <a className={link} href="https://database.lichess.org" target="_blank" rel="noreferrer noopener">
        Lichess open database
      </a>
      . Tournament games come from Lichess broadcasts,{" "}
      <a className={link} href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer noopener">
        CC BY-SA 4.0
      </a>
      , and are summed up here.
    </p>
  );
}
