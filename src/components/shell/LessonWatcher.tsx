"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { GraduationCap, X } from "lucide-react";
import { useSession } from "@/lib/data/session";
import { useSettings } from "@/lib/settings";
import { playSound } from "@/lib/sounds";
import { buttonClass } from "@/components/ui";

/** Fired on window whenever one of my lessons or assignments changes. */
export const LESSONS_CHANGED = "outpost:lessons-changed";

type LiveLesson = { id: string; coachName: string; focus: string | null };

const dismissedKey = (id: string) => `outpost.lesson.popup.${id}`;

/**
 * Runs on every page for signed-in users. Keeps lesson pages current (no refreshing) and,
 * for students, pops up when the coach starts a lesson.
 */
export function LessonWatcher() {
  const { supabase, userId, profile } = useSession();
  const { settings } = useSettings();
  const router = useRouter();
  const pathname = usePathname();
  const [live, setLive] = useState<LiveLesson | null>(null);
  const [, bump] = useState(0);
  const seen = useRef<Set<string>>(new Set());
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);
  const role = profile?.role;

  const checkLive = useCallback(async () => {
    if (!supabase || !userId || role !== "student") return;
    const { data } = await supabase.from("lessons").select("id, coach_id, focus").eq("student_id", userId).eq("status", "live").limit(1).maybeSingle();
    if (!data) return setLive(null);
    const { data: coach } = await supabase.from("profiles").select("display_name").eq("id", data.coach_id).maybeSingle();
    setLive({ id: data.id, coachName: coach?.display_name ?? "Your coach", focus: data.focus });
  }, [supabase, userId, role]);

  useEffect(() => {
    if (!supabase || !userId || !role) return;
    let stopped = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    // Several rows can change at once: refresh once, shortly after.
    const changed = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        window.dispatchEvent(new Event(LESSONS_CHANGED));
        const p = pathRef.current;
        if (p.startsWith("/lessons") || p.startsWith("/students")) router.refresh();
        void checkLive();
      }, 350);
    };

    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial check, then live updates
    void checkLive();
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (stopped) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      const col = role === "coach" ? "coach_id" : "student_id";
      channel = supabase
        .channel(`my-lessons-${userId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "lessons", filter: `${col}=eq.${userId}` }, changed)
        .on("postgres_changes", { event: "*", schema: "public", table: "assignments", filter: `${col}=eq.${userId}` }, changed)
        .subscribe();
    })();

    // Backup in case realtime drops: check now and then, and when the tab comes back.
    const poll = setInterval(() => document.visibilityState === "visible" && void checkLive(), 30_000);
    const back = () => {
      if (document.visibilityState === "visible") changed();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [supabase, userId, role, router, checkLive]);

  const inLesson = !!live && pathname === `/lessons/${live.id}`;
  const dismissed = !!live && typeof window !== "undefined" && sessionStorage.getItem(dismissedKey(live.id)) === "1";
  const show = !!live && !inLesson && !dismissed;

  // A little sound the first time the pop-up appears for a lesson.
  useEffect(() => {
    if (!show || !live || seen.current.has(live.id)) return;
    seen.current.add(live.id);
    if (settings.sound) playSound("start", settings.volume);
  }, [show, live, settings.sound, settings.volume]);

  const dismiss = () => {
    if (!live) return;
    sessionStorage.setItem(dismissedKey(live.id), "1");
    bump((n) => n + 1);
  };

  return (
    <AnimatePresence>
      {show && live && (
        <motion.div
          key={live.id}
          role="alert"
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ type: "spring", stiffness: 340, damping: 28 }}
          className="fixed inset-x-3 bottom-24 z-50 mx-auto max-w-sm md:inset-x-auto md:bottom-6 md:right-6"
        >
          <div className="card relative overflow-hidden rounded-2xl p-4 shadow-2xl ring-1 ring-accent/30">
            <span className="absolute inset-x-0 top-0 h-[2px] bg-accent" aria-hidden />
            <div className="flex items-start gap-3">
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
                <GraduationCap size={19} />
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-accent">
                  <span className="absolute inset-0 animate-ping rounded-full bg-accent" />
                </span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Your lesson has started</p>
                <p className="mt-0.5 truncate text-xs text-muted">
                  {live.coachName} is waiting{live.focus ? ` · ${live.focus}` : ""}
                </p>
                <div className="mt-3 flex gap-2">
                  <Link href={`/lessons/${live.id}`} onClick={dismiss} className={buttonClass("primary", "sm")}>
                    Join the lesson
                  </Link>
                  <button onClick={dismiss} className={buttonClass("ghost", "sm")}>
                    Later
                  </button>
                </div>
              </div>
              <button onClick={dismiss} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-faint hover:bg-surface-2 hover:text-text" aria-label="Close">
                <X size={14} />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
