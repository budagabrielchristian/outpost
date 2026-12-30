"use client";

import { send } from "@/lib/data/send";
import Link from "next/link";
import { startTransition, useCallback, useEffect, useId, useRef, useState, ViewTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Chess, DEFAULT_POSITION, type Square } from "chess.js";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Crosshair, Eye, Flag, Handshake, Lightbulb, Lock, Pause, Play, RefreshCcw, Swords, Trophy, Undo2 } from "lucide-react";
import { Board, type Arrow, type BoardMove } from "@/components/board/Board";
import { MoveList } from "@/components/board/MoveList";
import { BotAvatar, Clock, PlayerBar, material } from "@/components/play/parts";
import { Avatar } from "@/components/shell/Sidebar";
import { Button, Card, PageHeader, buttonClass } from "@/components/ui";
import { BOTS, botAcceptsDraw, chooseBotMove, getBot, type Bot } from "@/lib/engine/bots";
import { isBotId, levelBotId } from "@/lib/engine/bot-data";
import { DIVISIONS, LEAGUE_TC, leaguePoints, rivalsFor, useBotLeague, type Rival } from "@/lib/league";
import { getEngine } from "@/lib/engine/engine";
import { loadBook } from "@/lib/openings";
import { useAutoplay } from "@/lib/chess/useAutoplay";
import { useGame } from "@/lib/chess/useGame";
import { useBroadcastBotGame } from "@/lib/bot-live";
import type { LessonBotGame } from "@/lib/lesson-board";
import { useClock } from "@/lib/chess/useClock";
import { useRatings, useAddXp, XP } from "@/lib/data/progress";
import { newGameId, useGames } from "@/lib/data/games";
import { useSession } from "@/lib/data/session";
import { formatRating, updateRating } from "@/lib/rating";
import { useSettings } from "@/lib/settings";
import { playSound } from "@/lib/sounds";

type TimeControl = { id: string; label: string; initial: number; inc: number };
export const TIME_CONTROLS: TimeControl[] = [
  { id: "none", label: "No clock", initial: 0, inc: 0 },
  { id: "3+2", label: "3 + 2", initial: 180_000, inc: 2000 },
  { id: "5+3", label: "5 + 3", initial: 300_000, inc: 3000 },
  { id: "10+0", label: "10 min", initial: 600_000, inc: 0 },
  { id: "15+10", label: "15 + 10", initial: 900_000, inc: 10_000 },
];

type Phase = "setup" | "playing" | "over";
type Outcome = { result: "win" | "loss" | "draw"; reason: string; ratingBefore: number; ratingAfter: number; gameId: string; leaguePoints?: number };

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

/**
 * Play a bot. With `lesson`, the game is the one the coach set up in a lesson: it starts straight away,
 * unrated, from the coach's position, and the coach watches it inside the lesson room.
 */
