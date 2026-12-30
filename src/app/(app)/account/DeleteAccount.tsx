"use client";

import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Trash2 } from "lucide-react";
import { Button, Input } from "@/components/ui";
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
    <section className="mt-12 border-2 border-[#C8322B] bg-[#C8322B]/10" aria-labelledby="danger">
      <h2 id="danger" className="display bg-[#C8322B] px-6 py-3 text-3xl text-white">
        Danger zone
      </h2>
      <div className="p-6">
        <h3 className="font-semibold text-danger">Delete account</h3>
        <p className="mt-1 text-sm leading-relaxed">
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
                  className="btn inline-flex items-center gap-2 h-10 bg-[#C8322B] px-4 text-sm font-semibold text-white transition-opacity disabled:opacity-40"
                >
                  {pending ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} Delete forever
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="open" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <button type="button" className="btn mt-4 inline-flex h-10 items-center gap-2 bg-[#C8322B] px-4 text-sm font-semibold text-white hover:opacity-90" onClick={() => setOpen(true)}>
                <Trash2 size={14} /> Delete my account
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
