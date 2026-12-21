"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { Crown, Medal, Trophy, Zap } from "lucide-react";
import { Card, buttonClass } from "@/components/ui";
import { Avatar } from "@/components/shell/Sidebar";
import { useSession } from "@/lib/data/session";
import { XP, isoWeek, weeklyXpLocal } from "@/lib/data/progress";

type Row = { user_id: string; xp: number; name: string; role: string };

function subscribe(cb: () => void) {
  window.addEventListener("outpost:xp", cb);
  const t = setInterval(cb, 60_000);
  return () => {
    window.removeEventListener("outpost:xp", cb);
    clearInterval(t);
  };
}

/** Time until Monday 00:00 (local), when a new league week starts. */
function untilReset() {
  const now = new Date();
  const next = new Date(now);
  next.setHours(0, 0, 0, 0);
  next.setDate(next.getDate() + (((8 - next.getDay()) % 7) || 7));
  const ms = next.getTime() - now.getTime();
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  return d > 0 ? `${d}d ${h}h` : `${h}h ${Math.floor((ms % 3_600_000) / 60_000)}m`;
}

export function LeaguesClient() {
  const { supabase, userId, profile } = useSession();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [lastWeek, setLastWeek] = useState<Row | null>(null);
  const reset = useSyncExternalStore(subscribe, untilReset, () => "");
  const myXp = useSyncExternalStore(
    subscribe,
    () => (userId === undefined ? 0 : weeklyXpLocal(userId ?? "guest")),
    () => 0,
  );

  useEffect(() => {
    if (!supabase || !userId) return;
    const week = isoWeek();
    const prev = isoWeek(new Date(Date.now() - 7 * 86_400_000));
    void (async () => {
      const [{ data: members }, { data: scores }, { data: prevScores }] = await Promise.all([
        supabase.from("profiles").select("id, display_name, role"),
        supabase.from("league_scores").select("user_id, xp").eq("week", week),
        supabase.from("league_scores").select("user_id, xp").eq("week", prev).order("xp", { ascending: false }).limit(1),
      ]);
      const names = new Map((members ?? []).map((m) => [m.id as string, m]));
      const xpBy = new Map((scores ?? []).map((s) => [s.user_id as string, s.xp as number]));
      const list = [...names.values()]
        .filter((m) => m.role !== "coach" || xpBy.has(m.id))
        .map((m) => ({ user_id: m.id, name: m.display_name, role: m.role, xp: xpBy.get(m.id) ?? 0 }))
        .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
      setRows(list);
      const winner = prevScores?.[0];
      if (winner) {
        const m = names.get(winner.user_id);
        if (m) setLastWeek({ user_id: winner.user_id, name: m.display_name, role: m.role, xp: winner.xp });
      }
    })();
  }, [supabase, userId, myXp]);

  const signedIn = !!userId;
  const inGroup = !!profile && (profile.role === "coach" || !!profile.coach_id);
  const max = Math.max(1, ...(rows ?? []).map((r) => r.xp));

  return (
    <div className="mx-auto max-w-4xl p-5 md:p-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">League</h1>
          <p className="mt-1 text-sm text-muted">Earn XP by training. The table resets every Monday.</p>
        </div>
        <span className="rounded-full border border-line px-3 py-1 text-xs text-muted tabular">Resets in {reset}</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_280px] lg:items-start">
        <Card className="overflow-hidden">
          {!signedIn || !inGroup ? (
            <div className="px-6 py-12 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-accent-soft text-accent">
                <Trophy size={22} />
              </span>
              <p className="mt-4 text-3xl font-semibold tabular">{myXp} XP</p>
              <p className="text-sm text-muted">this week</p>
              <p className="mx-auto mt-4 max-w-sm text-sm text-muted">
                {signedIn
                  ? "Join your coach's group (Account → invite code) to compete with your training partners."
                  : "Sign in and join your coach's group to compete with your training partners."}
              </p>
              <Link href={signedIn ? "/account" : "/login"} className={`${buttonClass("primary")} mt-5`}>
                {signedIn ? "Open account" : "Sign in"}
              </Link>
            </div>
          ) : !rows ? (
            <div className="space-y-2 p-5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-surface-2" />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-line">
              {rows.map((r, i) => {
                const me = r.user_id === userId;
                return (
                  <motion.div
                    key={r.user_id}
                    layout
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className={`relative flex items-center gap-4 px-5 py-3.5 ${me ? "bg-accent-soft/60" : ""}`}
                  >
                    <span className="w-6 text-center">
                      {i === 0 && r.xp > 0 ? (
                        <Crown size={18} className="mx-auto text-accent" />
                      ) : i < 3 && r.xp > 0 ? (
                        <Medal size={17} className={`mx-auto ${i === 1 ? "text-[#b8bcc4]" : "text-[#c48a5a]"}`} />
                      ) : (
                        <span className="text-sm text-faint tabular">{i + 1}</span>
                      )}
                    </span>
                    <Avatar name={r.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {r.name} {me && <span className="text-xs text-accent">(you)</span>}
                      </span>
                      <span className="mt-1 block h-1 overflow-hidden rounded-full bg-surface-3">
                        <motion.span
                          className="block h-full rounded-full bg-accent"
                          initial={{ width: 0 }}
                          animate={{ width: `${(r.xp / max) * 100}%` }}
                          transition={{ duration: 0.8, delay: 0.1 + i * 0.04, ease: [0.22, 0.8, 0.32, 1] }}
                        />
                      </span>
                    </span>
                    <span className="w-16 text-right text-sm font-semibold tabular">{r.xp}</span>
                  </motion.div>
                );
              })}
            </div>
          )}
        </Card>

        <div className="space-y-5">
          {lastWeek && (
            <Card className="p-5">
              <p className="text-xs text-muted">Last week&apos;s champion</p>
              <div className="mt-3 flex items-center gap-3">
                <Avatar name={lastWeek.name} />
                <div>
                  <p className="font-medium">{lastWeek.name}</p>
                  <p className="text-xs text-muted tabular">{lastWeek.xp} XP</p>
                </div>
                <Crown size={18} className="ml-auto text-accent" />
              </div>
            </Card>
          )}
          <Card className="p-5">
            <p className="flex items-center gap-2 font-semibold">
              <Zap size={16} className="text-accent" /> How to earn XP
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                ["Win a game", XP.gameWin],
                ["Draw a game", XP.gameDraw],
                ["Finish a game", XP.gameLoss],
                ["Review a game", XP.review],
                ["Solve a puzzle", XP.puzzleSolved],
                ["Drill an opening line", XP.drillLine],
              ].map(([label, xp]) => (
                <li key={label} className="flex justify-between">
                  <span className="text-muted">{label}</span>
                  <span className="font-medium tabular">+{xp}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
