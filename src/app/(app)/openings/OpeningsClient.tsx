"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Chess, type Square } from "chess.js";
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCcw,
  RotateCcw,
  Search,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { Board, type Arrow, type BoardMove } from "@/components/board/Board";
import { MoveList } from "@/components/board/MoveList";
import { Button, Card, Input, PageHeader } from "@/components/ui";
import { useGame } from "@/lib/chess/useGame";
import {
  loadBook,
  openingFor,
  searchOpenings,
  type OpeningLine,
} from "@/lib/openings";
import { addLine, isDue, newId, schedule, useLessonLog, useRepertoires, useSrs, type RepLine, type Repertoire } from "@/lib/data/repertoire";
import { useAddXp, XP } from "@/lib/data/progress";
import { useSettings } from "@/lib/settings";
import { playSound } from "@/lib/sounds";
import { GUIDES, guideAt, movesPlayed, squaresOf, type Source, type Stats } from "@/lib/guides";
import { Library } from "./Library";
import { MoveStats, StatsCredit, useStats } from "./MoveStats";
import { OpeningGuidePanel } from "./OpeningGuide";
import { GuideLink, Study } from "./Study";
import { Tabs } from "./Tabs";
import { AccountOnly } from "@/components/guest/AccountGate";
import { YourGames } from "./YourGames";

type Book = Awaited<ReturnType<typeof loadBook>>;
type Tab = "library" | "explore" | "mine" | "repertoire" | "drill";
const TABS: [Tab, string][] = [
  ["library", "Openings"],
  ["explore", "Explore"],
  ["mine", "Your games"],
  ["repertoire", "Repertoire"],
  ["drill", "Drill"],
];

/** The address says what's open, so Back works and any view can be linked: ?open=caro-kann, ?tab=drill, ?line=e4,c6&side=b */
export function OpeningsClient() {
  const params = useSearchParams();
  const line = params.get("line") ?? undefined;
  const slug = GUIDES.find((g) => g.slug === params.get("open"))?.slug;
  const tab = TABS.find(([t]) => t === params.get("tab"))?.[0] ?? (line ? "explore" : "library");
  const setTab = (t: Tab) => window.history.pushState(null, "", t === "library" ? "/openings" : `/openings?tab=${t}`);
  const [book, setBook] = useState<Book | null>(null);
  const [failed, setFailed] = useState(false);
  const stats = useStats();
  const [reps, setReps, repsLoaded] = useRepertoires();
  const [log, setLog] = useLessonLog();
  const [drillRep, setDrillRep] = useState<string | "all">("all");

  useEffect(() => {
    void loadBook().then(setBook, () => setFailed(true));
  }, []);

  const waiting = failed ? <p className="text-muted">The opening book didn&apos;t load. Check your connection and reload the page.</p> : <div className="skeleton h-96" />;

  if (slug)
    return (
      <div className="mx-auto max-w-[1400px] p-4 md:p-8">
        {book ? <Study key={slug} slug={slug} book={book} stats={stats} log={log} setLog={setLog} reps={reps} setReps={setReps} /> : waiting}
      </div>
    );

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-8">
      <PageHeader title="Openings" subtitle="Learn an opening step by step, see what people really play, and drill it until it sticks." />
      <Tabs id="openings" value={tab} options={TABS} onChange={setTab} className="mb-7" />

      {tab === "library" ? (
        <Library log={log} />
      ) : tab === "mine" ? (
        <AccountOnly
          inline
          title="Compare your games with a free account"
          text="See where you leave what masters play, and whether it cost you anything. Games you already played in this browser move to your account when you sign up."
        >
          <YourGames stats={stats} />
        </AccountOnly>
      ) : !book ? (
        waiting
      ) : tab === "explore" ? (
        <Explorer key={line ?? ""} book={book} stats={stats} reps={reps} setReps={setReps} line={line} side={params.get("side") ?? undefined} />
      ) : tab === "repertoire" ? (
        <RepertoireView
          book={book}
          reps={reps}
          setReps={setReps}
          loaded={repsLoaded}
          onDrill={(id) => {
            setDrillRep(id);
            setTab("drill");
          }}
          onExplore={() => setTab("library")}
        />
      ) : (
        <Drill book={book} reps={reps} repId={drillRep} setRepId={setDrillRep} onEmpty={() => setTab("repertoire")} />
      )}
    </div>
  );
}

