"use client";

import { send as sendRequest } from "@/lib/data/send";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useAutoplay } from "@/lib/chess/useAutoplay";
import { Chess, type Square } from "chess.js";
import { ChevronLeft, ChevronRight, Flag, Handshake, Microscope, Pause, Play, X } from "lucide-react";
import { Board, type BoardMove } from "@/components/board/Board";
import { MoveList } from "@/components/board/MoveList";
import { Clock, PlayerBar, material } from "@/components/play/parts";
import { Avatar } from "@/components/shell/Sidebar";
import { Button, Card, buttonClass } from "@/components/ui";
import { toPlayed, type PlayedMove } from "@/lib/chess/useGame";
import { useSession } from "@/lib/data/session";
import { newGameId, useGames } from "@/lib/data/games";
import { useAddXp, XP } from "@/lib/data/progress";
import { liveClocks, startsWithBlack, tcLabel, type LiveGame } from "@/lib/live";
import { useSettings } from "@/lib/settings";
import { playSound } from "@/lib/sounds";

function replay(uci: string[], startFen?: string | null) {
  const chess = new Chess(startFen ?? undefined);
  const moves: PlayedMove[] = [];
  for (const u of uci) {
    try {
      const m = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
      moves.push(toPlayed(m, chess));
    } catch {
      break;
    }
  }
  return { chess, moves };
}

