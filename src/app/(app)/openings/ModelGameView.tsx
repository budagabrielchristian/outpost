"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_POSITION } from "chess.js";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { Board } from "@/components/board/Board";
import { MoveList } from "@/components/board/MoveList";
import { Button, Card } from "@/components/ui";
import { moveText, replay, type ModelGame } from "@/lib/guides";
import { playSound } from "@/lib/sounds";
import { useAutoplay } from "@/lib/chess/useAutoplay";
import { useSettings } from "@/lib/settings";

/** A whole game from this opening, with a few notes at the moments that matter. */
export function ModelGameView({ game, side, from }: { game: ModelGame; side: "w" | "b"; from: number }) {
  const { settings } = useSettings();
  const played = useMemo(() => replay(game.moves), [game]);
  const [ply, setPly] = useState(Math.min(from, played.length));
  const last = ply ? played[ply - 1] : null;
  const noted = useMemo(() => Object.keys(game.notes).map((i) => Number(i) + 1).sort((a, b) => a - b), [game]);
  const note = game.notes[ply - 1];
  const ahead = noted.find((n) => n > ply);

  const go = useCallback(
    (to: number) => {
      const p = Math.max(0, Math.min(played.length, to));
      if (p === ply) return;
      const s = p ? played[p - 1].sound : "move";
      if (settings.sound) playSound(s === "end" ? "check" : s, settings.volume);
      setPly(p);
    },
    [played, ply, settings.sound, settings.volume],
  );

  const auto = useAutoplay(ply, played.length, go);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === "ArrowRight") go(ply + 1);
      else if (e.key === "ArrowLeft") go(ply - 1);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, ply]);

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start max-lg:gap-3">
      <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-17rem))] flex-1 lg:mx-0">
        <Board fen={last?.fen ?? DEFAULT_POSITION} orientation={side === "w" ? "white" : "black"} movable="none" lastMove={last ? [last.from, last.to] : null} />
      </div>
      <Card className="flex w-full flex-col lg:w-[360px] lg:shrink-0 xl:w-[400px]">
        <div className="p-5 lg:min-h-52" aria-live="polite">
          <p className="font-semibold">
            {game.white} <span className="font-normal text-muted">against</span> {game.black}
          </p>
          <p className="mt-0.5 text-sm text-muted tabular">
            {game.year}, {game.result === "1/2-1/2" ? "draw" : `${game.result === "1-0" ? "White" : "Black"} won`}
          </p>
          <p className="mt-4 text-[15px] leading-relaxed">
            {note ? (
              <>
                <b>{moveText(game.moves, ply - 1)}</b> {note}
              </>
            ) : (
              game.about
            )}
          </p>
        </div>
        <div className="flex h-64 border-t border-line">
          <MoveList
            moves={played}
            ply={ply}
            startMoveNumber={1}
            startsWithBlack={false}
            onSelect={go}
            decorate={(p) => (game.notes[p - 1] ? <span className="h-1.5 w-1.5 shrink-0 bg-accent" title="Has a note" /> : null)}
          />
        </div>
        <div className="flex gap-2 border-line p-3 max-lg:order-first max-lg:border-b lg:border-t">
          <Button onClick={() => go(ply - 1)} disabled={!ply} aria-label="Back">
            <ArrowLeft size={16} />
          </Button>
          <Button onClick={auto.toggle} aria-label={auto.playing ? "Pause" : "Play the game"}>
            {auto.playing ? <Pause size={16} /> : <Play size={16} />}
          </Button>
          <Button onClick={() => go(ply + 1)} disabled={ply === played.length} aria-label="Next move">
            <ArrowRight size={16} />
          </Button>
          <Button variant="primary" className="flex-1" disabled={ahead === undefined} onClick={() => ahead && go(ahead)}>
            Next note
          </Button>
        </div>
      </Card>
    </div>
  );
}
