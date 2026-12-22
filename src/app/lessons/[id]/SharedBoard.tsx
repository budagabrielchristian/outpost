"use client";

import { useMemo, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Chess, type Square } from "chess.js";
import { Bot as BotIcon, FlipVertical2, Hand, Loader2, RotateCcw, Swords, Undo2, UserRound, X } from "lucide-react";
import { Board, type Arrow, type BoardMove } from "@/components/board/Board";
import { BotAvatar } from "@/components/play/parts";
import { Button } from "@/components/ui";
import { BOTS } from "@/lib/engine/bot-data";
import { START_FEN, type BoardState, type LessonBotGame } from "@/lib/lesson-board";
import type { LessonPosition } from "@/lib/lessons";
import { LIVE_TIME_CONTROLS } from "@/lib/live";
import { playSound } from "@/lib/sounds";
import { useSettings } from "@/lib/settings";
import { TIME_CONTROLS as BOT_TIME_CONTROLS } from "../../play/PlayClient";
import { startLessonGame } from "../actions";

type Props = {
  lessonId: string;
  isCoach: boolean;
  otherName: string;
  board: BoardState;
  ready: boolean;
  error: string | null;
  update: (fn: (s: BoardState) => BoardState) => void;
  position: LessonPosition | null;
  hasPositions: boolean;
};

