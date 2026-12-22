"use client";

import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Trash2 } from "lucide-react";
import { Button, Card, Input } from "@/components/ui";
import { useSession } from "@/lib/data/session";
import { deleteAccount } from "./actions";

export function DeleteAccount({ role }: { role: "student" | "coach" }) {
  const { supabase, userId } = useSession();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const go = () =>
    start(async () => {
      setError(null);
      if (supabase && userId) {
        // Pictures live in storage, outside the database's cascade: remove them first.
        const { data } = await supabase.storage.from("avatars").list(userId);
        if (data?.length) await supabase.storage.from("avatars").remove(data.map((f) => `${userId}/${f.name}`));
        for (const k of Object.keys(localStorage)) if (k.startsWith(`outpost.data.${userId}.`)) localStorage.removeItem(k);
      }
      const res = await deleteAccount(text);
      if (res?.error) setError(res.error);
    });

  return (
    <Card className="border-danger/20 p-6">
      <h2 className="font-semibold">Delete account</h2>
      <p className="mt-1 text-sm text-muted">
        Removes your profile, games, ratings, league, lessons and picture for good.
        {role === "coach" ? " Your students stay, but they'll no longer have a coach." : ""} This can&apos;t be undone.
      </p>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div key="confirm" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <label className="mt-4 block text-sm text-muted">
              Type <span className="font-mono font-semibold text-text">DELETE</span> to confirm
              <Input value={text} onChange={(e) => setText(e.target.value)} className="mt-1.5 font-mono" autoComplete="off" />
            </label>
            {error && <p className="mt-2 text-sm text-danger">{error}</p>}
            <div className="mt-3 flex gap-2">
              <Button type="button" variant="ghost" onClick={() => (setOpen(false), setText(""))} disabled={pending}>
                Cancel
              </Button>
              <button
                type="button"
                onClick={go}
                disabled={text !== "DELETE" || pending}
                className="btn inline-flex items-center gap-2 rounded-[10px] bg-danger px-4 py-2 text-sm font-medium text-white transition-opacity disabled:opacity-40"
              >
                {pending ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} Delete my account
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="open" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Button type="button" variant="ghost" size="sm" className="mt-4 text-danger" onClick={() => setOpen(true)}>
              <Trash2 size={14} /> Delete my account…
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