export function LiveGameClient({ id, embedded }: { id: string; embedded?: { onExit?: () => void; exitLabel?: string } }) {
  const { supabase, userId, profile } = useSession();
  const { settings } = useSettings();
  const { save } = useGames();
  const addXp = useAddXp();
  const [game, setGame] = useState<LiveGame | null>(null);
  const [missing, setMissing] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const [view, setView] = useState<number | null>(null); // null = follow the live position
  const [premoves, setPremoves] = useState<BoardMove[]>([]);
  const [confirmResign, setConfirmResign] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const flagged = useRef(false);
  const savedRef = useRef(false);

  const sound = useCallback((n: Parameters<typeof playSound>[0]) => settings.sound && playSound(n, settings.volume), [settings.sound, settings.volume]);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("live_games").select("*").eq("id", id).maybeSingle();
    if (!data) setMissing(true);
    else setGame(data as LiveGame);
  }, [supabase, id]);

  useEffect(() => {
    if (!supabase || !userId) return;
    let stopped = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let live = false; // realtime connected
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch, then realtime updates
    void load();
    (async () => {
      // Give realtime the signed-in token first, or row rules hide the game's updates.
      const { data } = await supabase.auth.getSession();
      if (stopped) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`live-${id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "live_games", filter: `id=eq.${id}` }, (payload) =>
          setGame(payload.new as LiveGame),
        )
        .subscribe((status) => {
          live = status === "SUBSCRIBED";
          if (live) void load(); // catch up on anything missed while connecting
        });
    })();
    // Backup: check the game every few seconds (often when realtime is down), and when the tab or network comes back.
    let ticks = 0;
    const poll = setInterval(() => {
      ticks++;
      if (document.visibilityState === "visible" && (!live || ticks % 4 === 0)) void load();
    }, 2500);
    const refresh = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      stopped = true;
      clearInterval(poll);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [supabase, userId, id, load]);

  useEffect(() => {
    if (!supabase || !game) return;
    const ids = [game.white_id, game.black_id].filter(Boolean) as string[];
    if (ids.every((x) => names[x])) return;
    void supabase
      .from("profiles")
      .select("id, display_name, rating")
      .in("id", ids)
      .then(({ data }) => setNames((n) => ({ ...n, ...Object.fromEntries((data ?? []).map((p) => [p.id, p.display_name])) })));
  }, [supabase, game, names]);

  const startFen = game?.start_fen ?? null;
  const { chess, moves } = useMemo(() => replay(game?.moves ?? [], startFen), [game?.moves, startFen]);
  const myColor = game ? (game.white_id === userId ? "w" : game.black_id === userId ? "b" : null) : null;
  const turn = chess.turn();
  const active = game?.status === "active";
  const shownPly = view ?? moves.length;
  const fen = shownPly === 0 ? new Chess(startFen ?? undefined).fen() : moves[shownPly - 1].fen;
  const lastMove: [Square, Square] | null = shownPly > 0 ? [moves[shownPly - 1].from, moves[shownPly - 1].to] : null;

  // Sound for each new move.
  const seen = useRef(0);
  useEffect(() => {
    if (moves.length > seen.current && seen.current > 0) sound(moves[moves.length - 1].sound);
    seen.current = moves.length;
  }, [moves, sound]);

  // Clock tick.
  useEffect(() => {
    if (!active || !game?.initial_ms) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [active, game?.initial_ms]);
  const clocks = useMemo(() => (game ? liveClocks(game, now) : { w: 0, b: 0, running: null as "w" | "b" | null }), [game, now]);

  // Flag the side whose time ran out (the server checks).
  useEffect(() => {
    if (!supabase || !game || !active || !clocks.running || flagged.current) return;
    if (clocks[clocks.running] <= 0) {
      flagged.current = true;
      void supabase.rpc("finish_live_game", { game: id, kind: "timeout" }).then(({ error }) => {
        if (error) setTimeout(() => (flagged.current = false), 1000);
      });
    }
  }, [supabase, game, active, clocks, id]);

  const send = useCallback(
    async (m: BoardMove) => {
      if (!supabase || !game || !myColor) return false;
      const probe = new Chess(chess.fen());
      let played;
      try {
        played = probe.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" });
      } catch {
        return false;
      }
      const uci = played.from + played.to + (played.promotion ?? "");
      const ply = game.moves.length;
      setView(null);
      setGame({ ...game, moves: [...game.moves, uci], last_move_at: new Date().toISOString() }); // optimistic
      const res = await fetch(`/api/live/${id}/move`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ uci, ply }),
      }).catch(() => null);
      if (!res?.ok) {
        const err = res ? ((await res.json().catch(() => ({}))) as { error?: string }).error : "No connection. Try again.";
        setError(err ?? "That move didn't go through.");
        void load();
        return false;
      }
      void load();
      return true;
    },
    [supabase, game, myColor, chess, id, load],
  );

  // Play the next queued premove once it's our turn.
  useEffect(() => {
    if (!premoves.length || !active || turn !== myColor) return;
    const [m, ...rest] = premoves;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consume the premove
    setPremoves(rest);
    // One that no longer works cancels everything queued behind it.
    void send(m).then((ok) => !ok && setPremoves([]));
  }, [premoves, active, turn, myColor, send]);

  // Save the finished game to my history once.
  useEffect(() => {
    if (!game || game.status !== "finished" || !myColor || savedRef.current || !game.result) return;
    savedRef.current = true;
    const opp = myColor === "w" ? game.black_id : game.white_id;
    const score = game.result === "1/2-1/2" ? 0.5 : (game.result === "1-0") === (myColor === "w") ? 1 : 0;
    const pgn = new Chess(game.start_fen ?? undefined);
    for (const m of moves) pgn.move(m.san);
    pgn.setHeader("Event", game.lesson_id ? "Boardside lesson game" : "Boardside live game");
    if (game.start_fen) {
      pgn.setHeader("SetUp", "1");
      pgn.setHeader("FEN", game.start_fen);
    }
    pgn.setHeader("Date", new Date(game.created_at).toISOString().slice(0, 10).replace(/-/g, "."));
    pgn.setHeader("White", names[game.white_id ?? ""] ?? "White");
    pgn.setHeader("Black", names[game.black_id ?? ""] ?? "Black");
    pgn.setHeader("TimeControl", game.initial_ms ? `${game.initial_ms / 1000}+${game.increment_ms / 1000}` : "-");
    pgn.setHeader("Result", game.result);
    pgn.setHeader("Termination", game.reason ?? "");
    const gid = newGameId();
    save({
      id: gid,
      opponent: opp ?? "player",
      opponentName: names[opp ?? ""] ?? "Opponent",
      opponentRating: 0,
      color: myColor,
      result: score === 1 ? "win" : score === 0 ? "loss" : "draw",
      reason: game.reason ?? "",
      pgn: pgn.pgn(),
      createdAt: new Date().toISOString(),
    });
    sessionStorage.setItem(`outpost.live.saved.${game.id}`, gid);
    addXp(score === 1 ? XP.gameWin : score === 0.5 ? XP.gameDraw : XP.gameLoss);
    sound("end");
  }, [game, myColor, moves, names, save, addXp, sound]);

  /* keyboard history */
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") setView((v) => Math.max(0, (v ?? moves.length) - 1));
      else if (e.key === "ArrowRight") setView((v) => (v === null || v + 1 >= moves.length ? null : v + 1));
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moves.length]);

  const auto = useAutoplay(shownPly, moves.length, (p) => setView(p >= moves.length ? null : p));

  if (missing) {
    return (
      <div className="p-10 text-center">
        <p className="font-semibold">Game not found</p>
        <Link href="/live" className={`${buttonClass("secondary")} mt-4`}>
          Back to lobby
        </Link>
      </div>
    );
  }
  if (!game) return <div className="mx-auto mt-20 h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />;

  const orientation = myColor === "b" ? "black" : "white";
  const topColor = orientation === "white" ? "b" : "w";
  const bottomColor = topColor === "w" ? "b" : "w";
  const mat = material(fen);
  const nameOf = (c: "w" | "b") => names[(c === "w" ? game.white_id : game.black_id) ?? ""] ?? (c === "w" ? "White" : "Black");
  const bar = (c: "w" | "b") => (
    <PlayerBar
      avatar={<Avatar name={nameOf(c)} size={36} />}
      name={nameOf(c)}
      captured={mat.captured[c]}
      advantage={c === "w" ? mat.diff : -mat.diff}
      clock={game.initial_ms ? <Clock ms={clocks[c]} active={clocks.running === c} low={clocks[c] < 20_000} /> : undefined}
    />
  );
  const opponentOffersDraw = game.draw_offer && game.draw_offer !== userId;
  const iOfferedDraw = game.draw_offer === userId;
  const finished = game.status === "finished" || game.status === "aborted";
  const myScore = game.result && myColor ? (game.result === "1/2-1/2" ? 0.5 : (game.result === "1-0") === (myColor === "w") ? 1 : 0) : null;
  const savedId = typeof window !== "undefined" ? sessionStorage.getItem(`outpost.live.saved.${game.id}`) : null;

  return (
    <div className={`flex flex-col gap-6 lg:flex-row lg:items-start ${embedded ? "" : "mx-auto max-w-[1400px] p-4 md:p-8"}`}>
      <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-12rem))] flex-1 lg:mx-0">
        {bar(topColor)}
        <Board
          fen={fen}
          orientation={orientation}
          movable={active && myColor && view === null ? myColor : "none"}
          lastMove={lastMove}
          onMove={(m) => void send(m)}
          premoves={premoves}
          onPremove={active && myColor && view === null ? (m) => setPremoves((q) => (m ? [...q, m] : [])) : undefined}
        />
        {bar(bottomColor)}
      </div>

      <Card className="flex w-full flex-col overflow-hidden lg:sticky lg:top-8 lg:h-[min(calc(100dvh-4rem),720px)] lg:w-[340px] lg:shrink-0">
        <div className="border-b border-line px-4 py-3.5">
          <p className="text-[15px] font-semibold">
            {nameOf("w")} vs {nameOf("b")}
          </p>
          <p className="text-xs text-muted">
            {game.lesson_id ? "Lesson game" : "Live"} · {tcLabel(game)}
            {!myColor && " · spectating"}
          </p>
        </div>

        <AnimatePresence>
          {finished && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="overflow-hidden border-b border-line">
              <div className="px-4 py-5 text-center">
                <p className="text-xl font-semibold">
                  {game.status === "aborted"
                    ? "Game aborted"
                    : myScore === null
                      ? game.result
                      : myScore === 1
                        ? "You won!"
                        : myScore === 0
                          ? "You lost"
                          : "Draw"}
                </p>
                {game.reason && game.status !== "aborted" && <p className="text-sm text-muted">by {game.reason}</p>}
                <div className="mt-4 flex justify-center gap-2">
                  {savedId && (
                    <Link href={`/review?game=${savedId}`} className={buttonClass("primary", "sm")}>
                      <Microscope size={14} /> Review
                    </Link>
                  )}
                  {embedded ? (
                    embedded.onExit && (
                      <Button size="sm" onClick={embedded.onExit}>
                        {embedded.exitLabel ?? "Back"}
                      </Button>
                    )
                  ) : (
                    <Link href="/live" className={buttonClass("secondary", "sm")}>
                      Lobby
                    </Link>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {active && opponentOffersDraw && (
            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2 border-b border-line bg-accent-soft px-4 py-3 text-sm">
              <Handshake size={16} className="text-accent" />
              <span className="flex-1">Your opponent offers a draw.</span>
              <Button size="sm" variant="primary" onClick={() => supabase?.rpc("offer_live_draw", { game: id })}>
                Accept
              </Button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex min-h-[140px] flex-1 flex-col lg:min-h-0">
          <MoveList
            moves={moves}
            ply={shownPly}
            startMoveNumber={startFen ? Number(startFen.split(" ")[5]) || 1 : 1}
            startsWithBlack={startsWithBlack(game)}
            onSelect={(p) => setView(p >= moves.length ? null : p)}
            emptyText={`${startsWithBlack(game) ? "Black" : "White"} to move. Good luck!`}
          />
        </div>

        <div className="flex items-center gap-1 border-t border-line p-2">
          <button className="grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-surface-2 disabled:opacity-30" onClick={() => setView(Math.max(0, shownPly - 1))} disabled={shownPly === 0} aria-label="Back">
            <ChevronLeft size={18} />
          </button>
          {finished && moves.length > 0 && (
            <button className="grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-surface-2" onClick={auto.toggle} aria-label={auto.playing ? "Pause" : "Play the game"}>
              {auto.playing ? <Pause size={18} className="text-accent" /> : <Play size={18} />}
            </button>
          )}
          <button
            className="grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-surface-2 disabled:opacity-30"
            onClick={() => setView(shownPly + 1 >= moves.length ? null : shownPly + 1)}
            disabled={view === null}
            aria-label="Forward"
          >
            <ChevronRight size={18} />
          </button>
          {active && myColor && (
            <div className="ml-auto flex gap-1.5">
              {moves.length < 2 ? (
                <Button size="sm" onClick={() => supabase?.rpc("finish_live_game", { game: id, kind: "abort" })}>
                  <X size={14} /> Abort
                </Button>
              ) : (
                <>
                  <Button size="sm" onClick={() => supabase?.rpc("offer_live_draw", { game: id })} disabled={iOfferedDraw}>
                    <Handshake size={14} /> {iOfferedDraw ? "Offered" : "Draw"}
                  </Button>
                  {confirmResign ? (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        setConfirmResign(false);
                        if (supabase) sendRequest(supabase.rpc("finish_live_game", { game: id, kind: "resign" }));
                      }}
                    >
                      Confirm
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => setConfirmResign(true)}>
                      <Flag size={14} /> Resign
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
        {error && <p className="border-t border-line px-4 py-2 text-xs text-danger">{error}</p>}
        {!profile && <p className="px-4 py-2 text-xs text-faint">Sign in to play.</p>}
      </Card>
    </div>
  );
}