/* ───────────────────────── explorer ───────────────────────── */

function Explorer({ book, stats, reps, setReps, line: asked, side }: { book: Book; stats: Stats | null; reps: Repertoire[]; setReps: (r: Repertoire[]) => void; line?: string; side?: string }) {
  const game = useGame();
  const [orientation, setOrientation] = useState<"white" | "black">(side === "b" ? "black" : "white");
  const [query, setQuery] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const results = useMemo(() => searchOpenings(book, query), [book, query]);
  const [source, setSource] = useState<Source>("masters");
  const line = game.moves.slice(0, game.ply);
  const name = openingFor(book, line.map((m) => m.fen));
  const guide = guideAt(line.map((m) => m.fen));

  const loadLine = (l: OpeningLine) => {
    const c = new Chess();
    for (const m of l.moves) c.move(m);
    game.loadPgn(c.pgn());
    setQuery("");
  };

  const playSan = (san: string) => {
    const c = new Chess(game.fen);
    const m = c.move(san);
    game.move({ from: m.from, to: m.to, promotion: m.promotion as BoardMove["promotion"] });
  };

  function addToRep(repId: string | "new") {
    const moves = line.map((m) => m.san);
    if (!moves.length) return;
    const lineName = name?.name;
    if (repId === "new") {
      const color = orientation === "white" ? "w" : "b";
      const rep: Repertoire = { id: newId(), name: color === "w" ? "My White repertoire" : "My Black repertoire", color, lines: [] };
      setReps([...reps, addLine(rep, moves, lineName)]);
      setSaved(rep.name);
    } else {
      setReps(reps.map((r) => (r.id === repId ? addLine(r, moves, lineName) : r)));
      setSaved(reps.find((r) => r.id === repId)?.name ?? "repertoire");
    }
    setTimeout(() => setSaved(null), 2000);
  }

  // A link can open the explorer on a line: /openings?line=e4,c6&side=b
  const opened = useRef(false);
  const { loadPgn } = game;
  useEffect(() => {
    if (!asked || opened.current) return;
    opened.current = true;
    const c = new Chess();
    try {
      for (const m of asked.split(",").slice(0, 30)) c.move(m);
    } catch {
      // Keep the moves that were legal.
    }
    if (c.history().length) loadPgn(c.pgn());
  }, [asked, loadPgn]);

  const { goTo, ply } = game;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowLeft") goTo(ply - 1);
      else if (e.key === "ArrowRight") goTo(ply + 1);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, ply]);

  const shapes: Arrow[] = stats
    ? movesPlayed(stats, source, game.fen)
        .slice(0, 3)
        .flatMap((m) => {
          const sq = squaresOf(game.fen, m.san);
          return sq ? [{ ...sq, color: "blue" as const }] : [];
        })
    : [];

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-19rem))] flex-1 lg:mx-0">
        <div className="mb-2 flex h-6 items-center gap-2 text-sm">
          {name ? (
            <>
              <span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-xs font-semibold text-accent">{name.eco}</span>
              <span className="truncate font-medium">{name.name}</span>
            </>
          ) : (
            <span className="text-muted">{game.ply ? "Out of book" : "Starting position"}</span>
          )}
        </div>
        <Board fen={game.fen} orientation={orientation} lastMove={game.lastMove} onMove={game.move} shapes={shapes} />
        {guide ? (
          <GuideLink {...guide} />
        ) : name && (
          <OpeningGuidePanel
            eco={name.eco}
            name={name.name}
            moves={line.map((m) => m.san)}
            side={orientation === "white" ? "w" : "b"}
            onShow={(moves) => {
              const c = new Chess();
              for (const m of moves) c.move(m);
              game.loadPgn(c.pgn());
            }}
          />
        )}
        <div className="mt-4">
          <StatsCredit />
        </div>
      </div>

      <Card className="flex w-full flex-col overflow-hidden lg:sticky lg:top-8 lg:h-[min(calc(100dvh-4rem),780px)] lg:w-[360px] lg:shrink-0 xl:w-[400px]">
        <div className="relative border-b border-line p-3">
          <Search size={15} className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 text-faint" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search openings, e.g. Sicilian Najdorf" className="pl-9" />
          <AnimatePresence>
            {results.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="absolute inset-x-3 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-lg border border-line bg-surface shadow-2xl"
              >
                {results.map((r) => (
                  <button key={r.eco + r.name + r.moves.join()} onClick={() => loadLine(r)} className="block w-full px-3 py-2 text-left hover:bg-surface-2">
                    <span className="mr-2 font-mono text-xs text-accent">{r.eco}</span>
                    <span className="text-sm">{r.name}</span>
                    <span className="block truncate text-xs text-faint">{r.moves.join(" ")}</span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="border-b border-line p-3">
          <MoveStats stats={stats} book={book} fen={game.fen} source={source} onSource={setSource} onPlay={playSan} />
        </div>

        <div className="flex min-h-[120px] flex-1 flex-col lg:min-h-0">
          <MoveList
            moves={game.moves}
            ply={game.ply}
            startMoveNumber={game.startMoveNumber}
            startsWithBlack={game.startsWithBlack}
            onSelect={game.goTo}
            emptyText="Play a move on the board or pick one above."
          />
        </div>

        <div className="flex items-center gap-1 border-t border-line p-2">
          <IconBtn label="Back" onClick={() => game.goTo(game.ply - 1)} disabled={game.ply === 0}>
            <ChevronLeft size={18} />
          </IconBtn>
          <IconBtn label="Forward" onClick={() => game.goTo(game.ply + 1)} disabled={game.atEnd}>
            <ChevronRight size={18} />
          </IconBtn>
          <IconBtn label="Flip" onClick={() => setOrientation((o) => (o === "white" ? "black" : "white"))}>
            <RefreshCcw size={16} />
          </IconBtn>
          <IconBtn label="Start position" onClick={game.reset}>
            <RotateCcw size={16} />
          </IconBtn>
          <AddToRep reps={reps} disabled={!game.ply} onAdd={addToRep} saved={saved} color={orientation === "white" ? "w" : "b"} />
        </div>
      </Card>
    </div>
  );
}

function AddToRep({
  reps,
  disabled,
  onAdd,
  saved,
  color,
}: {
  reps: Repertoire[];
  disabled: boolean;
  onAdd: (id: string | "new") => void;
  saved: string | null;
  color: "w" | "b";
}) {
  const [open, setOpen] = useState(false);
  const matching = reps.filter((r) => r.color === color);
  return (
    <div className="relative ml-auto">
      <Button size="sm" variant="primary" disabled={disabled} onClick={() => (matching.length ? setOpen((o) => !o) : onAdd("new"))}>
        {saved ? <Check size={14} /> : <Plus size={14} />} {saved ? "Added" : "Add line"}
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute bottom-full right-0 z-20 mb-2 w-60 overflow-hidden rounded-lg border border-line bg-surface shadow-2xl"
          >
            <p className="px-3 pt-2.5 text-xs text-faint">Add this line ({color === "w" ? "White" : "Black"}) to…</p>
            {matching.map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  onAdd(r.id);
                  setOpen(false);
                }}
                className="block w-full px-3 py-2 text-left text-sm hover:bg-surface-2"
              >
                {r.name} <span className="text-xs text-faint">· {r.lines.length} lines</span>
              </button>
            ))}
            <button
              onClick={() => {
                onAdd("new");
                setOpen(false);
              }}
              className="block w-full border-t border-line px-3 py-2 text-left text-sm text-accent hover:bg-surface-2"
            >
              + New repertoire
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <p className="sr-only">Tip: flip the board to build a Black repertoire.</p>
    </div>
  );
}

