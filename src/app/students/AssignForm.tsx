"use client";

import { useActionState, useState } from "react";
import { BookOpen, Bot, NotebookPen, Puzzle } from "lucide-react";
import { Button, Input, Label } from "@/components/ui";
import { BOTS } from "@/lib/engine/bots";
import { THEMES } from "@/lib/puzzles";
import { createAssignment } from "./actions";

type Kind = "puzzles" | "opening" | "bot" | "note";
const KINDS: { id: Kind; label: string; icon: React.ReactNode }[] = [
  { id: "puzzles", label: "Puzzles", icon: <Puzzle size={15} /> },
  { id: "opening", label: "Opening", icon: <BookOpen size={15} /> },
  { id: "bot", label: "Bot game", icon: <Bot size={15} /> },
  { id: "note", label: "Task", icon: <NotebookPen size={15} /> },
];

const field = "h-10 w-full rounded-lg border border-line bg-surface-2 px-3 text-sm focus:border-accent focus:outline-none";

export function AssignForm({ students, fixedStudent }: { students: { id: string; name: string }[]; fixedStudent?: string }) {
  const [state, action, pending] = useActionState(createAssignment, {});
  const [kind, setKind] = useState<Kind>("puzzles");

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="kind" value={kind} />
      <div className="grid grid-cols-4 gap-1 rounded-lg border border-line bg-surface-2 p-1">
        {KINDS.map((k) => (
          <button
            type="button"
            key={k.id}
            onClick={() => setKind(k.id)}
            className={`flex flex-col items-center gap-1 rounded-md py-2 text-xs transition-colors ${
              kind === k.id ? "bg-surface text-accent shadow-sm ring-1 ring-line" : "text-muted hover:text-text"
            }`}
          >
            {k.icon}
            {k.label}
          </button>
        ))}
      </div>

      {fixedStudent ? (
        <input type="hidden" name="student" value={fixedStudent} />
      ) : (
        <div>
          <Label>Students</Label>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {students.map((s) => (
              <label key={s.id} className="cursor-pointer">
                <input type="checkbox" name="student" value={s.id} className="peer sr-only" />
                <span className="block rounded-full border border-line px-3 py-1 text-xs text-muted peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:text-accent">
                  {s.name}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      {kind === "puzzles" && (
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label htmlFor="theme">Theme</Label>
            <select id="theme" name="theme" className={field}>
              <option value="">Any theme</option>
              {THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="count">How many</Label>
            <Input id="count" name="count" type="number" min={1} max={30} defaultValue={10} />
          </div>
          <div>
            <Label htmlFor="rating">Around rating</Label>
            <Input id="rating" name="rating" type="number" min={400} max={2900} step={50} defaultValue={1200} />
          </div>
        </div>
      )}

      {kind === "opening" && (
        <div className="space-y-3">
          <div>
            <Label htmlFor="moves">Moves</Label>
            <textarea
              id="moves"
              name="moves"
              rows={3}
              placeholder="1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6"
              className="w-full resize-none rounded-lg border border-line bg-surface-2 p-3 font-mono text-xs placeholder:text-faint focus:border-accent focus:outline-none"
            />
          </div>
          <div>
            <Label htmlFor="color">Student plays</Label>
            <select id="color" name="color" className={field}>
              <option value="w">White</option>
              <option value="b">Black</option>
            </select>
          </div>
        </div>
      )}

      {kind === "bot" && (
        <div>
          <Label htmlFor="bot">Opponent</Label>
          <select id="bot" name="bot" className={field} defaultValue="marco">
            {BOTS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.rating})
              </option>
            ))}
          </select>
        </div>
      )}

      {kind === "note" && (
        <div>
          <Label htmlFor="text">Task</Label>
          <textarea
            id="text"
            name="text"
            rows={3}
            placeholder="Replay the Opera Game and write down White's three key ideas."
            className="w-full resize-none rounded-lg border border-line bg-surface-2 p-3 text-sm placeholder:text-faint focus:border-accent focus:outline-none"
          />
        </div>
      )}

      <div className="grid grid-cols-[1fr_9rem] gap-3">
        <div>
          <Label htmlFor="title">Title (optional)</Label>
          <Input id="title" name="title" maxLength={120} placeholder="Generated if empty" />
        </div>
        <div>
          <Label htmlFor="due">Due</Label>
          <Input id="due" name="due" type="date" />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className={`text-sm ${state?.error ? "text-danger" : "text-success"}`}>{state?.error ?? state?.message ?? ""}</p>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Assigning…" : "Assign"}
        </Button>
      </div>
    </form>
  );
}
