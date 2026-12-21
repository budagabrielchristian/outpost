"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Chess, DEFAULT_POSITION, type Square } from "chess.js";
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  Handshake,
  Lightbulb,
  RefreshCcw,
  Undo2,
  Swords,
  ArrowLeft,
} from "lucide-react";
import { Board, type Arrow, type BoardMove } from "@/components/board/Board";
import { MoveList } from "@/components/board/MoveList";
import { BotAvatar, Clock, PlayerBar, material } from "@/components/play/parts";
import { Avatar } from "@/components/shell/Sidebar";
import { Button, Card, buttonClass } from "@/components/ui";
import { BOTS, botAcceptsDraw, chooseBotMove, getBot, type Bot } from "@/lib/engine/bots";
import { getEngine } from "@/lib/engine/engine";
import { loadBook } from "@/lib/openings";
import { useGame } from "@/lib/chess/useGame";
import { useClock } from "@/lib/chess/useClock";
import { useRatings, useAddXp, XP } from "@/lib/data/progress";
import { newGameId, useGames } from "@/lib/data/games";
import { useSession } from "@/lib/data/session";
import { formatRating, updateRating } from "@/lib/rating";
import { useSettings } from "@/lib/settings";
import { playSound } from "@/lib/sounds";

type TimeControl = { id: string; label: string; initial: number; inc: number };
const TIME_CONTROLS: TimeControl[] = [
  { id: "none", label: "No clock", initial: 0, inc: 0 },
  { id: "3+2", label: "3 + 2", initial: 180_000, inc: 2000 },
  { id: "5+3", label: "5 + 3", initial: 300_000, inc: 3000 },
  { id: "10+0", label: "10 min", initial: 600_000, inc: 0 },
  { id: "15+10", label: "15 + 10", initial: 900_000, inc: 10_000 },
];

type Phase = "setup" | "playing" | "over";
type Outcome = { result: "win" | "loss" | "draw"; reason: string; ratingBefore: number; ratingAfter: number; gameId: string };

const STYLE_LABEL: Record<Bot["style"], string> = {
  balanced: "Balanced",
  aggressive: "Aggressive",
  solid: "Solid",
  tricky: "Tricky",
  positional: "Positional",
};

function uciToMove(uci: string): BoardMove {
  return {
    from: uci.slice(0, 2) as Square,
    to: uci.slice(2, 4) as Square,
    promotion: (uci[4] as BoardMove["promotion"]) || undefined,
  };
}

