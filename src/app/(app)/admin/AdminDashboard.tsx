"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Search } from "lucide-react";
import { Card } from "@/components/ui";

type Member = {
  id: string;
  display_name: string;
  role: "student" | "coach";
  coach_id: string | null;
  coach_name: string | null;
  email: string | null;
  created_at: string;
  bot_rating: number | null;
  puzzle_rating: number | null;
  puzzles_solved: number;
  games: number;
  last_active: string | null;
};

export type Overview = {
  now: string;
  totals: {
    users: number;
    students: number;
    coaches: number;
    new7: number;
    new30: number;
    active1: number;
    active7: number;
    active30: number;
    games: number;
    games7: number;
    puzzles: number;
    lessons: number;
  };
  daily: { day: string; signups: number; active: number; games: number }[];
  members: Member[];
  coaches: { id: string; name: string; students: number; active7: number; lessons: number; lessons30: number }[];
};

const fmt = new Intl.NumberFormat("en-GB");

function ago(iso: string | null, now: number) {
  if (!iso) return "Never";
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (mins < 2) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function AdminDashboard({ data }: { data: Overview }) {
  const now = new Date(data.now).getTime();
  const t = data.totals;
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Members" value={t.users} sub={`${t.students} ${t.students === 1 ? "student" : "students"} · ${t.coaches} ${t.coaches === 1 ? "coach" : "coaches"}`} />
        <Stat label="New sign-ups" value={t.new7} sub={`this week · ${t.new30} in 30 days`} />
        <Stat label="Active" value={t.active7} sub={`this week · ${t.active1} today · ${t.active30} in 30 days`} />
        <Stat label="Games played" value={t.games} sub={`${t.games7} this week · ${fmt.format(t.puzzles)} puzzles · ${t.lessons} lessons`} />
      </div>

      <ActivityChart daily={data.daily} />

      <Members members={data.members} now={now} />

      {data.coaches.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">Coaches</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.coaches.map((c) => (
              <Card key={c.id} className="p-5">
                <p className="font-medium">{c.name}</p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <Mini label="Students" value={c.students} />
                  <Mini label="Active 7d" value={c.active7} />
                  <Mini label="Lessons 30d" value={c.lessons30} />
                </dl>
                <p className="mt-3 text-xs text-faint">{c.lessons} lessons in total</p>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: number; sub: string }) {
  return (
    <Card className="p-5">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight tabular">{fmt.format(value)}</p>
      <p className="mt-1 text-xs leading-snug text-faint">{sub}</p>
    </Card>
  );
}

function Mini({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-surface-2 px-2 py-2">
      <dd className="text-lg font-semibold tabular">{value}</dd>
      <dt className="text-[11px] text-muted">{label}</dt>
    </div>
  );
}

const SERIES = [
  { key: "active", label: "Active users" },
  { key: "signups", label: "Sign-ups" },
  { key: "games", label: "Games" },
] as const;

function ActivityChart({ daily }: { daily: Overview["daily"] }) {
  const [series, setSeries] = useState<(typeof SERIES)[number]["key"]>("active");
  const [hover, setHover] = useState<number | null>(null);
  const values = daily.map((d) => d[series]);
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  const shown = hover != null ? daily[hover] : null;
  const label = SERIES.find((s) => s.key === series)!.label;

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Last 30 days</h2>
          <p className="mt-0.5 text-sm text-muted tabular">
            {shown
              ? `${new Date(shown.day).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} · ${shown[series]} ${label.toLowerCase()}`
              : series === "active"
                ? `Up to ${max} a day`
                : `${total} in total`}
          </p>
        </div>
        <div className="flex rounded-lg bg-surface-2 p-0.5 text-xs">
          {SERIES.map((s) => (
            <button
              key={s.key}
              onClick={() => setSeries(s.key)}
              className={`relative rounded-md px-2.5 py-1.5 transition-colors ${series === s.key ? "text-text" : "text-muted hover:text-text"}`}
            >
              {series === s.key && <motion.span layoutId="admin-series" className="absolute inset-0 rounded-md bg-surface-3" transition={{ type: "spring", bounce: 0.15, duration: 0.4 }} />}
              <span className="relative">{s.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex h-44 items-end gap-[3px]" onMouseLeave={() => setHover(null)}>
        {daily.map((d, i) => (
          <div key={d.day} className="flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)}>
            <motion.div
              className={`w-full rounded-t-[3px] ${hover === i ? "bg-accent-strong" : "bg-accent"} ${values[i] === 0 ? "opacity-20" : ""}`}
              initial={false}
              animate={{ height: `${Math.max(2, (values[i] / max) * 100)}%` }}
              transition={{ type: "spring", bounce: 0.1, duration: 0.5, delay: i * 0.008 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-faint">
        <span>{daily[0] ? new Date(daily[0].day).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : ""}</span>
        <span>Today</span>
      </div>
    </Card>
  );
}

type Filter = "all" | "student" | "coach";

function Members({ members, now }: { members: Member[]; now: number }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter(
      (m) => (filter === "all" || m.role === filter) && (!q || [m.display_name, m.email, m.coach_name].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [members, query, filter]);

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">
          Members <span className="font-normal text-muted">· {list.length}</span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg bg-surface-2 p-0.5 text-xs">
            {(["all", "student", "coach"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-md px-2.5 py-1.5 capitalize transition-colors ${filter === f ? "bg-surface-3 text-text" : "text-muted hover:text-text"}`}
              >
                {f === "all" ? "All" : f === "coach" ? "Coaches" : "Students"}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 focus-within:border-accent">
            <Search size={14} className="text-faint" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email or coach"
              className="w-48 bg-transparent text-sm placeholder:text-faint focus:outline-none"
            />
          </label>
        </div>
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="px-5 py-3 font-medium">Member</th>
              <th className="px-3 py-3 font-medium">Role</th>
              <th className="px-3 py-3 font-medium">Coach</th>
              <th className="px-3 py-3 text-right font-medium">Bot rating</th>
              <th className="px-3 py-3 text-right font-medium">Games</th>
              <th className="px-3 py-3 text-right font-medium">Puzzles</th>
              <th className="px-3 py-3 font-medium">Joined</th>
              <th className="px-5 py-3 font-medium">Last active</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.map((m) => {
              const fresh = m.last_active && now - new Date(m.last_active).getTime() < 86_400_000;
              return (
                <tr key={m.id} className="transition-colors hover:bg-surface-2">
                  <td className="px-5 py-3">
                    <p className="font-medium">{m.display_name}</p>
                    <p className="text-xs text-faint">{m.email}</p>
                  </td>
                  <td className="px-3 py-3">
                    <span className={`rounded-md px-1.5 py-0.5 text-xs ${m.role === "coach" ? "bg-accent-soft text-accent" : "bg-surface-3 text-muted"}`}>{m.role}</span>
                  </td>
                  <td className="px-3 py-3 text-muted">{m.coach_name ?? "—"}</td>
                  <td className="px-3 py-3 text-right tabular">{m.bot_rating ?? "—"}</td>
                  <td className="px-3 py-3 text-right tabular">{m.games}</td>
                  <td className="px-3 py-3 text-right tabular">{m.puzzles_solved}</td>
                  <td className="px-3 py-3 text-muted">{new Date(m.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" })}</td>
                  <td className="px-5 py-3">
                    <span className="flex items-center gap-2 text-muted">
                      <span className={`h-1.5 w-1.5 rounded-full ${fresh ? "bg-success" : "bg-line-strong"}`} />
                      {ago(m.last_active, now)}
                    </span>
                  </td>
                </tr>
              );
            })}
            {list.length === 0 && (
              <tr>
                <td colSpan={8} className="px-5 py-10 text-center text-faint">
                  No member matches that.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-faint">
        Last active counts sign-ins, games and saved progress. Students have a{" "}
        <Link href="/students" className="underline hover:text-text">
          detail page
        </Link>{" "}
        only for their own coach.
      </p>
    </section>
  );
}