export function PlayClient({ lesson }: { lesson?: LessonBotGame } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialBot = searchParams.get("bot") ?? undefined;
  const assignmentId = searchParams.get("assignment");
  const placement = searchParams.get("placement") === "1";
  const leagueGame = searchParams.get("league") === "1";
  const initialTc = searchParams.get("tc");
  const { settings } = useSettings();
  const { profile, supabase, userId } = useSession();
  const [ratings, setRatings, ratingsLoaded] = useRatings();
  const { state: league, setState: setLeague, pending: leaguePending } = useBotLeague(ratings.bots.r, ratingsLoaded);
  const addXp = useAddXp();
  const { save } = useGames();

  const [phase, setPhase] = useState<Phase>("setup");
  const assignmentBotRef = useRef(initialBot);
  const [botId, setBotId] = useState(lesson && isBotId(lesson.botId) ? lesson.botId : isBotId(initialBot) ? initialBot : "ines");
  const [colorChoice, setColorChoice] = useState<"w" | "random" | "b">("random");
  const [tcId, setTcId] = useState(
    lesson && TIME_CONTROLS.some((t) => t.id === lesson.tc) ? lesson.tc : initialTc && TIME_CONTROLS.some((t) => t.id === initialTc) ? initialTc : "10+0",
  );
  const [modeChoice, setMode] = useState<"rated" | "training">(lesson ? "training" : "rated");
  const [userColor, setUserColor] = useState<"w" | "b">(lesson?.color ?? "w");
  const [thinking, setThinking] = useState(false);
  const [premoves, setPremoves] = useState<BoardMove[]>([]);
  const [hint, setHint] = useState<Arrow[]>([]);
  const [speech, setSpeech] = useState<string>("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [liveId, setLiveId] = useState<string | null>(null); // this game, as the coach sees it

  const bot = getBot(botId);
  const botColor = userColor === "w" ? "b" : "w";
  // A league match: this week's rival, not played yet. It's rated, at the league clock, with a set color.
  const leagueRival: Rival | null = (!lesson && leagueGame && league && userId && rivalsFor(userId, league).find((r) => r.botId === botId)) || null;
  const rivalPlayed = !!leagueRival && !!league?.games.some((g) => g.rival === leagueRival.index);
  const [leagueMatch, setLeagueMatch] = useState(false); // this game is the league match
  const leagueLocked = leagueMatch || (phase === "setup" && !!leagueRival && !rivalPlayed);
  const mode = leagueLocked ? "rated" : modeChoice;
  const tc = leagueLocked ? LEAGUE_TC : (TIME_CONTROLS.find((t) => t.id === tcId) ?? TIME_CONTROLS[0]);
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
      setPremoves([]);
      clockRef.current?.stop();
      getEngine("play").cancelAll();
      sound("end");

      const userScore = result === "1/2-1/2" ? 0.5 : (result === "1-0") === (userColor === "w") ? 1 : 0;
      const outcomeResult = userScore === 1 ? "win" : userScore === 0 ? "loss" : "draw";
      const before = ratings.bots;
      const after = mode === "rated" ? updateRating(before, bot.rating, userScore) : before;
      if (mode === "rated") {
        setRatings({ ...ratings, bots: after });
      }
      if (!lesson && assignmentId && supabase && gameRef.current.moves.length >= 10 && getBot(assignmentBotRef.current ?? "").id === bot.id) {
        send(supabase.from("assignments").update({ completed_at: new Date().toISOString() }).eq("id", assignmentId));
      }
      // League game: only against this week's rival, rated, signed in.
      let earned: number | undefined;
      const rival = leagueMatch && league && userId ? rivalsFor(userId, league).find((r) => r.botId === bot.id) : undefined;
      if (rival && !league!.games.some((g) => g.rival === rival.index)) {
        earned = leaguePoints(outcomeResult);
        const entry = { at: Date.now(), rival: rival.index, botId: bot.id, botRating: bot.rating, result: outcomeResult, points: earned } as const;
        setLeague((s) => (s && s.week === league!.week ? { ...s, games: [...s.games, entry] } : s));
      }
      addXp(outcomeResult === "win" ? XP.gameWin : outcomeResult === "draw" ? XP.gameDraw : XP.gameLoss);
      setSpeech(outcomeResult === "loss" ? bot.onWin : outcomeResult === "win" ? bot.onLoss : "A draw. Fair enough.");

      // Save the game with full headers.
      const startFen = gameRef.current.startFen;
      const chess = new Chess(startFen);
      for (const m of gameRef.current.moves) chess.move(m.san);
      const me = profile?.display_name ?? "You";
      if (startFen !== DEFAULT_POSITION) {
        chess.setHeader("SetUp", "1");
        chess.setHeader("FEN", startFen);
      }
      chess.setHeader("Event", lesson ? "Boardside lesson game" : mode === "rated" ? "Boardside rated game" : "Boardside training game");
      chess.setHeader("Date", new Date().toISOString().slice(0, 10).replace(/-/g, "."));
      chess.setHeader("White", userColor === "w" ? me : bot.name);
      chess.setHeader("Black", userColor === "b" ? me : bot.name);
      chess.setHeader("WhiteElo", String(userColor === "w" ? before.r : bot.rating));
      chess.setHeader("BlackElo", String(userColor === "b" ? before.r : bot.rating));
      chess.setHeader("TimeControl", tc.initial ? `${tc.initial / 1000}+${tc.inc / 1000}` : "-");
      chess.setHeader("Result", result);
      chess.setHeader("Termination", reason);
      const id = liveId ?? newGameId();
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
      setOutcome({ result: outcomeResult, reason, ratingBefore: before.r, ratingAfter: after.r, gameId: id, leaguePoints: earned });
      setPhase("over");
    },
    [addXp, assignmentId, bot, mode, profile, ratings, save, setRatings, sound, supabase, tc, userColor, userId, leagueMatch, league, setLeague, liveId, lesson],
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
    const isMatch = !!leagueRival && !rivalPlayed;
    setLeagueMatch(isMatch);
    const color = lesson
      ? lesson.color
      : isMatch
        ? leagueRival.yourColor
        : colorChoice === "random"
          ? Math.random() < 0.5
            ? "w"
            : "b"
          : colorChoice;
    token.current++;
    finishedRef.current = false;
    setUserColor(color);
    setOutcome(null);
    setPremoves([]);
    setHint([]);
    setThinking(false);
    setSpeech(bot.greeting);
    setLiveId(lesson?.id ?? newGameId());
    game.restart(lesson?.fen ?? DEFAULT_POSITION);
    clock.reset(tc.initial, tc.inc);
    setPhase("playing");
    sound("start");
    getEngine("play"); // warm up the worker
  }

  /** From the picker: the board wipes in and the opponent travels to their seat. */
  const begin = () => startTransition(start);

  // A lesson game starts by itself, once per game the coach sets up.
  const lessonGameId = lesson?.id;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the coach started this game; set it up once
    if (lessonGameId) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonGameId]);

  /* ───────────── coach can watch ───────────── */

  const coachWatching = useBroadcastBotGame(
    liveId
      ? {
          gameId: liveId,
          botId: bot.id,
          botName: bot.name,
          botRating: bot.rating,
          color: userColor,
          mode,
          moves: game.moves.map((m) => m.san),
          startFen: game.startFen === DEFAULT_POSITION ? null : game.startFen,
          status: phase === "playing" ? "playing" : outcome ? "over" : "left",
          result: outcome?.result ?? null,
          reason: outcome?.reason ?? null,
          clock: () => {
            const c = clockRef.current;
            return c?.enabled ? { w: Math.round(c.times.w), b: Math.round(c.times.b), running: c.running, at: Date.now() } : null;
          },
        }
      : null,
  );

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

  // Play the next queued premove as soon as it's our turn.
  useEffect(() => {
    if (phase !== "playing" || game.end || turn !== userColor || !premoves.length) return;
    const [pm, ...rest] = premoves;
    const legal = new Chess(game.lastFen).moves({ verbose: true }).some((m) => m.from === pm.from && m.to === pm.to);
    // One that no longer works cancels everything queued behind it.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consume the premove
    setPremoves(legal ? rest : []);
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

  const queuePremove = (m: BoardMove | null) => setPremoves((q) => (m ? [...q, m] : []));

  function takeback() {
    if (mode !== "training" || phase !== "playing" || plies === 0) return;
    token.current++;
    getEngine("play").cancelAll();
    setThinking(false);
    setPremoves([]);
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
      // Aborting before both sides moved doesn't count. In a lesson, the coach's game starts again.
      token.current++;
      clock.stop();
      if (lesson) start();
      else setPhase("setup");
      return;
    }
    finish(userColor === "w" ? "0-1" : "1-0", "resignation");
  }

  /* ───────────── keyboard ───────────── */

  const { goTo, ply } = game;
  const auto = useAutoplay(ply, game.moves.length, goTo);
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

  if (phase === "setup" && lesson) {
    return <div className="mx-auto mt-24 h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />;
  }
  // A league link: wait for this week's table instead of flashing the normal bot picker.
  if (phase === "setup" && leagueGame && !lesson && leaguePending) {
    return (
      <div className="mx-auto max-w-lg animate-pulse p-5 md:p-10">
        <div className="h-[420px] rounded-2xl bg-surface" />
      </div>
    );
  }
  if (phase === "setup" && leagueRival && league) {
    return (
      <Screen key="match">
        <LeagueMatch rival={leagueRival} division={league.division} played={rivalPlayed} onStart={begin} />
      </Screen>
    );
  }
  if (phase === "setup") {
    return (
      <Screen key="setup">
      <Setup
        botId={botId}
        setBotId={setBotId}
        colorChoice={colorChoice}
        setColorChoice={setColorChoice}
        tcId={tcId}
        setTcId={setTcId}
        mode={mode}
        setMode={setMode}
        onStart={begin}
        rating={formatRating(ratings.bots)}
        onMyLevel={() => setBotId(levelBotId(ratings.bots.r, Math.floor(Math.random() * 20)))}
      />
      </Screen>
    );
  }

  const orientation = userColor === "w" ? "white" : "black";
  const mat = material(game.fen);
  const me = profile?.display_name ?? "You";
  const lowTime = (side: "w" | "b") => clock.times[side] < 20000;

  const topBar = (
    <PlayerBar
      avatar={
        <Opponent>
          <BotAvatar bot={bot} size={38} />
        </Opponent>
      }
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
      avatar={<Avatar name={me} src={profile?.avatar_url} size={38} />}
      name={me}
      rating={mode === "rated" ? formatRating(ratings.bots) : undefined}
      captured={mat.captured[userColor]}
      advantage={userColor === "w" ? mat.diff : -mat.diff}
      clock={clock.enabled ? <Clock ms={clock.times[userColor]} active={clock.running === userColor} low={lowTime(userColor)} /> : undefined}
    />
  );

  return (
    <Screen key="board">
    <div className={`mx-auto flex max-w-[1400px] flex-col gap-6 lg:flex-row lg:items-start ${lesson ? "" : "p-4 md:p-8"}`}>
      <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-11rem))] flex-1 lg:mx-0">
        {topBar}
        <Board
          fen={game.fen}
          orientation={orientation}
          movable={phase === "playing" && game.atEnd ? userColor : "none"}
          lastMove={game.lastMove}
          onMove={onUserMove}
          premoves={premoves}
          onPremove={phase === "playing" && game.atEnd ? queuePremove : undefined}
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
            {lesson ? "Lesson game" : leagueMatch ? "League match" : mode === "rated" ? "Rated" : "Training"} · {tc.label}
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
            emptyText={game.turn === userColor ? "Your move." : `${bot.name} moves first.`}
          />
        </div>

        <div className={`grid gap-1 border-t border-line p-2 ${phase === "over" ? "grid-cols-3" : "grid-cols-2"}`}>
          <NavBtn label="Previous" onClick={() => game.goTo(game.ply - 1)} disabled={game.ply === 0}>
            <ChevronLeft size={18} />
          </NavBtn>
          {phase === "over" && (
            <NavBtn label={auto.playing ? "Pause" : "Play the game"} onClick={auto.toggle} disabled={!game.moves.length}>
              {auto.playing ? <Pause size={18} className="text-accent" /> : <Play size={18} />}
            </NavBtn>
          )}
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
            <Action label={plies < 2 ? (lesson ? "Restart" : "Abort") : "Resign"} onClick={resign} danger>
              <Flag size={16} />
            </Action>
          </div>
        ) : lesson ? (
          <div className="border-t border-line p-3">
            <a href={outcome ? `/review?game=${outcome.gameId}` : undefined} target="_blank" rel="noreferrer" className={`${buttonClass("primary", "sm")} w-full`}>
              Review game in a new tab
            </a>
            <p className="mt-2 text-center text-[11px] text-faint">Your coach takes you back to the lesson board.</p>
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
        {coachWatching && phase === "playing" && (
          <p className="flex items-center justify-center gap-1.5 border-t border-line px-3 py-2 text-[11px] text-faint">
            <Eye size={12} /> {lesson ? "Your coach is watching this game" : "Your coach can watch this game live"}
          </p>
        )}
      </Card>

      <AnimatePresence>
        {phase === "over" && outcome && (
          <ResultModal
            outcome={outcome}
            bot={bot}
            rated={mode === "rated"}
            lesson={!!lesson}
            placement={placement}
            guest={!!supabase && userId === null}
            onClose={() => setOutcome(null)}
            onRematch={start}
            onNew={() => startTransition(() => setPhase("setup"))}
          />
        )}
      </AnimatePresence>
    </div>
    </Screen>
  );
}

