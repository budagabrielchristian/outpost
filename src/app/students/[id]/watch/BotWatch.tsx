"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Chess, type Square } from "chess.js";
import { ArrowLeft, ChevronLeft, ChevronRight, Eye, Microscope, Radio } from "lucide-react";
import { Board } from "@/components/board/Board";
import { MoveList } from "@/components/board/MoveList";
import { BotAvatar, Clock, PlayerBar, material } from "@/components/play/parts";
import { Avatar } from "@/components/shell/Sidebar";
import { Card, buttonClass } from "@/components/ui";
import { getBot } from "@/lib/engine/bot-data";
import { toPlayed, type PlayedMove } from "@/lib/chess/useGame";
import { isPlayingNow, type BotLiveGame } from "@/lib/bot-live";
import { useSession } from "@/lib/data/session";
import { useSettings } from "@/lib/settings";
import { playSound } from "@/lib/sounds";

const START = new Chess().fen();

function replay(sans: string[], startFen: string) {
  let chess: Chess;
  try {
    chess = new Chess(startFen);
  } catch {
    return [];
  }
  const out: PlayedMove[] = [];
  for (const san of sans) {
    try {
      const m = chess.move(san);
      out.push(toPlayed(m, chess));
    } catch {
      break;
    }
  }
  return out;
}

const REASON: Record<string, string> = { checkmate: "checkmate", resignation: "resignation", timeout: "time", agreement: "agreement" };

type Props = {
  studentId: string;
  name: string;
  avatar: string | null;
  rating?: number;
  /** Inside a lesson: only this game counts, and the page has no header of its own. */
  lesson?: { gameId: string; startFen: string | null };
};