export function SharedBoard({ lessonId, isCoach, otherName, board, ready, error, update, position, hasPositions }: Props) {
  const { settings } = useSettings();
  const [playOpen, setPlayOpen] = useState(false);
  const canMove = isCoach ? true : board.control === "student";
  const handed = board.control === "student";
  const atPosition = !!position && board.fen === position.fen;

  const shapes = useMemo<Arrow[]>(() => {
    if (!position || !board.reveal || !atPosition) return [];
    const arrows: Arrow[] = [];
    const add = (san: string | null, color: Arrow["color"]) => {
      if (!san) return;
      try {
        const m = new Chess(position.fen).move(san);
        arrows.push({ from: m.from as Square, to: m.to as Square, color });
      } catch {
        /* not legal here */
      }
    };
    add(position.played, "red");
    if (position.best !== position.played) add(position.best, "green");
    return arrows;
  }, [position, board.reveal, atPosition]);

  const move = (m: BoardMove) => {
    if (!canMove) return;
    const chess = new Chess(board.fen);
    let played;
    try {
      played = chess.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" });
    } catch {
      return;
    }
    if (settings.sound) playSound(played.captured ? "capture" : "move", settings.volume);
    update((s) => ({ ...s, fen: chess.fen(), last: [played.from, played.to], trail: [...s.trail, s.fen].slice(-40) }));
  };

  const undo = () =>
    update((s) => (s.trail.length ? { ...s, fen: s.trail[s.trail.length - 1], last: null, trail: s.trail.slice(0, -1) } : s));

  let banner: React.ReactNode;
  if (isCoach) {
    banner = handed ? (
      <>
        <Hand size={14} className="text-accent" /> {otherName} has the board. You can still take it back.
      </>
    ) : (
      <>
        <UserRound size={14} className="text-muted" /> {otherName} sees this board live.
      </>
    );
  } else {
    banner = handed ? (
      <>
        <Hand size={14} className="text-accent" /> Your turn: your coach handed you the board.
      </>
    ) : (
      <>
        <UserRound size={14} className="text-muted" /> Your coach is showing this board.
      </>
    );
  }

  return (
    <div>
      <motion.div
        key={board.control}
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        className={`mb-2.5 flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${handed ? "border-accent/30 bg-accent-soft" : "border-line bg-surface-2/40 text-muted"}`}
      >
        {banner}
      </motion.div>

      <div className={`relative transition-opacity ${ready ? "" : "opacity-60"}`}>
        <Board
          fen={board.fen}
          orientation={board.orientation}
          movable={canMove ? "both" : "none"}
          lastMove={board.last as [Square, Square] | null}
          onMove={move}
          shapes={shapes}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {position && atPosition ? (
          <p className="mr-auto min-w-0 text-sm">
            <span className="text-muted">{position.source}</span>
            {board.reveal && (
              <span className="ml-2">
                Played <b className="text-danger">{position.played}</b>
                {position.best && position.best !== position.played && (
                  <>
                    {" "}· best <b className="text-success">{position.best}</b>
                  </>
                )}
              </span>
            )}
          </p>
        ) : (
          <p className="mr-auto text-sm text-muted">
            {isCoach ? (hasPositions ? "Pick a position from the plan, or move pieces freely." : "Move pieces to show ideas.") : " "}
          </p>
        )}

        {isCoach && (
          <>
            {position && atPosition && !board.reveal && (
              <Button size="sm" variant="secondary" onClick={() => update((s) => ({ ...s, reveal: true }))}>
                Show the moves
              </Button>
            )}
            <Button
              size="sm"
              variant={handed ? "primary" : "secondary"}
              onClick={() => update((s) => ({ ...s, control: s.control === "student" ? "coach" : "student" }))}
            >
              <Hand size={14} /> {handed ? "Take the board back" : `Hand to ${otherName.split(" ")[0]}`}
            </Button>
            <Button size="sm" variant="ghost" onClick={undo} disabled={!board.trail.length} aria-label="Undo">
              <Undo2 size={15} />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                update((s) =>
                  position && atPosition
                    ? { ...s, fen: START_FEN, last: null, trail: [], positionId: null, reveal: false, orientation: "white" }
                    : position
                      ? { ...s, fen: position.fen, last: null, trail: [], reveal: false }
                      : { ...s, fen: START_FEN, last: null, trail: [] },
                )
              }
              aria-label={position && !atPosition ? "Back to the position" : "Start position"}
              title={position && !atPosition ? "Back to the position" : "Start position"}
            >
              <RotateCcw size={15} />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => update((s) => ({ ...s, orientation: s.orientation === "white" ? "black" : "white" }))}
              aria-label="Flip board"
            >
              <FlipVertical2 size={15} />
            </Button>
            <Button size="sm" variant="primary" onClick={() => setPlayOpen(true)}>
              <Swords size={14} /> Play it out
            </Button>
          </>
        )}
      </div>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}

      <AnimatePresence>
        {playOpen && (
          <PlayItOut
            lessonId={lessonId}
            fen={board.fen}
            otherName={otherName}
            onClose={() => setPlayOpen(false)}
            onStarted={(id) => {
              setPlayOpen(false);
              update((s) => ({ ...s, game: id, botGame: null, control: "coach" }));
            }}
            onBotGame={(botGame) => {
              setPlayOpen(false);
              update((s) => ({ ...s, botGame, game: null, control: "coach" }));
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function PlayItOut({
  lessonId,
  fen,
  otherName,
  onClose,
  onStarted,
  onBotGame,
}: {
  lessonId: string;
  fen: string;
  otherName: string;
  onClose: () => void;
  onStarted: (gameId: string) => void;
  onBotGame: (g: LessonBotGame) => void;
}) {
  const first = otherName.split(" ")[0];
  const [vs, setVs] = useState<"me" | "bot">("me");
  const [botId, setBotId] = useState(BOTS[Math.min(3, BOTS.length - 1)].id);
  const [botTc, setBotTc] = useState("none");
  const fromHere = fen !== START_FEN;
  const toMove = fen.split(" ")[1] === "b" ? "Black" : "White";
  const [from, setFrom] = useState<"here" | "start">(fromHere ? "here" : "start");
  const [color, setColor] = useState<"w" | "b">("b");
  const [tc, setTc] = useState(LIVE_TIME_CONTROLS.length - 1); // no clock
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ended = useMemo(() => new Chess(fen).isGameOver(), [fen]);

  const go = () => {
    if (vs === "bot") {
      // The student's color in a bot game: "w" here means the student plays White.
      onBotGame({ id: crypto.randomUUID(), botId, color, tc: botTc, fen: from === "here" ? fen : null });
      return;
    }
    start(async () => {
      setError(null);
      const t = LIVE_TIME_CONTROLS[tc];
      const res = await startLessonGame(lessonId, from === "here" ? fen : null, color === "w", t.initial, t.inc);
      if ("error" in res) setError(res.error ?? "Couldn't start the game.");
      else onStarted(res.id);
    });
  };

  const chip = (on: boolean) =>
    `rounded-xl border px-3 py-2 text-sm transition-colors ${on ? "border-accent/50 bg-accent/15 text-text" : "border-line bg-surface-2/50 text-muted hover:text-text"}`;

  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ type: "spring", stiffness: 320, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
        className="card max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl p-6"
        role="dialog"
        aria-label="Play it out"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold">Play it out</h2>
            <p className="mt-0.5 text-sm text-muted">
              {vs === "me"
                ? `A real game between you and ${first}. It's saved to both of your games.`
                : `${first} plays a bot on their screen and you watch every move here. It's saved to ${first}'s games.`}
            </p>
          </div>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-surface-2 hover:text-text" aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <p className="mt-5 text-xs font-medium uppercase tracking-wider text-muted">Opponent</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button className={chip(vs === "me")} onClick={() => setVs("me")}>
            <span className="flex items-center gap-1.5">
              <UserRound size={14} /> You
            </span>
            <span className="block text-[11px] text-faint">You play {first}</span>
          </button>
          <button className={chip(vs === "bot")} onClick={() => setVs("bot")}>
            <span className="flex items-center gap-1.5">
              <BotIcon size={14} /> A bot
            </span>
            <span className="block text-[11px] text-faint">You watch and coach</span>
          </button>
        </div>

        <AnimatePresence initial={false}>
          {vs === "bot" && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <p className="mt-5 text-xs font-medium uppercase tracking-wider text-muted">Bot</p>
              <div className="mt-2 grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                {BOTS.map((b) => (
                  <button key={b.id} onClick={() => setBotId(b.id)} className={`${chip(botId === b.id)} flex items-center gap-2 !py-1.5 text-left`}>
                    <BotAvatar bot={b} size={26} />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px]">{b.name}</span>
                      <span className="block text-[11px] tabular text-faint">{b.rating}</span>
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <p className="mt-5 text-xs font-medium uppercase tracking-wider text-muted">Start from</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button className={chip(from === "here")} onClick={() => setFrom("here")} disabled={!fromHere || ended}>
            This position
            <span className="block text-[11px] text-faint">{ended ? "Game is over here" : fromHere ? `${toMove} to move` : "Same as the start"}</span>
          </button>
          <button className={chip(from === "start")} onClick={() => setFrom("start")}>
            The start
            <span className="block text-[11px] text-faint">A full game</span>
          </button>
        </div>

        <p className="mt-5 text-xs font-medium uppercase tracking-wider text-muted">{vs === "me" ? "You play" : `${first} plays`}</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button className={chip(color === "w")} onClick={() => setColor("w")}>
            White
          </button>
          <button className={chip(color === "b")} onClick={() => setColor("b")}>
            Black
          </button>
        </div>

        <p className="mt-5 text-xs font-medium uppercase tracking-wider text-muted">Clock</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {vs === "me"
            ? LIVE_TIME_CONTROLS.map((t, i) => (
                <button key={t.label} className={chip(tc === i)} onClick={() => setTc(i)}>
                  {t.label}
                </button>
              ))
            : BOT_TIME_CONTROLS.map((t) => (
                <button key={t.id} className={chip(botTc === t.id)} onClick={() => setBotTc(t.id)}>
                  {t.label}
                </button>
              ))}
        </div>

        {error && <p className="mt-4 text-sm text-danger">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="primary" onClick={go} disabled={pending}>
            {pending ? <Loader2 size={15} className="animate-spin" /> : <Swords size={15} />} Start the game
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
}
