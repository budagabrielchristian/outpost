"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Square } from "chess.js";
import { AnimatePresence, motion } from "motion/react";
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Copy, Check, FileUp, GitBranch, RefreshCcw, RotateCcw, Cpu, Pause, Play, X } from "lucide-react";
import { EvalBar } from "@/components/review/EvalViz";
import { EngineLines, useEngineLines } from "@/components/review/EngineLines";
import { lineScore } from "@/lib/engine/engine";
import { Board, type Arrow, type BoardMove, type Orientation } from "@/components/board/Board";
import { MoveList } from "@/components/board/MoveList";
import { useAutoplay } from "@/lib/chess/useAutoplay";
import { useBranches } from "@/lib/chess/useBranches";
import { gameStatus, useGame } from "@/lib/chess/useGame";
import { Button, Card } from "@/components/ui";
import { useGames } from "@/lib/data/games";

export function AnalysisBoard() {
  const game = useGame();
  const side = useBranches(game);
  /** At the end the game simply goes on; anywhere else a new move opens a side line. */
  const play = (m: BoardMove) => side.move(m, { extend: true });
  const [orientation, setOrientation] = useState<Orientation>("white");
  const [importOpen, setImportOpen] = useState(false);
  const [copied, setCopied] = useState<"fen" | "pgn" | null>(null);
  const [engineOn, setEngineOn] = useState(false);
  const lines = useEngineLines(side.fen, engineOn);
  const params = useSearchParams();
  const loadedParam = useRef(false);
  const { loadFen, loadPgn } = game;
  useEffect(() => {
    if (loadedParam.current) return;
    loadedParam.current = true;
    const fen = params.get("fen");
    const pgn = params.get("pgn");
    if (fen) loadFen(fen);
    else if (pgn) loadPgn(pgn);
  }, [params, loadFen, loadPgn]);
  const score = lines[0] ? lineScore(lines[0]) : 0;
  const best: Arrow[] = lines[0]?.pv[0]
    ? [
        {
          from: lines[0].pv[0].slice(0, 2) as Square,
          to: lines[0].pv[0].slice(2, 4) as Square,
          color: "blue",
        },
      ]
    : [];

  const { go: goTo, ply, back } = side;
  const inLine = !!side.active;
  const auto = useAutoplay(ply, side.length, goTo);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowLeft") goTo(ply - 1);
      else if (e.key === "ArrowRight") goTo(ply + 1);
      else if (e.key === "Home" || e.key === "ArrowUp") goTo(0);
      else if (e.key === "End" || e.key === "ArrowDown") goTo(Number.MAX_SAFE_INTEGER);
      else if (e.key === "Escape" && inLine) back();
      else if (e.key.toLowerCase() === "f") setOrientation((o) => (o === "white" ? "black" : "white"));
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, ply, inLine, back]);

  async function copy(kind: "fen" | "pgn") {
    await navigator.clipboard.writeText(kind === "fen" ? side.fen : game.pgn);
    setCopied(kind);
    setTimeout(() => setCopied(null), 1400);
  }

  /** Turns the side line into the game from there on. */
  function keepLine() {
    const line = side.active;
    if (!line) return;
    game.graft(line.fromPly, line.moves, line.ply);
    side.clear();
  }

  const turn = side.fen.split(" ")[1];
  const white = game.headers.White;
  const black = game.headers.Black;

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6 p-4 md:p-8 lg:flex-row lg:items-start">
      {/* Board column */}
      <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-7rem))] flex-1 lg:mx-0">
        {white && <PlayerTag name={orientation === "white" ? black : white} elo={orientation === "white" ? game.headers.BlackElo : game.headers.WhiteElo} />}
        <div className="flex gap-2.5">
          {engineOn && <EvalBar score={score} flipped={orientation === "black"} />}
          <div className="min-w-0 flex-1">
            <Board fen={side.fen} orientation={orientation} lastMove={side.lastMove} onMove={play} shapes={best} />
          </div>
        </div>
        {white && <PlayerTag name={orientation === "white" ? white : black} elo={orientation === "white" ? game.headers.WhiteElo : game.headers.BlackElo} />}
      </div>

      {/* Side panel */}
      <Card className="flex w-full flex-col overflow-hidden lg:sticky lg:top-8 lg:h-[min(calc(100dvh-4rem),760px)] lg:w-[320px] lg:shrink-0 xl:w-[380px]">
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
          <div>
            <h1 className="text-[15px]">Analysis board</h1>
            <p className="text-xs text-muted">{gameStatus(side.fen) ?? (turn === "w" ? "White to move" : "Black to move")}</p>
          </div>
          <div className="flex gap-1">
            <IconButton label="Engine" onClick={() => setEngineOn((v) => !v)} active={engineOn}>
              <Cpu size={16} />
            </IconButton>
            <IconButton label="Load a game, PGN or FEN" onClick={() => setImportOpen((v) => !v)} active={importOpen}>
              <FileUp size={16} />
            </IconButton>
            <IconButton label="Flip board (F)" onClick={() => setOrientation((o) => (o === "white" ? "black" : "white"))}>
              <RefreshCcw size={16} />
            </IconButton>
            <IconButton label="New board" onClick={() => {
                side.clear();
                game.reset();
              }}>
              <RotateCcw size={16} />
            </IconButton>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {importOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 0.8, 0.32, 1] }}
              className="overflow-hidden border-b border-line"
            >
              <ImportForm
                onPick={(pgn) => {
                  if (!game.loadPgn(pgn)) return;
                  side.clear();
                  setImportOpen(false);
                }}
                onImport={(text) => {
                  const ok = text.includes("/") && !text.includes("[") && !/\d\./.test(text) ? game.loadFen(text) : game.loadPgn(text);
                  if (ok) {
                    side.clear();
                    setImportOpen(false);
                  }
                  return ok;
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {side.active && (
          <div className="flex flex-wrap items-center gap-x-1 gap-y-1 border-b border-line bg-accent/[0.06] px-4 py-2 text-sm">
            <GitBranch size={15} className="mr-1 shrink-0 text-accent" />
            <span className="mr-auto">Your line</span>
            <button onClick={keepLine} className="rounded-md px-2 py-1 text-xs text-muted hover:bg-surface-3 hover:text-text">
              Make it the main line
            </button>
            <button onClick={back} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-accent hover:bg-accent/10">
              <X size={13} /> Back to the game
            </button>
          </div>
        )}

        {engineOn && (
          <div className="border-b border-line">
            <EngineLines
              fen={side.fen}
              lines={lines}
              onPlay={(u) =>
                play({
                  from: u.slice(0, 2) as Square,
                  to: u.slice(2, 4) as Square,
                  promotion: (u[4] as "q") || undefined,
                })
              }
            />
          </div>
        )}

        <div className="flex min-h-[220px] flex-1 flex-col lg:min-h-0">
          <MoveList moves={game.moves} ply={game.ply} startMoveNumber={game.startMoveNumber} startsWithBlack={game.startsWithBlack} onSelect={side.goMain} branches={side.branches} at={side.at} onBranch={side.goBranch} onRemoveBranch={side.remove} />
        </div>

        <div className="grid grid-cols-5 gap-1 border-t border-line p-2">
          <NavButton label="First move (Home)" onClick={() => side.go(0)} disabled={side.atStart}>
            <ChevronFirst size={18} />
          </NavButton>
          <NavButton label="Previous (←)" onClick={() => side.go(side.ply - 1)} disabled={side.atStart}>
            <ChevronLeft size={18} />
          </NavButton>
          <NavButton label={auto.playing ? "Pause" : "Play the game"} onClick={auto.toggle} disabled={!game.moves.length}>
            {auto.playing ? <Pause size={18} className="text-accent" /> : <Play size={18} />}
          </NavButton>
          <NavButton label="Next (→)" onClick={() => side.go(side.ply + 1)} disabled={side.atEnd}>
            <ChevronRight size={18} />
          </NavButton>
          <NavButton label="Last move (End)" onClick={() => side.go(side.length)} disabled={side.atEnd}>
            <ChevronLast size={18} />
          </NavButton>
        </div>

        <div className="flex gap-2 border-t border-line p-3">
          <Button size="sm" className="flex-1" onClick={() => copy("fen")}>
            {copied === "fen" ? <Check size={14} className="text-success" /> : <Copy size={14} />} Copy FEN
          </Button>
          <Button size="sm" className="flex-1" onClick={() => copy("pgn")} disabled={!game.moves.length}>
            {copied === "pgn" ? <Check size={14} className="text-success" /> : <Copy size={14} />} Copy PGN
          </Button>
        </div>
      </Card>
    </div>
  );
}