export function BotWatch({ studentId, name, avatar, rating, lesson }: Props) {
  const { supabase } = useSession();
  const { settings } = useSettings();
  const [row, setGame] = useState<BotLiveGame | null>(null);
  // In a lesson, an older game on the row doesn't count until the student's lesson game arrives.
  const game = lesson && row?.game_id !== lesson.gameId ? null : row;
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<number | null>(null); // null = follow the game
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("bot_live_games").select("*").eq("user_id", studentId).maybeSingle();
    setLoaded(true);
    setGame((g) => (data && (!g || data.updated_at >= g.updated_at) ? (data as BotLiveGame) : g));
  }, [supabase, studentId]);

  useEffect(() => {
    if (!supabase) return;
    let stopped = false;
    let live = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch, then live updates
    void load();
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (stopped) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`watch-${studentId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "bot_live_games", filter: `user_id=eq.${studentId}` }, (p) => {
          const row = p.new as BotLiveGame | null;
          if (row?.user_id) setGame((g) => (!g || row.updated_at >= g.updated_at ? row : g));
        })
        .subscribe((status) => {
          live = status === "SUBSCRIBED";
          if (live) void load();
        });
    })();
    let ticks = 0;
    const poll = setInterval(() => {
      ticks++;
      if (document.visibilityState === "visible" && (!live || ticks % 5 === 0)) void load();
    }, 2000);
    return () => {
      stopped = true;
      clearInterval(poll);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [supabase, studentId, load]);

  // Tick the clocks.
  useEffect(() => {
    if (!game?.clock?.running || game.status !== "playing") return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [game?.clock?.running, game?.status]);

  const startFen = game?.start_fen ?? lesson?.startFen ?? START;
  const moves = useMemo(() => replay(game?.moves ?? [], startFen), [game?.moves, startFen]);

  // A soft sound for each new move while following.
  const [heard, setHeard] = useState(0);
  if (moves.length !== heard) {
    setHeard(moves.length);
    if (moves.length > heard && heard > 0 && view === null && settings.sound) playSound(moves.at(-1)!.sound, settings.volume * 0.6);
  }

  const shownPly = view ?? moves.length;
  const fen = shownPly === 0 ? startFen : moves[shownPly - 1].fen;
  const last = shownPly > 0 ? ([moves[shownPly - 1].from, moves[shownPly - 1].to] as [Square, Square]) : null;
  const playing = isPlayingNow(game);
  const bot = game ? getBot(game.bot_id) : null;

  const clockFor = (c: "w" | "b") => {
    const k = game?.clock;
    if (!k) return 0;
    const base = k[c];
    return k.running === c && game?.status === "playing" ? Math.max(0, base - (now - k.at)) : base;
  };

  const header = lesson ? null : (
    <Link href={`/students/${studentId}`} className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
      <ArrowLeft size={15} /> {name}
    </Link>
  );

  if (!loaded) return <div className="mx-auto mt-24 h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />;

  if (!game || !bot) {
    return (
      <div className={lesson ? "py-6" : "mx-auto max-w-6xl p-5 md:p-8"}>
        {header}
        <Waiting name={name} lesson={!!lesson} />
      </div>
    );
  }

  const studentColor = game.color;
  const botColor = studentColor === "w" ? "b" : "w";
  const orientation = studentColor === "w" ? "white" : "black";
  const mat = material(fen);
  const clockOn = !!game.clock;
  const studentBar = (
    <PlayerBar
      avatar={<Avatar name={name} size={38} src={avatar} />}
      name={name}
      rating={rating}
      captured={mat.captured[studentColor]}
      advantage={studentColor === "w" ? mat.diff : -mat.diff}
      clock={clockOn ? <Clock ms={clockFor(studentColor)} active={playing && game.clock?.running === studentColor} low={clockFor(studentColor) < 20000} /> : undefined}
    />
  );
  const botBar = (
    <PlayerBar
      avatar={<BotAvatar bot={bot} size={38} />}
      name={game.bot_name}
      rating={game.bot_rating}
      captured={mat.captured[botColor]}
      advantage={botColor === "w" ? mat.diff : -mat.diff}
      clock={clockOn ? <Clock ms={clockFor(botColor)} active={playing && game.clock?.running === botColor} low={clockFor(botColor) < 20000} /> : undefined}
    />
  );

  return (
    <div className={lesson ? "" : "mx-auto max-w-[1400px] p-4 md:p-8"}>
      {header}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-14rem))] flex-1 lg:mx-0">
          {botBar}
          <Board fen={fen} orientation={orientation} movable="none" lastMove={last} />
          {studentBar}
        </div>

        <Card className="flex w-full flex-col overflow-hidden lg:sticky lg:top-8 lg:h-[min(calc(100dvh-4rem),680px)] lg:w-[340px] lg:shrink-0">
          <div className="border-b border-line px-4 py-3.5">
            <p className="flex items-center gap-2 text-[15px] font-semibold">
              {playing ? (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-accent/15 px-2 py-0.5 text-xs text-accent">
                  <span className="relative h-1.5 w-1.5 rounded-full bg-accent">
                    <span className="absolute inset-0 animate-ping rounded-full bg-accent" />
                  </span>
                  Live
                </span>
              ) : null}
              {name.split(" ")[0]} vs {game.bot_name}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {lesson ? "Lesson game (takebacks and hints on)" : game.mode === "rated" ? "Rated" : "Training (takebacks and hints on)"} · playing {studentColor === "w" ? "White" : "Black"}
            </p>
          </div>

          <AnimatePresence initial={false}>
            {!playing && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden border-b border-line">
                <div className="px-4 py-4 text-center">
                  <p className="font-semibold">
                    {game.status === "over"
                      ? game.result === "win"
                        ? `${name.split(" ")[0]} won`
                        : game.result === "loss"
                          ? `${name.split(" ")[0]} lost`
                          : "Draw"
                      : game.status === "left"
                        ? "Game left before the end"
                        : "No moves for a while"}
                  </p>
                  {game.status === "over" && game.reason && <p className="text-xs text-muted">by {REASON[game.reason] ?? game.reason}</p>}
                  {!lesson && <p className="mt-2 text-xs text-faint">This page switches to their next game as soon as it starts.</p>}
                  {game.status === "over" && (
                    <Link href={`/review?game=${game.game_id}`} className={`${buttonClass("secondary", "sm")} mt-3`}>
                      <Microscope size={14} /> Review it
                    </Link>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex min-h-[140px] flex-1 flex-col lg:min-h-0">
            <MoveList
              moves={moves}
              ply={shownPly}
              startMoveNumber={Number(startFen.split(" ")[5] ?? 1) || 1}
              startsWithBlack={startFen.split(" ")[1] === "b"} onSelect={(p) => setView(p >= moves.length ? null : p)} emptyText="Waiting for the first move." />
          </div>

          <div className="flex items-center gap-1 border-t border-line p-2">
            <button className="grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-surface-2 disabled:opacity-30" onClick={() => setView(Math.max(0, shownPly - 1))} disabled={shownPly === 0} aria-label="Back">
              <ChevronLeft size={18} />
            </button>
            <button
              className="grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-surface-2 disabled:opacity-30"
              onClick={() => setView(shownPly + 1 >= moves.length ? null : shownPly + 1)}
              disabled={view === null}
              aria-label="Forward"
            >
              <ChevronRight size={18} />
            </button>
            {view !== null && (
              <button onClick={() => setView(null)} className="ml-auto rounded-md px-2.5 py-1.5 text-xs text-accent hover:bg-accent/10">
                Back to live
              </button>
            )}
            <span className={`flex items-center gap-1.5 px-2 text-[11px] text-faint ${view === null ? "ml-auto" : ""}`}>
              <Eye size={12} /> {lesson ? `${name.split(" ")[0]} knows you're watching` : `${name.split(" ")[0]} can't see you watching`}
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Waiting({ name, lesson }: { name: string; lesson?: boolean }) {
  if (lesson) {
    return (
      <Card className="rise mx-auto max-w-md p-8 text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
        <h2 className="mt-4 font-semibold">Starting {name.split(" ")[0]}&apos;s game</h2>
        <p className="mx-auto mt-1 max-w-xs text-sm text-muted">The game opens on their screen by itself. You see every move here as they play.</p>
      </Card>
    );
  }
  return (
    <Card className="rise mx-auto max-w-md p-8 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-accent/15 text-accent">
        <Radio size={22} />
      </div>
      <h1 className="mt-4 font-semibold">{name.split(" ")[0]} isn&apos;t playing right now</h1>
      <p className="mx-auto mt-1 max-w-xs text-sm text-muted">Keep this page open. Their next game against a bot shows up here live, move by move.</p>
    </Card>
  );
}
