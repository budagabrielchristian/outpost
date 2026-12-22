"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, GraduationCap, Loader2, Sparkles, X } from "lucide-react";
import { Button, Card, Input, Label } from "@/components/ui";
import { LESSON_LENGTHS } from "@/lib/lessons";
import { createLesson } from "../lessons/actions";

/** "Start lesson" button that opens a small setup panel: length, when, AI plan. */
export function StartLesson({ studentId, studentName, openOnLoad = false }: { studentId: string; studentName: string; openOnLoad?: boolean }) {
  const [open, setOpen] = useState(openOnLoad);
  const [minutes, setMinutes] = useState<number>(60);
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState("");
  const [ai, setAi] = useState(true);
  const [state, action, pending] = useActionState(createLesson, undefined);
  const pill = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        <GraduationCap size={16} /> Start lesson
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
              className="w-full max-w-md"
            >
              <Card className="relative overflow-hidden rounded-3xl p-6">
                <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-accent/15 blur-3xl" />
                <div className="relative flex items-start justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">Lesson with {studentName}</h2>
                    <p className="mt-0.5 text-sm text-muted">Pick the length, and when it happens.</p>
                  </div>
                  <button onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-surface-2 hover:text-text" aria-label="Close">
                    <X size={16} />
                  </button>
                </div>

                <form action={action} className="relative mt-5 space-y-5">
                  <input type="hidden" name="student" value={studentId} />
                  <input type="hidden" name="minutes" value={minutes} />
                  {/* datetime-local has no time zone: send the browser's own reading of it. */}
                  <input type="hidden" name="when" value={later && when ? new Date(when).toISOString() : ""} />

                  <div>
                    <Label>Length</Label>
                    <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl border border-line bg-surface-2 p-1">
                      {LESSON_LENGTHS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMinutes(m)}
                          className={`relative rounded-lg py-2 text-sm font-medium transition-colors ${minutes === m ? "text-accent-ink" : "text-muted hover:text-text"}`}
                        >
                          {minutes === m && <motion.span layoutId={pill} className="absolute inset-0 rounded-lg bg-accent" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                          <span className="relative tabular">{m} min</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <Label>When</Label>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {[false, true].map((l) => (
                        <button
                          key={String(l)}
                          type="button"
                          onClick={() => setLater(l)}
                          className={`rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                            later === l ? "border-accent/50 bg-accent/10" : "border-line bg-surface-2/60 text-muted hover:text-text"
                          }`}
                        >
                          <span className="font-medium">{l ? "Schedule" : "Right now"}</span>
                          <span className="block text-xs text-muted">{l ? "Pick a date & time" : "Open the lesson room"}</span>
                        </button>
                      ))}
                    </div>
                    <AnimatePresence initial={false}>
                      {later && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                          <div className="relative mt-2">
                            <CalendarClock size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
                            <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required={later} className="pl-9" />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <div>
                    <Label htmlFor="focus">Focus (optional)</Label>
                    <Input id="focus" name="focus" maxLength={300} placeholder="e.g. rook endgames, the Caro-Kann" className="mt-2" />
                  </div>

                  <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${ai ? "border-accent/40 bg-accent/[0.07]" : "border-line bg-surface-2/60"}`}>
                    <input type="checkbox" name="ai" checked={ai} onChange={(e) => setAi(e.target.checked)} className="mt-0.5 accent-[var(--accent)]" />
                    <span>
                      <span className="flex items-center gap-1.5 text-sm font-medium">
                        <Sparkles size={14} className="text-accent" /> Let the AI plan it
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                        Reads {studentName}&apos;s games, puzzles and linked Chess.com/Lichess, finds what isn&apos;t working, and plans the time around it.
                      </span>
                    </span>
                  </label>

                  {state?.error && <p className="text-sm text-danger">{state.error}</p>}
                  <Button type="submit" variant="primary" className="w-full" disabled={pending || (later && !when)}>
                    {pending ? <Loader2 size={16} className="animate-spin" /> : <GraduationCap size={16} />}
                    {later ? "Schedule lesson" : "Start lesson"}
                  </Button>
                </form>
              </Card>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