/** The same picture in the picker and at the board, so it moves instead of being swapped. */
function Opponent({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition name="opponent" share="carry" default="none">
      <div className="shrink-0">{children}</div>
    </ViewTransition>
  );
}

/** Picker and board wipe over each other like pages do. */
function Screen({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="wipe-page" exit="wipe-old" default="none">
      <div className="bg-bg">{children}</div>
    </ViewTransition>
  );
}

/* ───────────────────────── league match ───────────────────────── */

function LeagueMatch({ rival, division, played, onStart }: { rival: Rival; division: number; played: boolean; onStart: () => void }) {
  const bot = getBot(rival.botId);
  const div = DIVISIONS[division];
  return (
    <div className="mx-auto grid min-h-[calc(100dvh-6rem)] max-w-lg place-items-center p-5">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="card relative w-full overflow-hidden rounded-3xl p-7 text-center"
      >
        <p className="relative flex items-center justify-center gap-2 text-xs font-medium" style={{ color: div.color }}>
          <Trophy size={13} /> {div.name} league · round {rival.index + 1} of 7
        </p>
        <motion.div className="relative mx-auto mt-5 w-fit">
          <Opponent>
            <BotAvatar bot={bot} size={76} />
          </Opponent>
        </motion.div>
        <p className="relative mt-4 text-2xl font-semibold tracking-[-0.02em]">{rival.name}</p>
        <p className="relative mt-0.5 text-sm text-muted">
          @{rival.handle} · <span className="tabular">{rival.rating}</span> · {rival.country}
        </p>
        {played ? (
          <>
            <p className="relative mt-6 text-sm text-muted">You&apos;ve already played {rival.name.split(" ")[0]} this week. Each rival counts once.</p>
            <Link href="/leagues" className={`${buttonClass("primary", "lg")} relative mt-5 w-full`}>
              Back to the league
            </Link>
          </>
        ) : (
          <>
            <div className="relative mt-6 grid grid-cols-3 gap-2 text-sm">
              {[
                ["You play", rival.yourColor === "w" ? "White" : "Black"],
                ["Clock", LEAGUE_TC.label],
                ["Counts", "Rated"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-line bg-surface-2/50 py-2.5">
                  <p className="text-[11px] text-faint">{k}</p>
                  <p className="font-medium">{v}</p>
                </div>
              ))}
            </div>
            <p className="relative mt-4 text-xs text-faint">Win 3 · draw 1 · loss 0. No takebacks or hints.</p>
            <Button variant="primary" size="lg" className="relative mt-5 w-full" onClick={onStart}>
              <Swords size={18} /> Start the match
            </Button>
            <Link href="/leagues" className="relative mt-3 inline-block text-sm text-muted hover:text-text">
              Not now
            </Link>
          </>
        )}
      </motion.div>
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
  onMyLevel: () => void;
  leagueNote?: string;
}) {
  const bot = getBot(props.botId);
  const isLevel = props.botId.startsWith("lv-");
  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <PageHeader title="Play the bots" subtitle="Pick an opponent. Each one plays at its rating, with its own style.">
        <div className="card rounded-xl px-4 py-2.5 text-sm text-muted">
          Your bot rating <span className="ml-1.5 text-base font-semibold text-accent tabular">{props.rating}</span>
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <button
            onClick={props.onMyLevel}
            className={`card card-hover group relative flex items-center gap-3.5 overflow-hidden rounded-2xl p-3.5 text-left sm:col-span-2 xl:col-span-3 ${
              isLevel ? "!border-accent" : ""
            }`}
          >
            <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-accent/30 bg-accent-soft text-accent ">
              <Crosshair size={22} />
            </span>
            <span className="relative min-w-0 flex-1">
              <span className="block font-semibold">Play my level</span>
              <span className="block text-xs text-muted">An opponent at exactly your rating ({props.rating}), new each time.</span>
            </span>
            <ArrowRight size={16} className="relative text-faint transition-transform group-hover:translate-x-0.5" />
          </button>
          {BOTS.map((b) => {
            const active = b.id === props.botId;
            return (
              <button
                key={b.id}
                onClick={() => props.setBotId(b.id)}
                onDoubleClick={props.onStart}
                className={`card card-hover group flex items-center gap-3.5 rounded-2xl p-3.5 text-left ${
                  active ? "!border-accent" : ""
                }`}
              >
                <span>
                  <BotAvatar bot={b} size={48} />
                </span>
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

        <Card className="relative overflow-hidden p-6 lg:sticky lg:top-10">
          <div key={bot.id} className="relative flex items-center gap-4">
            <Opponent>
              <BotAvatar bot={bot} size={64} />
            </Opponent>
            <div>
              <p className="text-xl font-semibold tracking-[-0.02em]">{bot.name}</p>
              <p className="text-sm text-muted">
                <span className="tabular">{bot.rating}</span> · {STYLE_LABEL[bot.style]}
              </p>
            </div>
          </div>
          <p key={`t-${bot.id}`} className="mt-4 text-sm leading-relaxed text-muted">{bot.tagline}</p>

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
                  className={`btn rounded-lg border px-3 py-1.5 text-[13px] tabular ${
                    props.tcId === t.id
                      ? "border-accent/50 bg-accent-soft text-accent "
                      : "border-line text-muted hover:border-line-strong hover:text-text"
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

          {props.leagueNote && (
            <p className="mt-5 flex items-center gap-2 rounded-xl border border-accent/30 bg-accent/[0.07] px-3 py-2.5 text-xs text-accent">
              <Trophy size={14} /> {props.leagueNote}
            </p>
          )}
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
      <p className="mb-2 text-xs font-medium text-faint">{label}</p>
      {children}
    </div>
  );
}

function Choice<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  const id = useId();
  return (
    <div className="grid rounded-md border border-line bg-surface-2/70 p-0.5" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`relative rounded-lg py-1.5 text-[13px] transition-colors duration-200 ${value === o.value ? "text-text" : "text-muted hover:text-text"}`}
        >
          {value === o.value && (
            <motion.span
              layoutId={`choice-${id}`}
              className="absolute inset-0 rounded-lg border border-line-strong bg-surface"
              transition={{ type: "spring", stiffness: 500, damping: 38 }}
            />
          )}
          <span className="relative">{o.label}</span>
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
      className={`btn flex flex-col items-center gap-1 rounded-md py-2 text-[11px] disabled:opacity-30 ${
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
  lesson,
  placement,
  guest,
  onClose,
  onRematch,
  onNew,
}: {
  outcome: Outcome;
  bot: Bot;
  rated: boolean;
  lesson?: boolean;
  placement?: boolean;
  guest?: boolean;
  onClose: () => void;
  onRematch: () => void;
  onNew: () => void;
}) {
  const delta = outcome.ratingAfter - outcome.ratingBefore;
  const won = outcome.result === "win";
  const title = outcome.result === "win" ? "You won" : outcome.result === "loss" ? `${bot.name} won` : "Draw";
  return (
    <motion.div
      className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4"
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
        className="card w-full max-w-sm overflow-hidden"
      >
        <div className={`px-6 pb-6 pt-7 ${won ? "slab bg-accent text-accent-ink" : ""}`}>
          <p className="display text-6xl">{title}</p>
          <p className={`mt-2 text-sm first-letter:uppercase ${won ? "" : "text-muted"}`}>by {outcome.reason}</p>
          {rated && (
            <div className="mt-5 flex items-baseline gap-2">
              <CountUp from={outcome.ratingBefore} to={outcome.ratingAfter} />
              <span className={`text-sm font-semibold tabular ${won ? "" : delta > 0 ? "text-success" : delta < 0 ? "text-danger" : "text-muted"}`}>
                {delta > 0 ? `+${delta}` : delta}
              </span>
            </div>
          )}
        </div>
        {outcome.leaguePoints !== undefined && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="mx-4 mt-4 flex items-center justify-between border border-line px-4 py-3"
          >
            <span className="flex items-center gap-2 text-sm">
              <Trophy size={15} className="text-accent" /> League
            </span>
            <span className="text-lg font-semibold tabular text-accent">+{outcome.leaguePoints} pts</span>
          </motion.div>
        )}
        <div className="grid gap-2 p-4">
          {outcome.leaguePoints !== undefined && (
            <Link href="/leagues" className={buttonClass("primary", "lg")}>
              Back to the league <ArrowRight size={16} />
            </Link>
          )}
          {placement && (
            <Link href="/welcome?step=reveal" className={buttonClass("primary", "lg")}>
              See your rating <ArrowRight size={16} />
            </Link>
          )}
          {lesson ? (
            <>
              <a href={`/review?game=${outcome.gameId}`} target="_blank" rel="noreferrer" className={buttonClass("primary", "lg")}>
                Review game in a new tab
              </a>
              <Button size="lg" onClick={onClose}>
                Close
              </Button>
              <p className="text-center text-xs text-muted">It&apos;s saved to your games. Your coach takes you back to the lesson board.</p>
            </>
          ) : (
            <Link href={`/review?game=${outcome.gameId}`} className={buttonClass(placement || outcome.leaguePoints !== undefined ? "secondary" : "primary", "lg")}>
              {guest && <Lock size={15} />} Review game
            </Link>
          )}
          {guest && <p className="-mt-0.5 text-center text-xs text-muted">Reviewing it needs a free account. This game is kept and comes with you.</p>}
          <div className={`grid grid-cols-2 gap-2 ${lesson ? "hidden" : ""}`}>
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
  return <span className="display text-5xl tabular">{value}</span>;
}

