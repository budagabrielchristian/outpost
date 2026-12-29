"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, ExternalLink, GraduationCap, Loader2, PlayCircle, RefreshCcw, Sparkles, TriangleAlert } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { useIsGuest } from "@/lib/data/session";
import { soundLines } from "@/lib/guides";
import { lichessStudies, resourceLink, type OpeningGuide } from "@/lib/opening-guide";

const key = (eco: string, name: string, side: string) => `outpost.openingGuide2.${eco}|${name}|${side}`;

/** "Study this opening": an AI guide with plans, traps and key lines, plus searches for videos, studies and books. */
export function OpeningGuidePanel({
  eco,
  name,
  moves,
  side,
  onShow,
}: {
  eco: string;
  name: string;
  moves: string[];
  side: "w" | "b";
  onShow: (moves: string[]) => void;
}) {
  const guest = useIsGuest();
  const [guide, setGuide] = useState<OpeningGuide | null>(null);
  const [state, setState] = useState<{ loading?: boolean; error?: string }>({});
  const k = key(eco, name, side);

  // A guide made earlier in this browser comes back without asking the AI again.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(k);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring a saved guide for this opening
      setGuide(saved ? (JSON.parse(saved) as OpeningGuide) : null);
    } catch {
      setGuide(null);
    }
    setState({});
  }, [k]);

  async function ask() {
    setState({ loading: true });
    try {
      const res = await fetch("/api/openings/guide", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ eco, name, moves, side }),
      });
      const data = await res.json();
      if (!res.ok) return setState({ error: data.error ?? "Something went wrong." });
      // The AI slips on moves, so Stockfish goes over every line and the ones that don't hold up are dropped.
      const raw = data.guide as OpeningGuide;
      const checked: OpeningGuide = { ...raw, keyLines: await soundLines(moves, raw.keyLines, false), traps: await soundLines(moves, raw.traps, true) };
      setGuide(checked);
      localStorage.setItem(k, JSON.stringify(checked));
      setState({});
    } catch {
      setState({ error: "Couldn't reach the server." });
    }
  }

  const base = guide ? moves : [];

  return (
    <Card className="mt-4 overflow-hidden">
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
          <GraduationCap size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">Study the {name}</p>
          <p className="text-xs text-muted">Plans, traps and key lines for {side === "w" ? "White" : "Black"}, and where to learn more.</p>
        </div>
        {guide && !state.loading && (
          <button onClick={ask} className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-surface-2 hover:text-text" title="Make a new guide" aria-label="Make a new guide">
            <RefreshCcw size={15} />
          </button>
        )}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {state.loading ? (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2.5 px-5 py-6 text-sm text-muted">
            <Loader2 size={16} className="animate-spin text-accent" /> Writing the guide and checking its lines with Stockfish…
          </motion.div>
        ) : guide ? (
          <motion.div key="guide" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-5 px-5 py-5 text-sm">
            <p className="leading-relaxed text-muted">{guide.overview}</p>

            <div className="grid gap-4 sm:grid-cols-2">
              {(["white", "black"] as const).map((c) => (
                <div key={c}>
                  <p className="mb-1.5 text-xs font-medium text-faint">Plans for {c === "white" ? "White" : "Black"}</p>
                  <ul className="space-y-1.5">
                    {guide.plans[c].map((p) => (
                      <li key={p} className="flex gap-2 leading-relaxed">
                        <span className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-accent" />
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {guide.pawnStructure && (
              <p className="rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 leading-relaxed text-muted">
                <span className="font-medium text-text">Pawn structure. </span>
                {guide.pawnStructure}
              </p>
            )}

            <Lines title="Key lines" lines={guide.keyLines} base={base} onShow={onShow} />
            <Lines title="Traps to know" lines={guide.traps} base={base} onShow={onShow} trap />

            {guide.mistakes.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-faint">Common mistakes</p>
                <ul className="space-y-1.5">
                  {guide.mistakes.map((m) => (
                    <li key={m} className="flex gap-2 leading-relaxed">
                      <TriangleAlert size={13} className="mt-[3px] shrink-0 text-danger" />
                      {m}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {guide.resources.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-faint">Learn more</p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {guide.resources.map((r) => {
                    const link = resourceLink(r);
                    return (
                      <a
                        key={r.title + r.query}
                        href={link.href}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="group flex items-center gap-2.5 rounded-xl border border-line bg-surface-2/40 px-3 py-2 transition-colors hover:border-accent/40"
                      >
                        {r.kind === "video" ? <PlayCircle size={15} className="shrink-0 text-accent" /> : <BookOpen size={15} className="shrink-0 text-accent" />}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{r.title}</span>
                          <span className="block text-[11px] text-faint">
                            {r.kind[0].toUpperCase() + r.kind.slice(1)} · search on {link.site}
                          </span>
                        </span>
                        <ExternalLink size={13} className="shrink-0 text-faint group-hover:text-accent" />
                      </a>
                    );
                  })}
                  <a
                    href={lichessStudies(guide.name)}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="group flex items-center gap-2.5 rounded-xl border border-line bg-surface-2/40 px-3 py-2 transition-colors hover:border-accent/40"
                  >
                    <BookOpen size={15} className="shrink-0 text-accent" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">Free studies of the {guide.name.split(":")[0]}</span>
                      <span className="block text-[11px] text-faint">Interactive · Lichess studies</span>
                    </span>
                    <ExternalLink size={13} className="shrink-0 text-faint group-hover:text-accent" />
                  </a>
                </div>
                <p className="mt-2 text-[11px] text-faint">Written by AI. Stockfish checked the lines, but not the text. Links open a search on that site.</p>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div key="ask" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="px-5 py-5">
            {state.error && <p className="mb-3 text-sm text-danger">{state.error}</p>}
            {guest ? (
              <p className="text-sm text-muted">The AI study guide needs a free account.</p>
            ) : (
              <Button variant="primary" onClick={ask}>
                <Sparkles size={15} /> Make a study guide
              </Button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}

function Lines({
  title,
  lines,
  base,
  onShow,
  trap,
}: {
  title: string;
  lines: OpeningGuide["keyLines"];
  base: string[];
  onShow: (moves: string[]) => void;
  trap?: boolean;
}) {
  if (!lines.length) return null;
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-faint">{title}</p>
      <div className="space-y-1.5">
        {lines.map((l) => (
          <div key={l.name} className="rounded-xl border border-line px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <p className={`min-w-0 flex-1 font-medium ${trap ? "text-danger" : ""}`}>{l.name}</p>
              {l.moves.length > 0 && (
                <button onClick={() => onShow([...base, ...l.moves])} className="shrink-0 rounded-md px-2 py-0.5 text-xs text-accent hover:bg-accent/10">
                  Show on board
                </button>
              )}
            </div>
            {l.moves.length > 0 && <p className="mt-0.5 font-mono text-xs text-muted">{l.moves.join(" ")}</p>}
            {l.idea && <p className="mt-1 text-xs leading-relaxed text-muted">{l.idea}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