function PlayerTag({ name, elo }: { name?: string; elo?: string }) {
  return (
    <div className="flex items-center gap-2 py-2 text-sm">
      <span className="font-medium">{name ?? "?"}</span>
      {elo && elo !== "?" && <span className="text-muted tabular">({elo})</span>}
    </div>
  );
}

function IconButton({ children, label, onClick, active }: { children: React.ReactNode; label: string; onClick: () => void; active?: boolean }) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`grid h-8 w-8 place-items-center rounded-md transition-colors ${
        active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}

function NavButton({ children, label, onClick, disabled }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="grid h-10 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text active:scale-95 disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

function ImportForm({ onImport, onPick }: { onImport: (text: string) => boolean; onPick: (pgn: string) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState(false);
  const { games } = useGames();
  return (
    <>
      {games.length > 0 && (
        <div className="border-b border-line p-3">
          <p className="mb-1.5 text-xs font-medium text-faint">Your games</p>
          <div className="-mx-1 max-h-44 overflow-y-auto">
            {games.slice(0, 20).map((g) => (
              <button
                key={g.id}
                onClick={() => onPick(g.pgn)}
                className="flex w-full items-center gap-2.5 rounded-md px-1 py-1.5 text-left text-sm hover:bg-surface-2"
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded text-[11px] font-bold ${
                    g.result === "win" ? "bg-success/15 text-success" : g.result === "loss" ? "bg-danger/15 text-danger" : "bg-surface-3 text-muted"
                  }`}
                >
                  {g.result === "win" ? "W" : g.result === "loss" ? "L" : "D"}
                </span>
                <span className="min-w-0 flex-1 truncate">vs {g.opponentName}</span>
                <span className="shrink-0 text-xs text-faint">
                  {new Date(g.createdAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      <form
        className="flex flex-col gap-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          const ok = onImport(text.trim());
          setError(!ok);
          if (ok) setText("");
        }}
      >
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(false);
          }}
          placeholder="Paste a PGN (e.g. from Lichess) or a FEN"
          rows={5}
          className="w-full resize-none rounded-lg border border-line bg-surface-2 p-3 font-mono text-xs text-text placeholder:text-faint focus:border-accent focus:outline-none"
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-danger">{error ? "That PGN or FEN couldn't be read." : ""}</span>
          <Button type="submit" variant="primary" size="sm" disabled={!text.trim()}>
            Import
          </Button>
        </div>
      </form>
    </>
  );
}
