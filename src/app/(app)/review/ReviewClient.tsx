"use client";

import { send } from "@/lib/data/send";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Chess, type Square } from "chess.js";
import {
  ArrowLeft,
  Check,
  ChevronFirst,
  ChevronLast,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  FileDown,
  GitBranch,
  GraduationCap,
  Microscope,
  RefreshCcw,
  Sparkles,
  X,
} from "lucide-react";
import { Board, type Arrow, type Badge, type BoardMove } from "@/components/board/Board";
import { useAutoplay } from "@/lib/chess/useAutoplay";
import { PinButton } from "@/components/profile/PinButton";
import { MAX_PINS, useShowcase } from "@/lib/data/showcase";
import { AskWhy } from "@/components/review/AskWhy";
import { EngineLines, useEngineLines } from "@/components/review/EngineLines";
import { MoveList } from "@/components/board/MoveList";
import { ClassIcon, EvalBar, EvalGraph } from "@/components/review/EvalViz";
import { Markdown } from "@/components/Markdown";
import { Button, Card, PageHeader, buttonClass } from "@/components/ui";
import { toPlayed, useGame, type PlayedMove } from "@/lib/chess/useGame";
import { CLASS_META, CLASS_ORDER, classCounts, estimateRatings, reviewGame, savedReview, type ReviewSummary } from "@/lib/engine/review";
import { formatScore, lineScore } from "@/lib/engine/engine";
import { playSound } from "@/lib/sounds";
import { OnlineGames } from "@/components/online/OnlineGames";
import { useGames, type SavedGame } from "@/lib/data/games";
import { useSession } from "@/lib/data/session";
import { useAddXp, XP } from "@/lib/data/progress";
import { useSettings } from "@/lib/settings";
import { exportReviewDocx } from "@/lib/export-docx";
import { cleanPgn, downloadPgn, joinPgns, pgnFileName } from "@/lib/pgn-export";

/** A line the player tries out from a position in the game. */
/** chess.js fills missing player names with "?". */
const named = (n?: string) => (n && n !== "?" ? n : undefined);

type Variation = {
  startFen: string;
  fromPly: number;
  moves: PlayedMove[];
  ply: number;
};

type Loaded = {
  id?: string;
  pgn: string;
  player: "w" | "b";
  review?: ReviewSummary;
  own: boolean;
  saved?: SavedGame;
};