function IconBtn({ children, label, onClick, disabled }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="grid h-9 w-9 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-30"
    >
      {children}
    </button>
  );
}

/* ───────────────────────── repertoire list ───────────────────────── */

function RepertoireView({
  book,
  reps,
  setReps,
  loaded,
  onDrill,
  onExplore,
}: {
  book: Book;
  reps: Repertoire[];
  setReps: (r: Repertoire[]) => void;
  loaded: boolean;
  onDrill: (id: string) => void;
  onExplore: () => void;
}) {
  const [srs] = useSrs();
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<"w" | "b">("w");

  if (!loaded) return null;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px] lg:items-start">
      <div className="space-y-4">
        {reps.length === 0 && (
          <Card className="grid place-items-center px-6 py-14 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-accent-soft text-accent">
              <BookOpen size={22} />
            </span>
            <h2 className="mt-4 font-semibold">No repertoire yet</h2>
            <p className="mt-1 max-w-sm text-sm text-muted">
              Finish a lesson and press <b>Add to repertoire</b>, or add any line you find in Explore.
            </p>
            <Button variant="primary" className="mt-5" onClick={onExplore}>
              Pick an opening
            </Button>
          </Card>
        )}
        {reps.map((rep) => {
          const due = rep.lines.filter((l) => isDue(srs[l.id])).length;
          return (
            <Card key={rep.id} className="overflow-hidden">
              <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
                <span className={`h-4 w-4 rounded-full ring-1 ring-line-strong ${rep.color === "w" ? "bg-[#efefef]" : "bg-[#222]"}`} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{rep.name}</p>
                  <p className="text-xs text-muted">
                    {rep.lines.length} lines · {due} due
                  </p>
                </div>
                <Button size="sm" variant="primary" disabled={!rep.lines.length} onClick={() => onDrill(rep.id)}>
                  <Target size={14} /> Drill
                </Button>
                <button
                  onClick={() => confirm(`Delete "${rep.name}"?`) && setReps(reps.filter((r) => r.id !== rep.id))}
                  className="grid h-8 w-8 place-items-center rounded-md text-faint hover:bg-danger/10 hover:text-danger"
                  aria-label="Delete repertoire"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <div className="divide-y divide-line">
                {rep.lines.map((l) => (
                  <LineRow
                    key={l.id}
                    line={l}
                    book={book}
                    srsDue={isDue(srs[l.id])}
                    reps={srs[l.id]?.reps ?? 0}
                    onDelete={() => setReps(reps.map((r) => (r.id === rep.id ? { ...r, lines: r.lines.filter((x) => x.id !== l.id) } : r)))}
                  />
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="p-5">
        <h2 className="font-semibold">New repertoire</h2>
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            setReps([...reps, { id: newId(), name: newName.trim().slice(0, 60), color: newColor, lines: [] }]);
            setNewName("");
          }}
        >
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Sicilian for Black" />
          <div className="grid grid-cols-2 gap-2">
            {(["w", "b"] as const).map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setNewColor(c)}
                className={`rounded-lg border py-2 text-sm ${newColor === c ? "border-accent bg-accent-soft text-accent" : "border-line text-muted"}`}
              >
                {c === "w" ? "White" : "Black"}
              </button>
            ))}
          </div>
          <Button type="submit" className="w-full" disabled={!newName.trim()}>
            <Plus size={15} /> Create
          </Button>
        </form>
      </Card>
    </div>
  );
}

