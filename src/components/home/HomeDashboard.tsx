"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { ArrowRight, BookOpen, Bot, Check, ClipboardList, NotebookPen, Puzzle, Trophy } from "lucide-react";
import { Card } from "@/components/ui";
import { useSession } from "@/lib/data/session";
import { useRatings, weeklyXpLocal } from "@/lib/data/progress";
import { formatRating } from "@/lib/rating";
import { addLine, isDue, newId, useRepertoires, useSrs } from "@/lib/data/repertoire";

type Assignment = {
  id: string;
  kind: "puzzles" | "opening" | "bot" | "note";
  title: string;
  payload: { ids?: string[]; moves?: string[]; color?: "w" | "b"; bot?: string; text?: string };
  due_date: string | null;
};

const ICON = { puzzles: Puzzle, opening: BookOpen, bot: Bot, note: NotebookPen };

function subscribeXp(cb: () => void) {
  window.addEventListener("outpost:xp", cb);
  return () => window.removeEventListener("outpost:xp", cb);
}

/** Progress strip and coach assignments for the signed-in student (or guest). */
export function HomeDashboard() {
  const { supabase, userId } = useSession();
  const [ratings, , loaded] = useRatings();
  const [reps, setReps] = useRepertoires();
  const [srs] = useSrs();
  const xp = useSyncExternalStore(
    subscribeXp,
    () => (userId === undefined ? 0 : weeklyXpLocal(userId ?? "guest")),
    () => 0,
  );
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const router = useRouter();

  useEffect(() => {
    if (!supabase || !userId) return;
    void supabase
      .from("assignments")
      .select("id, kind, title, payload, due_date")
      .eq("student_id", userId)
      .is("completed_at", null)
      .order("created_at", { ascending: false })
      .then(({ data }) => setAssignments((data ?? []) as Assignment[]));
  }, [supabase, userId]);

  const due = reps.flatMap((r) => r.lines).filter((l) => isDue(srs[l.id])).length;

  async function complete(id: string) {
    setAssignments((a) => a.filter((x) => x.id !== id));
    await supabase?.from("assignments").update({ completed_at: new Date().toISOString() }).eq("id", id);
  }

  function open(a: Assignment) {
    if (a.kind === "puzzles" && a.payload.ids) router.push(`/puzzles?set=${a.payload.ids.join(",")}&assignment=${a.id}`);
    else if (a.kind === "bot" && a.payload.bot) router.push(`/play?bot=${a.payload.bot}&assignment=${a.id}`);
    else if (a.kind === "opening" && a.payload.moves) {
      const color = a.payload.color ?? "w";
      const name = color === "w" ? "From my coach (White)" : "From my coach (Black)";
      const existing = reps.find((r) => r.name === name && r.color === color);
      const rep = existing ?? { id: newId(), name, color, lines: [] };
      const updated = addLine(rep, a.payload.moves, a.title.replace(/^Learn: /, ""), true);
      setReps(existing ? reps.map((r) => (r.id === rep.id ? updated : r)) : [...reps, updated]);
      void complete(a.id);
      router.push("/openings?tab=drill");
    }
  }

  if (!loaded) return null;

  return (
    <div className="mt-5 space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat href="/play" label="Bot rating" value={formatRating(ratings.bots)} />
        <Stat href="/puzzles" label="Puzzle rating" value={formatRating(ratings.puzzles)} />
        <Stat href="/leagues" label="XP this week" value={xp} icon={<Trophy size={14} className="text-accent" />} />
        <Stat href="/openings?tab=drill" label="Lines due" value={due} highlight={due > 0} />
      </div>

      {assignments.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2.5 border-b border-line px-5 py-4">
            <ClipboardList size={17} className="text-accent" />
            <h2 className="font-semibold">From your coach</h2>
            <span className="rounded-full bg-accent-soft px-2 py-px text-xs font-medium text-accent">{assignments.length}</span>
          </div>
          <div className="divide-y divide-line">
            {assignments.map((a, i) => {
              const Icon = ICON[a.kind];
              return (
                <motion.div
                  key={a.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="flex items-center gap-3 px-5 py-3.5"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted">
                    <Icon size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{a.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {a.kind === "note" ? a.payload.text : a.due_date ? `Due ${new Date(a.due_date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "No due date"}
                    </span>
                  </span>
                  {a.kind === "note" ? (
                    <button onClick={() => complete(a.id)} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs text-muted hover:border-success hover:text-success">
                      <Check size={13} /> Done
                    </button>
                  ) : (
                    <button onClick={() => open(a)} className="flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink hover:bg-accent-strong">
                      Start <ArrowRight size={13} />
                    </button>
                  )}
                </motion.div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}

function Stat({ href, label, value, icon, highlight }: { href: string; label: string; value: React.ReactNode; icon?: React.ReactNode; highlight?: boolean }) {
  return (
    <Link href={href} className="group">
      <Card className="h-full px-4 py-3.5 transition-colors group-hover:border-line-strong">
        <p className="flex items-center gap-1.5 text-xs text-muted">
          {icon}
          {label}
        </p>
        <p className={`mt-0.5 text-xl font-semibold tabular ${highlight ? "text-accent" : ""}`}>{value}</p>
      </Card>
    </Link>
  );
}
