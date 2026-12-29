"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, Plus } from "lucide-react";
import { Board } from "@/components/board/Board";
import { Button, Card, buttonClass } from "@/components/ui";
import type { loadBook } from "@/lib/openings";
import { lineText, loadGuide, moveText, replay, type Guide, type Source, type Stats } from "@/lib/guides";
import { addToColor, type LessonLog, type Repertoire } from "@/lib/data/repertoire";
import { useAddXp, XP } from "@/lib/data/progress";
import { LineTrainer } from "./LineTrainer";
import { ModelGameView } from "./ModelGameView";
import { MoveStats, StatsCredit } from "./MoveStats";
import { Tabs } from "./Tabs";

type Book = Awaited<ReturnType<typeof loadBook>>;
type Part = "ideas" | "lessons" | "traps" | "game" | "sources";
const color = (c: "w" | "b") => (c === "w" ? "White" : "Black");

/** One opening: ideas, lessons, traps, a model game and where to read more. */
export function Study({ slug, book, stats, log, setLog, reps, setReps }: { slug: string; book: Book; stats: Stats | null; log: LessonLog; setLog: (f: (l: LessonLog) => LessonLog) => void; reps: Repertoire[]; setReps: (r: Repertoire[]) => void }) {
  const [guide, setGuide] = useState<Guide | null>(null);
  const [failed, setFailed] = useState(false);
  const [part, setPart] = useState<Part>("ideas");
  useEffect(() => {
    let live = true;
    loadGuide(slug).then(
      (g) => live && setGuide(g),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [slug]);

  const back = (
    <Link href="/openings" className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-text">
      <ArrowLeft size={15} /> All openings
    </Link>
  );
  if (failed)
    return (
      <div>
        {back}
        <p className="mt-8 text-muted">This guide didn&apos;t load. Check your connection and open it again.</p>
      </div>
    );
  if (!guide)
    return (
      <div>
        {back}
        <div className="skeleton mt-4 h-14 w-80 max-w-full" />
        <div className="skeleton mt-8 h-96" />
      </div>
    );

  const done = log[slug] ?? [];
  const learned = (name: string) =>
    setLog((l) => (l[slug]?.includes(name) ? l : { ...l, [slug]: [...(l[slug] ?? []), name] }));
  const parts: [Part, string][] = [
    ["ideas", "Ideas"],
    ["lessons", `Lessons ${guide.lessons.length}`],
    ...(guide.traps.length ? ([["traps", `Traps ${guide.traps.length}`]] as [Part, string][]) : []),
    ...(guide.game ? ([["game", "Model game"]] as [Part, string][]) : []),
    ["sources", "Read and watch"],
  ];

  return (
    <div>
      {back}
      <h1 className={`md:mt-3 md:text-[64px] ${part === "ideas" ? "mt-3 text-[44px]" : "mt-2 text-[30px]"}`}>{guide.name}</h1>
      <p className={`mt-2 text-sm text-muted ${part === "ideas" ? "" : "max-md:hidden"}`}>
        For {color(guide.side)}. {lineText(guide.moves)}
      </p>
      <Tabs id="study" value={part} onChange={setPart} options={parts} className={part === "ideas" ? "mb-6 mt-6" : "mb-4 mt-2 md:mb-6 md:mt-6"} />

      {part === "ideas" && <Ideas guide={guide} book={book} stats={stats} onLearn={() => setPart("lessons")} />}
      {part === "lessons" && <Lessons guide={guide} stats={stats} done={done} onLearned={learned} reps={reps} setReps={setReps} />}
      {part === "traps" && <Traps guide={guide} done={done} onLearned={learned} />}
      {part === "game" && guide.game && <ModelGameView game={guide.game} side={guide.side} from={guide.moves.length} />}
      {part === "sources" && <Sources guide={guide} />}
    </div>
  );
}

function Ideas({ guide, book, stats, onLearn }: { guide: Guide; book: Book; stats: Stats | null; onLearn: () => void }) {
  const [source, setSource] = useState<Source>("masters");
  const last = replay(guide.moves).at(-1)!;
  const plans = guide.side === "w" ? [["White", guide.white], ["Black", guide.black]] : [["Black", guide.black], ["White", guide.white]];
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-12">
      <div className="space-y-5">
        <Board fen={last.fen} orientation={guide.side === "w" ? "white" : "black"} movable="none" lastMove={[last.from, last.to]} />
        <MoveStats stats={stats} book={book} fen={last.fen} source={source} onSource={setSource} />
        <Link href={`/openings?line=${encodeURIComponent(guide.moves.join(","))}&side=${guide.side}`} className={buttonClass("secondary", "sm")}>
          Explore from here
        </Link>
        <StatsCredit />
      </div>
      <div className="max-w-[68ch] space-y-8">
        <p className="text-xl leading-relaxed">{guide.overview}</p>
        <Button variant="primary" size="lg" onClick={onLearn}>
          Start the first lesson
        </Button>
        {plans.map(([who, list]) => (
          <section key={who as string}>
            <h2 className="text-xl font-bold">What {who} wants</h2>
            <ul className="mt-3 space-y-2.5">
              {(list as string[]).map((p) => (
                <li key={p} className="border-l-2 border-accent pl-4 leading-relaxed">
                  {p}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {guide.structure && (
          <section>
            <h2 className="text-xl font-bold">The pawns</h2>
            <p className="mt-3 leading-relaxed text-muted">{guide.structure}</p>
          </section>
        )}
        {guide.mistakes.length > 0 && (
          <section>
            <h2 className="text-xl font-bold">Mistakes to avoid</h2>
            <ul className="mt-3 space-y-2.5">
              {guide.mistakes.map((m) => (
                <li key={m} className="border-l-2 border-danger pl-4 leading-relaxed">
                  {m}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function Lines({ names, value, done, onChange }: { names: string[]; value: number; done: string[]; onChange: (i: number) => void }) {
  return (
    <div className="mb-4 flex gap-2 overflow-x-auto [scrollbar-width:none]! md:mb-6 md:flex-wrap">
      {names.map((n, i) => (
        <button key={n} aria-pressed={i === value} onClick={() => onChange(i)} className={`flex min-h-10 shrink-0 items-center gap-2 border px-3.5 py-1.5 text-left text-sm font-medium transition-colors ${i === value ? "border-accent bg-accent-soft" : "border-line text-muted hover:border-line-strong hover:text-text"}`}>
          {done.includes(n) && <Check size={14} className="shrink-0 text-success" aria-label="Learned" />}
          {n}
        </button>
      ))}
    </div>
  );
}

function Lessons({ guide, stats, done, onLearned, reps, setReps }: { guide: Guide; stats: Stats | null; done: string[]; onLearned: (name: string) => void; reps: Repertoire[]; setReps: (r: Repertoire[]) => void }) {
  const [i, setI] = useState(0);
  const addXp = useAddXp();
  const lesson = guide.lessons[i];
  const key = lesson.moves.join(" ");
  const saved = reps.some((r) => r.color === guide.side && r.lines.some((l) => l.moves.join(" ").startsWith(key)));
  return (
    <>
      <Lines names={guide.lessons.map((l) => l.name)} value={i} done={done} onChange={setI} />
      <LineTrainer
        key={i}
        title={lesson.name}
        moves={lesson.moves}
        notes={lesson.notes}
        stats={stats}
        side={guide.side}
        onDone={(mistakes) => {
          addXp(XP.drillLine);
          if (!mistakes) onLearned(lesson.name);
        }}
        outro="Add this line to your repertoire and the drill will bring it back before you forget it."
        finish={(again) => (
          <>
            <Button variant={saved ? "secondary" : "primary"} disabled={saved} onClick={() => setReps(addToColor(reps, guide.side, [{ moves: lesson.moves, name: `${guide.name}: ${lesson.name}` }]))}>
              {saved ? <Check size={15} /> : <Plus size={15} />} {saved ? "In your repertoire" : "Add to repertoire"}
            </Button>
            {i + 1 < guide.lessons.length && <Button onClick={() => setI(i + 1)}>Next lesson</Button>}
            <Button variant="ghost" onClick={again}>
              Play it again
            </Button>
          </>
        )}
      />
    </>
  );
}

function Traps({ guide, done, onLearned }: { guide: Guide; done: string[]; onLearned: (name: string) => void }) {
  const [i, setI] = useState(0);
  const addXp = useAddXp();
  const trap = guide.traps[i];
  const falls = trap.bad % 2 ? "b" : "w";
  const hunter = falls === "w" ? "b" : "w";
  return (
    <>
      <Lines names={guide.traps.map((t) => t.name)} value={i} done={done} onChange={setI} />
      <LineTrainer
        key={i}
        title={hunter === guide.side ? "A trap you can set" : "A trap to stay out of. Play the other side to see how it works."}
        moves={trap.moves}
        side={hunter}
        trapFrom={trap.bad + 1}
        intro={`${color(falls)} just played ${moveText(trap.moves, trap.bad)}, and it is a mistake. Punish it.`}
        outro={trap.idea}
        onDone={(mistakes) => {
          addXp(XP.drillLine);
          if (!mistakes) onLearned(trap.name);
        }}
        finish={(again) => (
          <>
            {i + 1 < guide.traps.length && (
              <Button variant="primary" onClick={() => setI(i + 1)}>
                Next trap
              </Button>
            )}
            <Button onClick={again}>Play it again</Button>
          </>
        )}
      />
    </>
  );
}

function Sources({ guide }: { guide: Guide }) {
  const books = [...guide.books, { title: "Fundamental Chess Openings", author: "Paul van der Sterren" }, { title: "Șahul pentru toți (in Romanian)", author: "Elisabeta Polihroniade" }];
  return (
    <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
      <Group title="Watch">
        {guide.videos.map((v) => (
          <Out key={v.id} href={`https://www.youtube.com/watch?v=${v.id}`} title={v.title} by={`${v.channel} on YouTube`} />
        ))}
      </Group>
      <Group title="Play through">
        {guide.studies.map((s) => (
          <Out key={s.id} href={`https://lichess.org/study/${s.id}`} title={s.title} by="Free study on Lichess, made by its members" />
        ))}
      </Group>
      <Group title="Read for free">
        {guide.reading.map((r) => (
          <Out key={r.url} href={r.url} title={r.title} by={r.site} />
        ))}
      </Group>
      <Group title="Books">
        {books.map((b) => (
          <div key={b.title} className="border-b border-line py-3.5">
            <span className="block font-medium">{b.title}</span>
            <span className="mt-0.5 block text-sm text-muted">{b.author}</span>
          </div>
        ))}
      </Group>
      <p className="max-w-[68ch] text-sm leading-relaxed text-faint lg:col-span-2">
        The lines in our guide are checked with Stockfish. Videos and studies are other people&apos;s work, so a line there can differ from ours.
      </p>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="mt-3 border-t border-line-strong">{children}</div>
    </section>
  );
}

function Out({ href, title, by }: { href: string; title: string; by: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className="flex items-start gap-3 border-b border-line py-3.5 transition-colors hover:border-accent">
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="mt-0.5 block text-sm text-muted">{by}</span>
      </span>
      <ArrowUpRight size={17} className="mt-1 shrink-0 text-faint" />
    </a>
  );
}

/** Shown in the explorer when the position belongs to an opening we have a guide for. */
export function GuideLink({ slug, name, overview, lessons, traps }: { slug: string; name: string; overview: string; lessons: number; traps: number }) {
  return (
    <Card className="mt-4 flex flex-wrap items-center gap-4 p-5">
      <div className="min-w-0 flex-1 basis-64">
        <p className="display text-[28px]">{name}</p>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">{overview}</p>
      </div>
      <Link href={`/openings?open=${slug}`} className={buttonClass("primary")}>
        {lessons} {lessons === 1 ? "lesson" : "lessons"}
        {traps ? `, ${traps} ${traps === 1 ? "trap" : "traps"}` : ""}
      </Link>
    </Card>
  );
}