function LineRow({ line, book, srsDue, reps, onDelete }: { line: RepLine; book: Book; srsDue: boolean; reps: number; onDelete: () => void }) {
  const name = useMemo(() => {
    if (line.name) return line.name;
    const c = new Chess();
    const fens = line.moves.map((m) => (c.move(m), c.fen()));
    return openingFor(book, fens)?.name ?? "Custom line";
  }, [line, book]);
  const text = line.moves.map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${m}` : m)).join(" ");
  return (
    <div className="group flex items-center gap-3 px-5 py-3">
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-sm font-medium">
          {name}
          {line.fromCoach && <span className="rounded-md bg-accent-soft px-1.5 py-px text-[10px] text-accent">from coach</span>}
        </span>
        <span className="block truncate text-xs text-muted">{text}</span>
      </span>
      <span className={`text-xs ${srsDue ? "text-accent" : "text-faint"}`}>{srsDue ? "Due" : `Learned ×${reps}`}</span>
      <button onClick={onDelete} className="grid h-7 w-7 place-items-center rounded-md text-faint opacity-0 transition-opacity hover:text-danger group-hover:opacity-100" aria-label="Remove line">
        <X size={14} />
      </button>
    </div>
  );
}

/* ───────────────────────── drill ───────────────────────── */

type Card_ = { rep: Repertoire; line: RepLine };

function Drill({
  book,
  reps,
  repId,
  setRepId,
  onEmpty,
}: {
  book: Book;
  reps: Repertoire[];
  repId: string | "all";
  setRepId: (id: string | "all") => void;
  onEmpty: () => void;
}) {
  const { settings } = useSettings();
  const [srs, setSrs] = useSrs();
  const addXp = useAddXp();
  const [anyway, setAnyway] = useState(false);
  const [queue, setQueue] = useState<Card_[] | null>(null);
  const [index, setIndex] = useState(0);
  const [ply, setPly] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [hint, setHint] = useState<Arrow[]>([]);
  const [feedback, setFeedback] = useState<"right" | "wrong" | null>(null);
  const [stats, setStats] = useState({ clean: 0, total: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sound = useCallback((n: Parameters<typeof playSound>[0]) => settings.sound && playSound(n, settings.volume), [settings.sound, settings.volume]);

  const pool = useMemo(() => {
    const chosen = repId === "all" ? reps : reps.filter((r) => r.id === repId);
    return chosen.flatMap((rep) => rep.lines.map((line) => ({ rep, line })));
  }, [reps, repId]);
  const dueCards = pool.filter((c) => isDue(srs[c.line.id]));

  function startSession(all: boolean) {
    const cards = (all ? pool : dueCards).slice().sort(() => Math.random() - 0.5);
    setAnyway(all);
    setQueue(cards);
    setIndex(0);
    setPly(0);
    setMistakes(0);
    setHint([]);
    setStats({ clean: 0, total: 0 });
  }

  const card = queue?.[index];
  const userColor = card?.rep.color;

  // Position after `ply` moves of the current line.
  const fen = useMemo(() => {
    const c = new Chess();
    if (card) for (const m of card.line.moves.slice(0, ply)) c.move(m);
    return c.fen();
  }, [card, ply]);
  const lastMove = useMemo((): [Square, Square] | null => {
    if (!card || ply === 0) return null;
    const c = new Chess();
    for (const m of card.line.moves.slice(0, ply - 1)) c.move(m);
    const m = c.move(card.line.moves[ply - 1]);
    return [m.from, m.to];
  }, [card, ply]);

  const turn = fen.split(" ")[1] as "w" | "b";
  const done = card ? ply >= card.line.moves.length : false;

  // Opponent's moves play automatically.
  useEffect(() => {
    if (!card || done || turn === userColor) return;
    const t = setTimeout(() => {
      const c = new Chess(fen);
      const m = c.move(card.line.moves[ply]);
      sound(m.captured ? "capture" : m.san.includes("+") ? "check" : "move");
      setPly((p) => p + 1);
    }, ply === 0 ? 600 : 450);
    return () => clearTimeout(t);
  }, [card, done, turn, userColor, fen, ply, sound]);

  // Line finished: grade it and move on.
  useEffect(() => {
    if (!card || !done) return;
    const t = setTimeout(() => {
      setSrs((prev) => ({ ...prev, [card.line.id]: schedule(prev[card.line.id], mistakes) }));
      setStats((s) => ({ clean: s.clean + (mistakes === 0 ? 1 : 0), total: s.total + 1 }));
      addXp(XP.drillLine);
      setIndex((i) => i + 1);
      setPly(0);
      setMistakes(0);
      setHint([]);
      setFeedback(null);
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, card]);

  function onMove(m: BoardMove) {
    if (!card || done) return;
    const expected = new Chess(fen).move(card.line.moves[ply]);
    const c = new Chess(fen);
    let played;
    try {
      played = c.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" });
    } catch {
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    if (played.san === expected.san) {
      sound(played.captured ? "capture" : played.san.includes("+") ? "check" : "move");
      setFeedback("right");
      setHint([]);
      setPly((p) => p + 1);
    } else {
      sound("illegal");
      setFeedback("wrong");
      setMistakes((x) => x + 1);
      setHint([{ from: expected.from as Square, to: expected.to as Square, color: "green" }]);
    }
    timer.current = setTimeout(() => setFeedback(null), 900);
  }

  if (!pool.length) {
    return (
      <Card className="grid place-items-center px-6 py-14 text-center">
        <h2 className="font-semibold">Nothing to drill yet</h2>
        <p className="mt-1 text-sm text-muted">Add some lines to a repertoire first.</p>
        <Button className="mt-5" variant="primary" onClick={onEmpty}>
          Go to repertoire
        </Button>
      </Card>
    );
  }

  if (!queue || index >= queue.length) {
    const finished = queue && queue.length > 0;
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-accent-soft text-accent">
          <Target size={22} />
        </span>
        {finished ? (
          <>
            <h2 className="mt-4 text-xl font-semibold">Session complete</h2>
            <p className="mt-1 text-sm text-muted">
              {stats.clean} of {stats.total} lines played without a mistake.
            </p>
          </>
        ) : (
          <>
            <h2 className="mt-4 text-xl font-semibold">Drill your repertoire</h2>
            <p className="mt-1 text-sm text-muted">
              {dueCards.length ? `${dueCards.length} lines are due for review.` : "All caught up! Nothing is due right now."}
            </p>
          </>
        )}
        <div className="mt-5 flex justify-center">
          <select
            value={repId}
            onChange={(e) => setRepId(e.target.value)}
            className="h-9 rounded-lg border border-line bg-surface-2 px-3 text-sm"
            aria-label="Repertoire"
          >
            <option value="all">All repertoires</option>
            {reps.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-5 flex justify-center gap-2">
          {dueCards.length > 0 && (
            <Button variant="primary" onClick={() => startSession(false)}>
              Review {dueCards.length} due
            </Button>
          )}
          <Button variant={dueCards.length ? "secondary" : "primary"} onClick={() => startSession(true)}>
            Practice all {pool.length}
          </Button>
        </div>
      </Card>
    );
  }

  const name = card!.line.name ?? openingFor(book, (() => {
    const c = new Chess();
    return card!.line.moves.map((m) => (c.move(m), c.fen()));
  })())?.name;

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-19rem))] flex-1 lg:mx-0">
        <motion.div animate={feedback === "wrong" ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
          <Board
            fen={fen}
            orientation={userColor === "w" ? "white" : "black"}
            movable={turn === userColor && !done ? userColor : "none"}
            lastMove={lastMove}
            onMove={onMove}
            shapes={hint}
          />
        </motion.div>
      </div>
      <Card className="w-full p-5 lg:sticky lg:top-8 lg:w-[360px] lg:shrink-0">
        <div className="flex items-center justify-between text-xs text-muted">
          <span>
            Line {index + 1} of {queue.length} {anyway ? "· practice" : ""}
          </span>
          <span className="tabular">{card!.rep.name}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-md bg-surface-3">
          <motion.div className="h-full bg-accent" animate={{ width: `${(index / queue.length) * 100}%` }} />
        </div>
        <h2 className="mt-5 text-lg font-semibold">{name ?? "Your line"}</h2>
        <p className="mt-1 text-sm text-muted">
          {done ? "Line complete!" : turn === userColor ? `Your move as ${userColor === "w" ? "White" : "Black"}.` : "Opponent is moving…"}
        </p>
        <div className="mt-4 h-10">
          <AnimatePresence mode="wait">
            {feedback && (
              <motion.div
                key={feedback + ply}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                  feedback === "right" ? "bg-success/15 text-success" : "bg-danger/15 text-danger"
                }`}
              >
                {feedback === "right" ? <Check size={15} /> : <X size={15} />}
                {feedback === "right" ? "Correct" : "Not in your repertoire. Follow the arrow."}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <p className="mt-3 text-xs text-faint">Mistakes this line: {mistakes}</p>
        <Button size="sm" variant="ghost" className="mt-4" onClick={() => setQueue(null)}>
          End session
        </Button>
      </Card>
    </div>
  );
}