export function ReviewClient() {
  const router = useRouter();
  const params = useSearchParams();
  const gameId = params.get("game");
  /** Opens at this move (a link from a student's question). */
  const openAt = Number(params.get("ply")) || 0;
  const { games, save, get } = useGames();
  const { supabase, userId } = useSession();
  const { settings } = useSettings();
  const addXp = useAddXp();
  const pins = useShowcase({ track: true });
  const { showcase, toggle: togglePin } = pins;

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [review, setReview] = useState<ReviewSummary | null>(null);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [coach, setCoach] = useState<{
    loading: boolean;
    text?: string;
    error?: string;
  }>({ loading: false });
  const [exporting, setExporting] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const game = useGame();
  const runToken = useRef(0);
  const [vari, setVari] = useState<Variation | null>(null);
  const [engineOn, setEngineOn] = useState(false);

  // Load the game: this browser first, then Supabase (own games on another device, or a coach viewing a student).
  useEffect(() => {
    if (!gameId || userId === undefined) return;
    const local = get(gameId);
    if (local) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the saved game from local storage
      setLoaded({
        id: local.id,
        pgn: local.pgn,
        player: local.color,
        review: local.review,
        own: true,
        saved: local,
      });
      return;
    }
    if (!supabase) {
      setNotFound(true);
      return;
    }
    supabase
      .from("games")
      .select("id, user_id, pgn, color, review")
      .eq("id", gameId)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return setNotFound(true);
        setLoaded({
          id: data.id as string,
          pgn: data.pgn as string,
          player: data.color as "w" | "b",
          review: (data.review as ReviewSummary) ?? undefined,
          own: data.user_id === userId,
        });
      });
  }, [gameId, userId, supabase, get]);

  const { loadPgn, goTo } = game;
  useEffect(() => {
    if (!loaded) return;
    loadPgn(loaded.pgn);
    if (openAt) goTo(openAt);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- new game loaded
    setFlipped(loaded.player === "b");
    setReview(savedReview(loaded.review, loaded.pgn));
    setCoach({ loading: false });
    setVari(null);
  }, [loaded, loadPgn, goTo, openAt]);

  /** Leave this game for the list of games. */
  const backToGames = () => {
    setLoaded(null);
    setReview(null);
    setNotFound(false);
    setVari(null);
    runToken.current++;
    setProgress(null);
    router.push("/review");
  };

  /* ───────────── trying out moves ───────────── */

  const shownFen = vari ? (vari.ply === 0 ? vari.startFen : vari.moves[vari.ply - 1].fen) : game.fen;
  const lines = useEngineLines(shownFen, engineOn || !!vari);

  const tryMove = (m: BoardMove) => {
    const chess = new Chess(shownFen);
    let played;
    try {
      played = chess.move({
        from: m.from,
        to: m.to,
        promotion: m.promotion ?? "q",
      });
    } catch {
      return;
    }
    const pm = toPlayed(played, chess);
    if (settings.sound) playSound(pm.sound, settings.volume);
    if (!vari) {
      // The move the game continued with: just step forward in the game.
      if (game.moves[game.ply]?.san === pm.san) return game.goTo(game.ply + 1);
      setVari({ startFen: game.fen, fromPly: game.ply, moves: [pm], ply: 1 });
      return;
    }
    setVari((v) => {
      if (!v) return v;
      if (v.moves[v.ply]?.san === pm.san) return { ...v, ply: v.ply + 1 };
      return { ...v, moves: [...v.moves.slice(0, v.ply), pm], ply: v.ply + 1 };
    });
  };
  const variGo = (p: number) => setVari((v) => (v ? { ...v, ply: Math.max(0, Math.min(v.moves.length, p)) } : v));

  const runReview = useCallback(async () => {
    if (!game.moves.length) return;
    const my = ++runToken.current;
    setProgress({ done: 0, total: game.moves.length + 1 });
    const result = await reviewGame(
      game.startFen,
      game.moves.map((m) => m.san),
      (done, total) => runToken.current === my && setProgress({ done, total }),
    );
    if (runToken.current !== my) return;
    setProgress(null);
    setReview(result);
    game.goTo(openAt);
    if (loaded?.own && loaded.saved) {
      save({ ...loaded.saved, review: result });
      addXp(XP.review);
    } else if (loaded?.own && loaded.id && supabase) {
      send(supabase.from("games").update({ review: result }).eq("id", loaded.id));
    }
  }, [game, loaded, save, addXp, supabase, openAt]);

  // Review automatically once a game without a review is loaded.
  const autoStarted = useRef<string | null>(null);
  useEffect(() => {
    if (userId === undefined || !loaded || review || !game.moves.length || progress) return;
    const key = loaded.id ?? loaded.pgn;
    if (autoStarted.current === key) return;
    autoStarted.current = key;
    void runReview();
  }, [userId, loaded, review, game.moves.length, progress, runReview]);

  const auto = useAutoplay(vari ? vari.ply : game.ply, vari ? vari.moves.length : game.moves.length, vari ? variGo : game.goTo);

  /* keyboard */
  const { ply } = game;
  const variPly = vari?.ply ?? null;
  const inVari = variPly !== null;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const go = (p: number) => (inVari ? setVari((v) => (v ? { ...v, ply: Math.max(0, Math.min(v.moves.length, p)) } : v)) : goTo(p));
      const at = inVari ? variPly! : ply;
      if (e.key === "ArrowLeft") go(at - 1);
      else if (e.key === "ArrowRight") go(at + 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(Number.MAX_SAFE_INTEGER);
      else if (e.key === "Escape" && inVari) setVari(null);
      else if (e.key.toLowerCase() === "f") setFlipped((f) => !f);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, ply, inVari, variPly]);

  const headers = game.headers;
  const white = named(headers.White) ?? "White";
  const black = named(headers.Black) ?? "Black";
  const result = headers.Result ?? "*";

  const current = game.ply > 0 ? game.moves[game.ply - 1] : null;
  const cls = review && game.ply > 0 ? review.classes[game.ply - 1] : null;
  const score = review ? (review.evals[game.ply] ?? 0) : 0;

  const badges: Badge[] =
    current && cls
      ? [
          {
            square: current.to,
            color: CLASS_META[cls].color,
            label: CLASS_META[cls].symbol,
          },
        ]
      : [];
  const shapes: Arrow[] = useMemo(() => {
    if (!review || game.ply === 0 || !cls || cls === "best" || cls === "book" || cls === "brilliant") return [];
    const bestUci = review.best[game.ply - 1];
    if (!bestUci) return [];
    return [
      {
        from: bestUci.slice(0, 2) as Square,
        to: bestUci.slice(2, 4) as Square,
        color: "green",
      },
    ];
  }, [review, game.ply, cls]);

  async function askCoach() {
    if (!review) return;
    setCoach({ loading: true });
    const moves = game.moves.map((m, i) => ({
      n: game.startMoveNumber + Math.floor((i + (game.startsWithBlack ? 1 : 0)) / 2),
      color: m.color,
      san: m.san,
      cls: review.classes[i],
      eval: formatScore(review.evals[i + 1]),
      best: review.bestSan[i],
    }));
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          white,
          black,
          result,
          opening: review.opening ? `${review.opening.eco} ${review.opening.name}` : null,
          player: loaded?.player ?? "w",
          accuracy: review.accuracy,
          estimatedRatings: estimates,
          moves,
        }),
      });
      const data = await res.json();
      setCoach(res.ok ? { loading: false, text: data.markdown } : { loading: false, error: data.error ?? "Something went wrong." });
    } catch {
      setCoach({ loading: false, error: "Couldn't reach the server." });
    }
  }

  async function exportWord() {
    if (!review) return;
    setExporting(true);
    try {
      await exportReviewDocx({
        white,
        black,
        result,
        date: headers.Date,
        startFen: game.startFen,
        moves: game.moves,
        startMoveNumber: game.startMoveNumber,
        startsWithBlack: game.startsWithBlack,
        review,
        coachMarkdown: coach.text,
        player: loaded?.player,
        boardTheme: settings.boardTheme,
      });
    } finally {
      setExporting(false);
    }
  }

  /* ───────────── no game chosen: list + import ───────────── */

  if (!gameId && !loaded) {
    return (
      <Picker
        pins={pins}
        games={games}
        onImport={(pgn, player = "w") => {
          const ok = (() => {
            try {
              new Chess().loadPgn(pgn);
              return true;
            } catch {
              return false;
            }
          })();
          if (ok) setLoaded({ pgn, player, own: false });
          return ok;
        }}
      />
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <p className="font-semibold">Game not found</p>
        <p className="mt-1 text-sm text-muted">It may have been saved on another device or account.</p>
        <button onClick={backToGames} className={`${buttonClass("secondary")} mt-5`}>
          Back to games
        </button>
      </div>
    );
  }

  const engineScore = lines[0] ? lineScore(lines[0]) : null;
  const bestArrow: Arrow[] = lines[0]?.pv[0]
    ? [
        {
          from: lines[0].pv[0].slice(0, 2) as Square,
          to: lines[0].pv[0].slice(2, 4) as Square,
          color: "blue",
        },
      ]
    : [];
  const variStart = vari
    ? {
        n: Number(vari.startFen.split(" ")[5] ?? 1) || 1,
        black: vari.startFen.split(" ")[1] === "b",
      }
    : null;
  const shownLast: [Square, Square] | null = vari
    ? vari.ply > 0
      ? [vari.moves[vari.ply - 1].from, vari.moves[vari.ply - 1].to]
      : game.lastMove
    : game.lastMove;
  const analysisPgn = (() => {
    try {
      const c = new Chess(game.startFen);
      for (const m of game.moves.slice(0, game.ply)) c.move(m.san);
      if (vari) for (const m of vari.moves.slice(0, vari.ply)) c.move(m.san);
      return c.pgn();
    } catch {
      return "";
    }
  })();

  const counts = review ? classCounts(review, game.startsWithBlack) : null;
  const estimates = review ? estimateRatings(review, game.startFen, game.moves.map((m) => m.san)) : { w: null, b: null };
  const explanation = (() => {
    if (!review || !current || !cls) return review ? "Step through the game with ← and →." : null;
    const meta = CLASS_META[cls];
    const bestSan = review.bestSan[game.ply - 1];
    let text = `${current.san} is ${cls === "excellent" || cls === "inaccuracy" ? "an" : "a"} ${meta.label.toLowerCase()}${cls === "excellent" || cls === "good" ? " move" : ""}`;
    if (cls === "book") text = `${current.san} is a book move`;
    if (cls === "best") text = `${current.san} is the best move`;
    if (cls === "brilliant") text = `${current.san} is brilliant!`;
    if (bestSan && cls !== "best" && cls !== "book" && cls !== "brilliant") text += `. Best was ${bestSan}`;
    return text + ".";
  })();

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6 p-4 md:p-8 lg:flex-row lg:items-start">
      <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-12rem))] flex-1 lg:mx-0">
        <button onClick={backToGames} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-text">
          <ArrowLeft size={15} /> All games
        </button>
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium">{flipped ? white : black}</span>
          {review?.opening && (
            <span className="truncate pl-4 text-xs text-muted">
              {review.opening.eco} · {review.opening.name}
            </span>
          )}
        </div>
        <div className="flex gap-2.5">
          <EvalBar score={vari || (engineOn && !review) ? (engineScore ?? score) : score} flipped={flipped} />
          <div className="min-w-0 flex-1">
            <Board
              fen={shownFen}
              orientation={flipped ? "black" : "white"}
              movable="both"
              onMove={tryMove}
              lastMove={shownLast}
              badges={vari ? [] : badges}
              shapes={vari || engineOn ? bestArrow : shapes}
            />
          </div>
        </div>
        <div className="mt-2 text-sm font-medium">{flipped ? black : white}</div>
        {review && (
          <div className="mt-4">
            <EvalGraph evals={review.evals} classes={review.classes} ply={game.ply} onSelect={game.goTo} />
          </div>
        )}
      </div>

      <Card className="flex w-full flex-col overflow-hidden lg:sticky lg:top-8 lg:max-h-[calc(100dvh-4rem)] lg:overflow-y-auto lg:w-[340px] lg:shrink-0 xl:w-[400px]">
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
          <div className="min-w-0">
            <h1 className="truncate text-[15px]">
              {white} vs {black}
            </h1>
            <p className="text-xs text-muted">
              {result} {headers.Termination ? `· ${headers.Termination}` : ""}
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            <button
              onClick={() => setEngineOn((v) => !v)}
              className={`grid h-8 w-8 place-items-center rounded-md transition-colors ${engineOn ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-text"}`}
              title="Engine lines for this position"
              aria-label="Engine lines"
            >
              <Cpu size={16} />
            </button>
            <Link
              href={`/analysis?pgn=${encodeURIComponent(analysisPgn)}`}
              className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text"
              title="Open this position on the analysis board"
              aria-label="Open on the analysis board"
            >
              <Microscope size={16} />
            </Link>
            {loaded?.own && loaded.id && (
              <PinButton pinned={showcase.games.includes(loaded.id)} full={showcase.games.length >= MAX_PINS} what="this game" onToggle={() => togglePin("games", loaded.id!)} />
            )}
            {loaded && <PgnButtons pgn={loaded.pgn} />}
            <button
              onClick={() => setFlipped((f) => !f)}
              className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text"
              title="Flip board (F)"
              aria-label="Flip board"
            >
              <RefreshCcw size={16} />
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {vari && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-b border-line bg-accent/[0.06]"
            >
              <div className="flex items-center gap-2 px-4 py-2.5 text-sm">
                <GitBranch size={15} className="shrink-0 text-accent" />
                <span className="min-w-0 flex-1 truncate">Trying a line from move {Math.floor(vari.fromPly / 2) + game.startMoveNumber}</span>
                <button onClick={() => setVari(null)} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-accent hover:bg-accent/10">
                  <X size={13} /> Back to the game
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {(vari || engineOn) && (
          <div className="border-b border-line">
            <EngineLines
              fen={shownFen}
              lines={lines}
              onPlay={(u) =>
                tryMove({
                  from: u.slice(0, 2) as Square,
                  to: u.slice(2, 4) as Square,
                  promotion: (u[4] as "q") || undefined,
                })
              }
            />
          </div>
        )}

        <AnimatePresence>
          {progress && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="border-b border-line px-4 py-4">
              <p className="mb-2 text-sm">Analyzing with Stockfish…</p>
              <div className="h-1.5 overflow-hidden rounded-md bg-surface-3">
                <motion.div
                  className="h-full rounded-full bg-accent"
                  animate={{
                    width: `${(progress.done / progress.total) * 100}%`,
                  }}
                />
              </div>
              <p className="mt-1.5 text-xs text-muted tabular">
                {progress.done} / {progress.total} positions
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {review && counts && (
          <div className="border-b border-line px-4 py-4">
            <div className="grid grid-cols-2 gap-2">
              {(["w", "b"] as const).map((c) => (
                <div key={c} className={`rounded-lg px-3 py-2.5 ${c === "w" ? "bg-[#ececec] text-[#1a1a1a]" : "bg-[#2a2a2f] text-white"}`}>
                  <p className="truncate text-xs opacity-70">{c === "w" ? white : black}</p>
                  {review.accuracy[c] === null ? (
                    <p className="mt-1 text-xs leading-snug opacity-75" title="Accuracy only counts moves played before the game was decided.">
                      Not enough moves to judge
                    </p>
                  ) : (
                    <>
                      <p className="text-2xl font-semibold tabular">{review.accuracy[c]}</p>
                      <p className="text-xs opacity-60" title="Counts moves played while the game was still open.">
                        Accuracy
                      </p>
                    </>
                  )}
                  {estimates[c] !== null && (
                    <p
                      className="mt-1.5 border-t border-current/15 pt-1.5 text-xs"
                      title="Estimated from how accurately this side played in this one game. A single game is a rough guide."
                    >
                      <span className="opacity-60">Played like </span>
                      <span className="font-semibold tabular">~{estimates[c]}</span>
                    </p>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-[1fr_auto_2.5rem_2.5rem] items-center gap-x-2 gap-y-1 text-[13px]">
              {CLASS_ORDER.map((c) => (
                <div key={c} className="contents">
                  <span className="text-muted">{CLASS_META[c].label}</span>
                  <ClassIcon cls={c} size={15} />
                  <span
                    className="text-right tabular"
                    style={{
                      color: counts.w[c] ? CLASS_META[c].color : undefined,
                    }}
                  >
                    {counts.w[c]}
                  </span>
                  <span
                    className="text-right tabular"
                    style={{
                      color: counts.b[c] ? CLASS_META[c].color : undefined,
                    }}
                  >
                    {counts.b[c]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {explanation && !vari && (
          <div className="flex items-center gap-2.5 border-b border-line px-4 py-3 text-sm">
            {cls && <ClassIcon cls={cls} size={20} />}
            <span>{explanation}</span>
            {review && <span className="ml-auto font-mono text-xs text-muted">{formatScore(score)}</span>}
          </div>
        )}

        {review && current && cls && !vari && (
          <AskWhy
            key={loaded?.id ?? loaded?.pgn}
            gameId={loaded?.id}
            startFen={game.startFen}
            sans={game.moves.map((m) => m.san)}
            before={game.ply > 1 ? game.moves[game.ply - 2].fen : game.startFen}
            after={current.fen}
            ply={game.ply}
            played={current.from + current.to}
            san={current.san}
            byPlayer={current.color === loaded?.player}
            cls={cls}
            player={loaded?.player ?? "w"}
            review={review}
          />
        )}

        <div className="flex min-h-[160px] flex-1 flex-col lg:min-h-[140px]">
          {vari && variStart ? (
            <MoveList moves={vari.moves} ply={vari.ply} startMoveNumber={variStart.n} startsWithBlack={variStart.black} onSelect={variGo} />
          ) : (
            <MoveList
              moves={game.moves}
              ply={game.ply}
              startMoveNumber={game.startMoveNumber}
              startsWithBlack={game.startsWithBlack}
              onSelect={game.goTo}
              decorate={(p) => (review ? <ClassIcon cls={review.classes[p - 1]} size={13} /> : null)}
            />
          )}
        </div>
        {!vari && <p className="border-t border-line px-4 py-1.5 text-center text-[11px] text-faint">Move a piece to try your own line with the engine.</p>}

        <div className="grid grid-cols-5 gap-1 border-t border-line p-2">
          <Nav onClick={() => (vari ? variGo(0) : game.goTo(0))} disabled={vari ? vari.ply === 0 : game.ply === 0} label="First">
            <ChevronFirst size={18} />
          </Nav>
          <Nav onClick={() => (vari ? variGo(vari.ply - 1) : game.goTo(game.ply - 1))} disabled={vari ? vari.ply === 0 : game.ply === 0} label="Previous">
            <ChevronLeft size={18} />
          </Nav>
          <Nav onClick={auto.toggle} disabled={!game.moves.length} label={auto.playing ? "Pause" : "Play the game"}>
            {auto.playing ? <Pause size={18} className="text-accent" /> : <Play size={18} />}
          </Nav>
          <Nav
            onClick={() => (vari ? variGo(vari.ply + 1) : game.goTo(game.ply + 1))}
            disabled={vari ? vari.ply === vari.moves.length : game.atEnd}
            label="Next"
          >
            <ChevronRight size={18} />
          </Nav>
          <Nav
            onClick={() => (vari ? variGo(vari.moves.length) : game.goTo(game.moves.length))}
            disabled={vari ? vari.ply === vari.moves.length : game.atEnd}
            label="Last"
          >
            <ChevronLast size={18} />
          </Nav>
        </div>

        {review && (
          <div className="border-t border-line p-3">
            {coach.text ? (
              <div className="max-h-[50vh] overflow-y-auto rounded-lg bg-surface-2 p-4">
                <p className="mb-3 flex items-center gap-2 text-xs font-medium text-accent">
                  <GraduationCap size={14} /> AI coach
                </p>
                <Markdown text={coach.text} />
              </div>
            ) : (
              coach.error && <p className="mb-2 text-sm text-danger">{coach.error}</p>
            )}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button size="sm" variant={coach.text ? "secondary" : "primary"} onClick={askCoach} disabled={coach.loading}>
                <Sparkles size={14} /> {coach.loading ? "Thinking…" : coach.text ? "Sum up again" : "Sum up the game"}
              </Button>
              <Button size="sm" onClick={exportWord} disabled={exporting}>
                <FileDown size={14} /> {exporting ? "Exporting…" : "Word export"}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function Nav({ children, onClick, disabled, label }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid h-10 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-30"
    >
      {children}
    </button>
  );
}

/* ───────────────────────── game picker ───────────────────────── */

const acc = (g: SavedGame) => savedReview(g.review, g.pgn)?.accuracy[g.color] ?? null;

function Picker({ games, pins, onImport }: { games: SavedGame[]; pins: ReturnType<typeof useShowcase>; onImport: (pgn: string, player?: "w" | "b") => boolean }) {
  // The box keeps its own text, so a game pasted before the page's code has loaded isn't wiped.
  const box = useRef<HTMLTextAreaElement>(null);
  const { showcase, toggle: togglePin } = pins;
  const recent = games.slice(0, 30);
  const listed = [...games.filter((g) => showcase.games.includes(g.id)), ...recent.filter((g) => !showcase.games.includes(g.id))];
  const [filled, setFilled] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    setFilled(Boolean(box.current?.value.trim()));
  }, []);
  return (
    <div className="mx-auto max-w-4xl p-5 md:p-10">
      <PageHeader title="Game review" subtitle="Stockfish checks every move. Then ask why about any of them." />

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">Paste a game</h2>
          <p className="mt-1 text-sm text-muted">A PGN from Lichess, Chess.com or anywhere else.</p>
          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              setError(!onImport(box.current?.value.trim() ?? ""));
            }}
          >
            <textarea
              ref={box}
              onChange={(e) => {
                setFilled(Boolean(e.target.value.trim()));
                setError(false);
              }}
              rows={7}
              placeholder={'[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 …'}
              className="w-full resize-none rounded-lg border border-line bg-surface-2 p-3 font-mono text-xs placeholder:text-faint focus:border-accent focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xs text-danger">{error ? "That PGN couldn't be read." : ""}</span>
              <Button type="submit" variant="primary" size="sm" disabled={!filled}>
                Review
              </Button>
            </div>
          </form>
        </Card>

        <Card className="flex flex-col p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Your recent games</h2>
            {games.length > 0 && (
              <button
                onClick={() => downloadPgn(`boardside-games-${new Date().toISOString().slice(0, 10)}.pgn`, joinPgns(games.map((g) => g.pgn)))}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-text"
                title="Download every game as one PGN file"
              >
                <Download size={13} /> Download all
              </button>
            )}
          </div>
          {games.length === 0 ? (
            <div className="grid flex-1 place-items-center py-8 text-center text-sm text-faint">
              <div className="flex flex-col items-center">
                No games yet.
                <Link href="/play" className={`${buttonClass("secondary", "sm")} mt-3`}>
                  Play a bot
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-3 -mx-2 max-h-[340px] divide-y divide-line overflow-y-auto">
              {listed.map((g) => (
                <div key={g.id} className="flex items-center hover:bg-surface-2">
                <Link href={`/review?game=${g.id}`} className="flex min-w-0 flex-1 items-center gap-3 px-2 py-2.5">
                  <span
                    className={`grid h-7 w-7 place-items-center rounded-md text-xs font-bold ${
                      g.result === "win" ? "bg-success/15 text-success" : g.result === "loss" ? "bg-danger/15 text-danger" : "bg-surface-3 text-muted"
                    }`}
                  >
                    {g.result === "win" ? "W" : g.result === "loss" ? "L" : "D"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">vs {g.opponentName}</span>
                    <span className="text-xs text-muted">
                      {new Date(g.createdAt).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                      })}{" "}
                      · {g.reason}
                    </span>
                  </span>
                  {acc(g) !== null && <span className="text-sm font-semibold tabular text-accent">{acc(g)}</span>}
                </Link>
                <PinButton pinned={showcase.games.includes(g.id)} full={showcase.games.length >= MAX_PINS} what="this game" onToggle={() => togglePin("games", g.id)} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <OnlineGames className="md:col-span-2" onPick={(g) => onImport(g.pgn, g.color)} />
      </div>
    </div>
  );
}

/** Download or copy the game as a PGN file. */
function PgnButtons({ pgn }: { pgn: string }) {
  const [copied, setCopied] = useState(false);
  const icon = "grid h-8 w-8 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text";
  return (
    <>
      <button onClick={() => downloadPgn(pgnFileName(pgn), cleanPgn(pgn))} className={icon} title="Download PGN" aria-label="Download PGN">
        <Download size={16} />
      </button>
      <button
        onClick={async () => {
          await navigator.clipboard.writeText(cleanPgn(pgn));
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className={icon}
        title="Copy PGN"
        aria-label="Copy PGN"
      >
        {copied ? <Check size={16} className="text-success" /> : <Copy size={16} />}
      </button>
    </>
  );
}
