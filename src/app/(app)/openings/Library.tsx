"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import { Input } from "@/components/ui";
import { GUIDES, lineText, type GuideCard } from "@/lib/guides";
import { PinButton } from "@/components/profile/PinButton";
import { MAX_PINS, useShowcase } from "@/lib/data/showcase";
import type { LessonLog } from "@/lib/data/repertoire";

const GROUPS: { id: string; title: string; has: (g: GuideCard) => boolean }[] = [
  { id: "white", title: "With White", has: (g) => g.side === "w" },
  { id: "e4", title: "Against 1.e4", has: (g) => g.side === "b" && g.moves.startsWith("e4") },
  { id: "d4", title: "Against 1.d4", has: (g) => g.side === "b" && !g.moves.startsWith("e4") },
];
type Style = "all" | GuideCard["style"];
type Level = "all" | "new" | "club" | "strong";
const inLevel = (g: GuideCard, l: Level) => l === "all" || (l === "new" ? g.from < 1000 : l === "club" ? g.from >= 1000 && g.from < 1400 : g.from >= 1400);
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Every opening with a guide, grouped by when you get to play it. */
export function Library({ log }: { log: LessonLog }) {
  const { showcase, toggle: togglePin } = useShowcase();
  const [query, setQuery] = useState("");
  const [style, setStyle] = useState<Style>("all");
  const [level, setLevel] = useState<Level>("all");

  const shown = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    return GUIDES.filter((g) => (style === "all" || g.style === style) && inLevel(g, level) && words.every((w) => plain(`${g.name} ${g.eco} ${lineText(g.moves.split(" "))}`).includes(w)));
  }, [query, style, level]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or moves" aria-label="Search openings" className="pl-10" />
        </div>
        <Pick label="Style" value={style} onChange={setStyle} options={[["all", "Any style"], ["sharp", "Sharp"], ["solid", "Solid"]]} />
        <Pick label="Level" value={level} onChange={setLevel} options={[["all", "Any level"], ["new", "New players"], ["club", "1000 and up"], ["strong", "1400 and up"]]} />
      </div>

      {!shown.length && <p className="mt-10 text-muted">Nothing matches. Try another name, or look for it in Explore, which knows over 3,000 named lines.</p>}

      {[{ id: "pinned", title: "Pinned", has: (g: GuideCard) => showcase.openings.includes(g.slug) }, ...GROUPS].map((group) => {
        const list = shown.filter(group.has);
        if (!list.length) return null;
        return (
          <section key={group.id} className="mt-10">
            <h2 className="flex items-baseline gap-3 text-2xl font-bold">
              {group.title} <span className="text-sm font-medium text-faint tabular">{list.length}</span>
            </h2>
            <div className="mt-3 grid border-t border-line-strong md:grid-cols-2 md:gap-x-10 xl:grid-cols-3">
              {list.map((g) => {
                const done = log[g.slug]?.length ?? 0;
                const total = g.lessons + g.traps;
                return (
                  <div key={g.slug} className="flex items-start border-b border-line transition-colors hover:border-accent">
                  <Link href={`/openings?open=${g.slug}`} className="block min-w-0 flex-1 py-3.5">
                    <span className="stretch-hover display block text-[26px]">{g.name}</span>
                    <span className="mt-1.5 block truncate text-sm text-muted">{lineText(g.moves.split(" "))}</span>
                    <span className="mt-1 flex items-center gap-1.5 text-xs text-faint">
                      {done >= total && <Check size={13} className="text-success" />}
                      {done ? `${done} of ${total} learned` : `${g.style === "sharp" ? "Sharp" : "Solid"}, ${g.from ? `from ${g.from}` : "any level"}`}
                    </span>
                  </Link>
                  <PinButton className="mt-3" pinned={showcase.openings.includes(g.slug)} full={showcase.openings.length >= MAX_PINS} what={g.name} onToggle={() => togglePin("openings", g.slug)} />
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Pick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className="h-11 border border-line-strong bg-surface px-3 text-sm">
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  );
}
