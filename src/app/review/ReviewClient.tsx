"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Chess, type Square } from "chess.js";
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  FileDown,
  GraduationCap,
  RefreshCcw,
  Sparkles,
} from "lucide-react";
import { Board, type Arrow, type Badge } from "@/components/board/Board";
import { MoveList } from "@/components/board/MoveList";
import { ClassIcon, EvalBar, EvalGraph } from "@/components/review/EvalViz";
import { Markdown } from "@/components/Markdown";
import { Button, Card, buttonClass } from "@/components/ui";
import { useGame } from "@/lib/chess/useGame";
import { CLASS_META, CLASS_ORDER, classCounts, reviewGame, type ReviewSummary } from "@/lib/engine/review";
import { formatScore } from "@/lib/engine/engine";
import { useGames, type SavedGame } from "@/lib/data/games";
import { useSession } from "@/lib/data/session";
import { useAddXp, XP } from "@/lib/data/progress";
import { useSettings } from "@/lib/settings";
import { exportReviewDocx } from "@/lib/export-docx";

type Loaded = {
  id?: string;
  pgn: string;
  player: "w" | "b";
  review?: ReviewSummary;
  own: boolean;
  saved?: SavedGame;
};

export function ReviewClient() {
  const params = useSearchParams();
  const gameId = params.get("game");
  const { games, save, get } = useGames();
  const { supabase, userId } = useSession();
  const { settings } = useSettings();
  const addXp = useAddXp();

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [review, setReview] = useState<ReviewSummary | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [coach, setCoach] = useState<{ loading: boolean; text?: string; error?: string }>({ loading: false });
  const [exporting, setExporting] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const game = useGame();
  const runToken = useRef(0);

  // Load the game: this browser first, then Supabase (own games on another device, or a coach viewing a student).
  useEffect(() => {
    if (!gameId || userId === undefined) return;
    const local = get(gameId);
    if (local) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the saved game from local storage
      setLoaded({ id: local.id, pgn: local.pgn, player: local.color, review: local.review, own: true, saved: local });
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

  const { loadPgn } = game;
  useEffect(() => {
    if (!loaded) return;
    loadPgn(loaded.pgn);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- new game loaded
    setFlipped(loaded.player === "b");
    setReview(loaded.review ?? null);
    setCoach({ loading: false });
  }, [loaded, loadPgn]);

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
    game.goTo(0);
    if (loaded?.own && loaded.saved) {
      save({ ...loaded.saved, review: result });
      addXp(XP.review);
    } else if (loaded?.own && loaded.id && supabase) {
      void supabase.from("games").update({ review: result }).eq("id", loaded.id);
    }
  }, [game, loaded, save, addXp, supabase]);

  // Review automatically once a game without a review is loaded.
  const autoStarted = useRef<string | null>(null);
  useEffect(() => {
    if (!loaded || review || !game.moves.length || progress) return;
    const key = loaded.id ?? loaded.pgn;
    if (autoStarted.current === key) return;
    autoStarted.current = key;
    void runReview();
  }, [loaded, review, game.moves.length, progress, runReview]);

  /* keyboard */
  const { goTo, ply } = game;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowLeft") goTo(ply - 1);
      else if (e.key === "ArrowRight") goTo(ply + 1);
      else if (e.key === "Home") goTo(0);
      else if (e.key === "End") goTo(Number.MAX_SAFE_INTEGER);
      else if (e.key.toLowerCase() === "f") setFlipped((f) => !f);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, ply]);

  const headers = game.headers;
  const white = headers.White ?? "White";
  const black = headers.Black ?? "Black";
  const result = headers.Result ?? "*";

  const current = game.ply > 0 ? game.moves[game.ply - 1] : null;
  const cls = review && game.ply > 0 ? review.classes[game.ply - 1] : null;
  const score = review ? review.evals[game.ply] ?? 0 : 0;

  const badges: Badge[] = current && cls ? [{ square: current.to, color: CLASS_META[cls].color, label: CLASS_META[cls].symbol }] : [];
  const shapes: Arrow[] = useMemo(() => {
    if (!review || game.ply === 0 || !cls || cls === "best" || cls === "book" || cls === "brilliant") return [];
    const bestUci = review.best[game.ply - 1];
    if (!bestUci) return [];
    return [{ from: bestUci.slice(0, 2) as Square, to: bestUci.slice(2, 4) as Square, color: "green" }];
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
        games={games}
        onImport={(pgn) => {
          const ok = (() => {
            try {
              new Chess().loadPgn(pgn);
              return true;
            } catch {
              return false;
            }
          })();
          if (ok) setLoaded({ pgn, player: "w", own: false });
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
        <Link href="/review" className={`${buttonClass("secondary")} mt-5`}>
          Back to games
        </Link>
      </div>
    );
  }

  const counts = review ? classCounts(review, game.startsWithBlack) : null;
  const explanation = (() => {
    if (!review || !current || !cls) return review ? "Step through the game with ← and →." : null;
    const meta = CLASS_META[cls];
    const bestSan = review.bestSan[game.ply - 1];
    let text = `${current.san} is ${cls === "excellent" || cls === "inaccuracy" ? "an" : "a"} ${meta.label.toLowerCase()} move`;
    if (cls === "book") text = `${current.san} is a book move`;
    if (cls === "best") text = `${current.san} is the best move`;
    if (cls === "brilliant") text = `${current.san} is brilliant!`;
    if (bestSan && cls !== "best" && cls !== "book" && cls !== "brilliant") text += `. Best was ${bestSan}`;
    return text + ".";
  })();

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6 p-4 md:p-8 lg:flex-row lg:items-start">
      <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-12rem))] flex-1 lg:mx-0">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium">{flipped ? white : black}</span>
          {review?.opening && <span className="truncate pl-4 text-xs text-muted">{review.opening.eco} · {review.opening.name}</span>}
        </div>
        <div className="flex gap-2.5">
          <EvalBar score={score} flipped={flipped} />
          <div className="min-w-0 flex-1">
            <Board
              fen={game.fen}
              orientation={flipped ? "black" : "white"}
              movable="none"
              lastMove={game.lastMove}
              badges={badges}
              shapes={shapes}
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

      <Card className="flex w-full flex-col overflow-hidden lg:sticky lg:top-8 lg:max-h-[calc(100dvh-4rem)] lg:w-[340px] lg:shrink-0 xl:w-[400px]">
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-semibold tracking-tight">
              {white} vs {black}
            </h1>
            <p className="text-xs text-muted">
              {result} {headers.Termination ? `· ${headers.Termination}` : ""}
            </p>
          </div>
          <button
            onClick={() => setFlipped((f) => !f)}
            className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text"
            title="Flip board (F)"
          >
            <RefreshCcw size={16} />
          </button>
        </div>

        <AnimatePresence>
          {progress && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="border-b border-line px-4 py-4">
              <p className="mb-2 text-sm">Analyzing with Stockfish…</p>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                <motion.div className="h-full rounded-full bg-accent" animate={{ width: `${(progress.done / progress.total) * 100}%` }} />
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
                  <p className="text-2xl font-semibold tabular">{review.accuracy[c]}</p>
                  <p className="text-[10px] uppercase tracking-wide opacity-60">Accuracy</p>
                </div>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-[1fr_auto_2.5rem_2.5rem] items-center gap-x-2 gap-y-1 text-[13px]">
              {CLASS_ORDER.map((c) => (
                <div key={c} className="contents">
                  <span className="text-muted">{CLASS_META[c].label}</span>
                  <ClassIcon cls={c} size={15} />
                  <span className="text-right tabular" style={{ color: counts.w[c] ? CLASS_META[c].color : undefined }}>
                    {counts.w[c]}
                  </span>
                  <span className="text-right tabular" style={{ color: counts.b[c] ? CLASS_META[c].color : undefined }}>
                    {counts.b[c]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {explanation && (
          <div className="flex items-center gap-2.5 border-b border-line px-4 py-3 text-sm">
            {cls && <ClassIcon cls={cls} size={20} />}
            <span>{explanation}</span>
            {review && <span className="ml-auto font-mono text-xs text-muted">{formatScore(score)}</span>}
          </div>
        )}

        <div className="flex min-h-[160px] flex-1 flex-col lg:min-h-[120px]">
          <MoveList
            moves={game.moves}
            ply={game.ply}
            startMoveNumber={game.startMoveNumber}
            startsWithBlack={game.startsWithBlack}
            onSelect={game.goTo}
            decorate={(p) => (review ? <ClassIcon cls={review.classes[p - 1]} size={13} /> : null)}
          />
        </div>

        <div className="grid grid-cols-4 gap-1 border-t border-line p-2">
          <Nav onClick={() => game.goTo(0)} disabled={game.ply === 0} label="First">
            <ChevronFirst size={18} />
          </Nav>
          <Nav onClick={() => game.goTo(game.ply - 1)} disabled={game.ply === 0} label="Previous">
            <ChevronLeft size={18} />
          </Nav>
          <Nav onClick={() => game.goTo(game.ply + 1)} disabled={game.atEnd} label="Next">
            <ChevronRight size={18} />
          </Nav>
          <Nav onClick={() => game.goTo(game.moves.length)} disabled={game.atEnd} label="Last">
            <ChevronLast size={18} />
          </Nav>
        </div>

        {review && (
          <div className="border-t border-line p-3">
            {coach.text ? (
              <div className="max-h-[50vh] overflow-y-auto rounded-lg bg-surface-2 p-4">
                <p className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-accent">
                  <GraduationCap size={14} /> AI coach
                </p>
                <Markdown text={coach.text} />
              </div>
            ) : (
              coach.error && <p className="mb-2 text-sm text-danger">{coach.error}</p>
            )}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button size="sm" variant={coach.text ? "secondary" : "primary"} onClick={askCoach} disabled={coach.loading}>
                <Sparkles size={14} /> {coach.loading ? "Thinking…" : coach.text ? "Ask again" : "Ask the coach"}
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

function Picker({ games, onImport }: { games: SavedGame[]; onImport: (pgn: string) => boolean }) {
  const [text, setText] = useState("");
  const [error, setError] = useState(false);
  return (
    <div className="mx-auto max-w-4xl p-5 md:p-10">
      <h1 className="text-2xl font-semibold tracking-tight">Game review</h1>
      <p className="mt-1 text-sm text-muted">Stockfish checks every move, then the AI coach explains what mattered.</p>

      <div className="mt-8 grid gap-5 md:grid-cols-[1fr_1fr]">
        <Card className="p-5">
          <h2 className="font-semibold">Paste a game</h2>
          <p className="mt-1 text-sm text-muted">A PGN from Lichess, Chess.com or anywhere else.</p>
          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              setError(!onImport(text.trim()));
            }}
          >
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(false);
              }}
              rows={7}
              placeholder={'[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 …'}
              className="w-full resize-none rounded-lg border border-line bg-surface-2 p-3 font-mono text-xs placeholder:text-faint focus:border-accent focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xs text-danger">{error ? "That PGN couldn't be read." : ""}</span>
              <Button type="submit" variant="primary" size="sm" disabled={!text.trim()}>
                Review
              </Button>
            </div>
          </form>
        </Card>

        <Card className="flex flex-col p-5">
          <h2 className="font-semibold">Your recent games</h2>
          {games.length === 0 ? (
            <div className="grid flex-1 place-items-center py-8 text-center text-sm text-faint">
              <div>
                No games yet.
                <Link href="/play" className={`${buttonClass("secondary", "sm")} mt-3 flex`}>
                  Play a bot
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-3 -mx-2 max-h-[340px] divide-y divide-line overflow-y-auto">
              {games.slice(0, 30).map((g) => (
                <Link key={g.id} href={`/review?game=${g.id}`} className="flex items-center gap-3 px-2 py-2.5 hover:bg-surface-2">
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
                      {new Date(g.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {g.reason}
                    </span>
                  </span>
                  {g.review && (
                    <span className="text-sm font-semibold tabular text-accent">{g.color === "w" ? g.review.accuracy.w : g.review.accuracy.b}</span>
                  )}
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