export function PlayClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialBot = searchParams.get("bot") ?? undefined;
  const assignmentId = searchParams.get("assignment");
  const { settings } = useSettings();
  const { profile, supabase, userId } = useSession();
  const [ratings, setRatings] = useRatings();
  const addXp = useAddXp();
  const { save } = useGames();

  const [phase, setPhase] = useState<Phase>("setup");
  const assignmentBotRef = useRef(initialBot);
  const [botId, setBotId] = useState(initialBot && BOTS.some((b) => b.id === initialBot) ? initialBot : "ines");
  const [colorChoice, setColorChoice] = useState<"w" | "random" | "b">("random");
  const [tcId, setTcId] = useState("10+0");
  const [mode, setMode] = useState<"rated" | "training">("rated");
  const [userColor, setUserColor] = useState<"w" | "b">("w");
  const [thinking, setThinking] = useState(false);
  const [premove, setPremove] = useState<BoardMove | null>(null);
  const [hint, setHint] = useState<Arrow[]>([]);
  const [speech, setSpeech] = useState<string>("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const bot = getBot(botId);
  const botColor = userColor === "w" ? "b" : "w";
  const tc = TIME_CONTROLS.find((t) => t.id === tcId) ?? TIME_CONTROLS[0];
  const game = useGame();
  const gameRef = useRef(game);

  // Start Stockfish and the opening book while the player is still choosing, so the first reply is quick.
  useEffect(() => {
    getEngine("play");
    void loadBook().catch(() => {});
  }, []);
  const clockRef = useRef<ReturnType<typeof useClock> | null>(null);
  const token = useRef(0); // invalidates bot moves from a previous game or a takeback
  const finishedRef = useRef(false);

  const sound = useCallback((name: Parameters<typeof playSound>[0]) => settings.sound && playSound(name, settings.volume), [settings.sound, settings.volume]);

  /* ───────────── finishing ───────────── */

  const finish = useCallback(
    (result: "1-0" | "0-1" | "1/2-1/2", reason: string) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      token.current++;
      setThinking(false);
      setPremove(null);
      clockRef.current?.stop();
      getEngine("play").cancelAll();
      sound("end");

      const userScore = result === "1/2-1/2" ? 0.5 : (result === "1-0") === (userColor === "w") ? 1 : 0;
      const outcomeResult = userScore === 1 ? "win" : userScore === 0 ? "loss" : "draw";
      const before = ratings.bots;
      const after = mode === "rated" ? updateRating(before, bot.rating, userScore) : before;
      if (mode === "rated") {
        setRatings({ ...ratings, bots: after });
        if (supabase && userId) void supabase.from("profiles").update({ rating: Math.round(after.r) }).eq("id", userId);
      }
      if (assignmentId && supabase && gameRef.current.moves.length >= 10 && getBot(assignmentBotRef.current ?? "").id === bot.id) {
        void supabase.from("assignments").update({ completed_at: new Date().toISOString() }).eq("id", assignmentId);
      }
      addXp(outcomeResult === "win" ? XP.gameWin : outcomeResult === "draw" ? XP.gameDraw : XP.gameLoss);
      setSpeech(outcomeResult === "loss" ? bot.onWin : outcomeResult === "win" ? bot.onLoss : "A draw. Fair enough.");

      // Save the game with full headers.
      const chess = new Chess();
      for (const m of gameRef.current.moves) chess.move(m.san);
      const me = profile?.display_name ?? "You";
      chess.setHeader("Event", mode === "rated" ? "Outpost rated game" : "Outpost training game");
      chess.setHeader("Date", new Date().toISOString().slice(0, 10).replace(/-/g, "."));
      chess.setHeader("White", userColor === "w" ? me : bot.name);
      chess.setHeader("Black", userColor === "b" ? me : bot.name);
      chess.setHeader("WhiteElo", String(userColor === "w" ? before.r : bot.rating));
      chess.setHeader("BlackElo", String(userColor === "b" ? before.r : bot.rating));
      chess.setHeader("TimeControl", tc.initial ? `${tc.initial / 1000}+${tc.inc / 1000}` : "-");
      chess.setHeader("Result", result);
      chess.setHeader("Termination", reason);
      const id = newGameId();
      save({
        id,
        opponent: bot.id,
        opponentName: bot.name,
        opponentRating: bot.rating,
        color: userColor,
        result: outcomeResult,
        reason,
        pgn: chess.pgn(),
        ratingAfter: after.r,
        ratingDelta: after.r - before.r,
        createdAt: new Date().toISOString(),
      });
      setOutcome({ result: outcomeResult, reason, ratingBefore: before.r, ratingAfter: after.r, gameId: id });
      setPhase("over");
    },
    [addXp, assignmentId, bot, mode, profile, ratings, save, setRatings, sound, supabase, tc, userColor, userId],
  );

  const clock = useClock(
    useCallback(
      (side: "w" | "b") => {
        // Flagged: a loss, unless the opponent can't possibly mate.
        const chess = new Chess(gameRef.current.lastFen);
        const opp = side === "w" ? "b" : "w";
        const pieces = chess.board().flat().filter((p) => p && p.color === opp && p.type !== "k");
        const canMate = pieces.some((p) => p!.type !== "b" && p!.type !== "n") || pieces.length >= 2;
        finish(canMate ? (side === "w" ? "0-1" : "1-0") : "1/2-1/2", canMate ? "timeout" : "timeout vs insufficient material");
      },
      [finish],
    ),
  );
  useEffect(() => {
    clockRef.current = clock;
    gameRef.current = game;
  });

  /* ───────────── starting ───────────── */

  function start() {
    const color = colorChoice === "random" ? (Math.random() < 0.5 ? "w" : "b") : colorChoice;
    token.current++;
    finishedRef.current = false;
    setUserColor(color);
    setOutcome(null);
    setPremove(null);
    setHint([]);
    setThinking(false);
    setSpeech(bot.greeting);
    game.restart(DEFAULT_POSITION);
    clock.reset(tc.initial, tc.inc);
    setPhase("playing");
    sound("start");
    getEngine("play"); // warm up the worker
  }

  /* ───────────── bot moves ───────────── */

  const plies = game.moves.length;
  const turn = game.lastFen.split(" ")[1] as "w" | "b";

  useEffect(() => {
    if (phase !== "playing" || game.end || turn !== botColor) return;
    const my = ++token.current;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- shows the "thinking" dots while the engine works
    setThinking(true);
    const started = performance.now();
    const fen = game.lastFen;
    const low = clock.enabled && clock.times[botColor] < 20000;
    const minDelay = low ? 150 : 350 + Math.random() * (bot.rating < 1300 ? 900 : 1500);
    void chooseBotMove(bot, fen, plies).then(async (uci) => {
      const wait = Math.max(0, minDelay - (performance.now() - started));
      await new Promise((r) => setTimeout(r, wait));
      if (token.current !== my || !uci) return;
      setThinking(false);
      gameRef.current.move(uciToMove(uci), { atEnd: true });
      clockRef.current?.press(botColor);
    });
    // Only re-run when the position changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, game.lastFen, botColor]);

  // Play a queued premove as soon as it's our turn.
  useEffect(() => {
    if (phase !== "playing" || game.end || turn !== userColor || !premove) return;
    const pm = premove;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consume the premove
    setPremove(null);
    const legal = new Chess(game.lastFen).moves({ verbose: true }).some((m) => m.from === pm.from && m.to === pm.to);
    if (legal) {
      game.move(pm, { atEnd: true });
      clock.press(userColor);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.lastFen, turn]);

  // Game over by the rules.
  useEffect(() => {
    if (phase === "playing" && game.end) finish(game.end.result, game.end.reason);
  }, [phase, game.end, finish]);

  /* ───────────── user actions ───────────── */

  function onUserMove(m: BoardMove) {
    if (phase !== "playing" || turn !== userColor) return;
    setHint([]);
    const played = game.move(m, { atEnd: true });
    if (played) clock.press(userColor);
  }

  function takeback() {
    if (mode !== "training" || phase !== "playing" || plies === 0) return;
    token.current++;
    getEngine("play").cancelAll();
    setThinking(false);
    setPremove(null);
    setHint([]);
    const n = turn === userColor ? 2 : 1;
    const remaining = plies - n;
    // Never take back into a position where the bot must move first again with no user move.
    game.takeback(remaining < 0 ? plies : n);
    sound("move");
  }

  async function showHint() {
    if (mode !== "training" || turn !== userColor) return;
    const { bestmove } = await getEngine("analysis").search(game.lastFen, { depth: 14 });
    if (bestmove) setHint([{ from: bestmove.slice(0, 2) as Square, to: bestmove.slice(2, 4) as Square, color: "green" }]);
  }

  async function offerDraw() {
    if (plies < 20) {
      setSpeech("Too early for a draw. Let's play on!");
      return;
    }
    setSpeech("Hmm, let me think about that…");
    const accept = await botAcceptsDraw(game.lastFen, botColor);
    if (accept) finish("1/2-1/2", "agreement");
    else setSpeech("No thanks. I like my position.");
  }

  function resign() {
    if (plies < 2) {
      // Aborting before both sides moved doesn't count.
      token.current++;
      clock.stop();
      setPhase("setup");
      return;
    }
    finish(userColor === "w" ? "0-1" : "1-0", "resignation");
  }

  /* ───────────── keyboard ───────────── */

  const { goTo, ply } = game;
  useEffect(() => {
    if (phase === "setup") return;
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowLeft") goTo(ply - 1);
      else if (e.key === "ArrowRight") goTo(ply + 1);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, goTo, ply]);

  /* ───────────── render ───────────── */

  if (phase === "setup") {
    return (
      <Setup
        botId={botId}
        setBotId={setBotId}
        colorChoice={colorChoice}
        setColorChoice={setColorChoice}
        tcId={tcId}
        setTcId={setTcId}
        mode={mode}
        setMode={setMode}
        onStart={start}
        rating={formatRating(ratings.bots)}
      />
    );
  }

  const orientation = userColor === "w" ? "white" : "black";
  const mat = material(game.fen);
  const me = profile?.display_name ?? "You";
  const lowTime = (side: "w" | "b") => clock.times[side] < 20000;

  const topBar = (
    <PlayerBar
      avatar={<BotAvatar bot={bot} size={38} />}
      name={bot.name}
      rating={bot.rating}
      captured={mat.captured[botColor]}
      advantage={botColor === "w" ? mat.diff : -mat.diff}
      thinking={thinking}
      clock={clock.enabled ? <Clock ms={clock.times[botColor]} active={clock.running === botColor} low={lowTime(botColor)} /> : undefined}
    />
  );
  const bottomBar = (
    <PlayerBar
      avatar={<Avatar name={me} size={38} />}
      name={me}
      rating={mode === "rated" ? formatRating(ratings.bots) : undefined}
      captured={mat.captured[userColor]}
      advantage={userColor === "w" ? mat.diff : -mat.diff}
      clock={clock.enabled ? <Clock ms={clock.times[userColor]} active={clock.running === userColor} low={lowTime(userColor)} /> : undefined}
    />
  );

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6 p-4 md:p-8 lg:flex-row lg:items-start">
      <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-11rem))] flex-1 lg:mx-0">
        {topBar}
        <Board
          fen={game.fen}
          orientation={orientation}
          movable={phase === "playing" && game.atEnd ? userColor : "none"}
          lastMove={game.lastMove}
          onMove={onUserMove}
          premove={premove}
          onPremove={phase === "playing" && game.atEnd ? setPremove : undefined}
          shapes={game.atEnd ? hint : []}
        />
        {bottomBar}
      </div>

      <Card className="flex w-full flex-col overflow-hidden lg:sticky lg:top-8 lg:h-[min(calc(100dvh-4rem),760px)] lg:w-[320px] lg:shrink-0 xl:w-[380px]">
        <div className="flex items-start gap-3 border-b border-line p-4">
          <BotAvatar bot={bot} size={40} />
          <AnimatePresence mode="wait">
            <motion.div
              key={speech}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="relative min-w-0 flex-1 rounded-xl rounded-tl-sm bg-surface-2 px-3 py-2 text-sm"
            >
              {speech}
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5 text-xs text-muted">
          <span>
            {mode === "rated" ? "Rated" : "Training"} · {tc.label}
          </span>
          {game.end && <span className="font-medium text-text">{game.end.result}</span>}
        </div>

        <div className="flex min-h-[180px] flex-1 flex-col lg:min-h-0">
          <MoveList
            moves={game.moves}
            ply={game.ply}
            startMoveNumber={game.startMoveNumber}
            startsWithBlack={game.startsWithBlack}
            onSelect={game.goTo}
          />
        </div>

        <div className="grid grid-cols-2 gap-1 border-t border-line p-2">
          <NavBtn label="Previous" onClick={() => game.goTo(game.ply - 1)} disabled={game.ply === 0}>
            <ChevronLeft size={18} />
          </NavBtn>
          <NavBtn label="Next" onClick={() => game.goTo(game.ply + 1)} disabled={game.atEnd}>
            <ChevronRight size={18} />
          </NavBtn>
        </div>

        {phase === "playing" ? (
          <div className="grid grid-cols-4 gap-2 border-t border-line p-3">
            <Action label="Takeback" onClick={takeback} disabled={mode !== "training" || plies === 0}>
              <Undo2 size={16} />
            </Action>
            <Action label="Hint" onClick={showHint} disabled={mode !== "training" || turn !== userColor}>
              <Lightbulb size={16} />
            </Action>
            <Action label="Draw" onClick={offerDraw}>
              <Handshake size={16} />
            </Action>
            <Action label={plies < 2 ? "Abort" : "Resign"} onClick={resign} danger>
              <Flag size={16} />
            </Action>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 border-t border-line p-3">
            <Button size="sm" onClick={start}>
              <RefreshCcw size={14} /> Rematch
            </Button>
            <Button size="sm" variant="primary" onClick={() => outcome && router.push(`/review?game=${outcome.gameId}`)}>
              Review game
            </Button>
          </div>
        )}
      </Card>

      <AnimatePresence>
        {phase === "over" && outcome && (
          <ResultModal
            outcome={outcome}
            bot={bot}
            rated={mode === "rated"}
            onClose={() => setOutcome(null)}
            onRematch={start}
            onNew={() => setPhase("setup")}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/* ───────────────────────── setup screen ───────────────────────── */

function Setup(props: {
  botId: string;
  setBotId: (id: string) => void;
  colorChoice: "w" | "random" | "b";
  setColorChoice: (c: "w" | "random" | "b") => void;
  tcId: string;
  setTcId: (id: string) => void;
  mode: "rated" | "training";
  setMode: (m: "rated" | "training") => void;
  onStart: () => void;
  rating: string;
}) {
  const bot = getBot(props.botId);
  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Play the bots</h1>
          <p className="mt-1 text-sm text-muted">Pick an opponent. Each one plays at its rating, with its own style.</p>
        </div>
        <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
          Your bot rating <span className="ml-1 font-semibold text-accent tabular">{props.rating}</span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {BOTS.map((b) => {
            const active = b.id === props.botId;
            return (
              <button
                key={b.id}
                onClick={() => props.setBotId(b.id)}
                onDoubleClick={props.onStart}
                className={`group relative flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                  active ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-line-strong"
                }`}
              >
                <BotAvatar bot={b} size={48} />
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="font-semibold">{b.name}</span>
                    <span className={`text-sm tabular ${active ? "text-accent" : "text-muted"}`}>{b.rating}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">{STYLE_LABEL[b.style]}</span>
                </span>
              </button>
            );
          })}
        </div>

        <Card className="p-5 lg:sticky lg:top-10">
          <div className="flex items-center gap-4">
            <BotAvatar bot={bot} size={64} />
            <div>
              <p className="text-lg font-semibold">{bot.name}</p>
              <p className="text-sm text-muted">
                <span className="tabular">{bot.rating}</span> · {STYLE_LABEL[bot.style]}
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm text-muted">{bot.tagline}</p>

          <Field label="Play as">
            <Choice
              value={props.colorChoice}
              onChange={props.setColorChoice}
              options={[
                { value: "w", label: "White" },
                { value: "random", label: "Random" },
                { value: "b", label: "Black" },
              ]}
            />
          </Field>
          <Field label="Time">
            <div className="flex flex-wrap gap-1.5">
              {TIME_CONTROLS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => props.setTcId(t.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[13px] transition-colors ${
                    props.tcId === t.id ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-text"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Mode">
            <Choice
              value={props.mode}
              onChange={props.setMode}
              options={[
                { value: "rated", label: "Rated" },
                { value: "training", label: "Training" },
              ]}
            />
            <p className="mt-2 text-xs text-faint">
              {props.mode === "rated" ? "Counts for your rating. No takebacks or hints." : "Takebacks and hints allowed. Rating unchanged."}
            </p>
          </Field>

          <Button variant="primary" size="lg" className="mt-6 w-full" onClick={props.onStart}>
            <Swords size={18} /> Play {bot.name}
          </Button>
        </Card>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-5">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-faint">{label}</p>
      {children}
    </div>
  );
}

function Choice<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="grid rounded-lg border border-line bg-surface-2 p-0.5" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-md py-1.5 text-[13px] transition-colors ${value === o.value ? "bg-surface text-text shadow-sm ring-1 ring-line" : "text-muted hover:text-text"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function NavBtn({ children, label, onClick, disabled }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="grid h-9 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function Action({
  children,
  label,
  onClick,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex flex-col items-center gap-1 rounded-lg py-2 text-[11px] transition-colors disabled:opacity-30 ${
        danger ? "text-muted hover:bg-danger/10 hover:text-danger" : "text-muted hover:bg-surface-2 hover:text-text"
      }`}
    >
      {children}
      {label}
    </button>
  );
}

/* ───────────────────────── result ───────────────────────── */

function ResultModal({
  outcome,
  bot,
  rated,
  onClose,
  onRematch,
  onNew,
}: {
  outcome: Outcome;
  bot: Bot;
  rated: boolean;
  onClose: () => void;
  onRematch: () => void;
  onNew: () => void;
}) {
  const delta = outcome.ratingAfter - outcome.ratingBefore;
  const title = outcome.result === "win" ? "You won" : outcome.result === "loss" ? `${bot.name} won` : "Draw";
  return (
    <motion.div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-[2px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.92, y: 12, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 30 }}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className={`px-6 pb-5 pt-7 text-center ${outcome.result === "win" ? "bg-accent-soft" : ""}`}>
          <p className="text-2xl font-semibold tracking-tight">{title}</p>
          <p className="mt-1 text-sm capitalize text-muted">by {outcome.reason}</p>
          {rated && (
            <div className="mt-5 flex items-baseline justify-center gap-2">
              <CountUp from={outcome.ratingBefore} to={outcome.ratingAfter} />
              <span className={`text-sm font-semibold tabular ${delta > 0 ? "text-success" : delta < 0 ? "text-danger" : "text-muted"}`}>
                {delta > 0 ? `+${delta}` : delta}
              </span>
            </div>
          )}
        </div>
        <div className="grid gap-2 p-4">
          <Link href={`/review?game=${outcome.gameId}`} className={buttonClass("primary", "lg")}>
            Review game
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={onRematch}>
              <RefreshCcw size={15} /> Rematch
            </Button>
            <Button onClick={onNew}>
              <ArrowLeft size={15} /> New bot
            </Button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function CountUp({ from, to }: { from: number; to: number }) {
  const [value, setValue] = useState(from);
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 900);
      setValue(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, to]);
  return <span className="text-4xl font-semibold tabular">{value}</span>;
}

