"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Radio, Swords, X } from "lucide-react";
import { Button, Card, buttonClass } from "@/components/ui";
import { Avatar } from "@/components/shell/Sidebar";
import { useSession } from "@/lib/data/session";
import { LIVE_TIME_CONTROLS, tcLabel, type LiveGame } from "@/lib/live";

type Names = Record<string, string>;

export function LiveLobby() {
  const { supabase, userId, profile } = useSession();
  const router = useRouter();
  const [games, setGames] = useState<LiveGame[]>([]);
  const [names, setNames] = useState<Names>({});
  const [tc, setTc] = useState(2);
  const [color, setColor] = useState<"w" | "b" | "random">("random");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase
      .from("live_games")
      .select("*")
      .in("status", ["waiting", "active"])
      .order("created_at", { ascending: false })
      .limit(50);
    setGames((data ?? []) as LiveGame[]);
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !userId) return;
    void supabase
      .from("profiles")
      .select("id, display_name")
      .then(({ data }) => setNames(Object.fromEntries((data ?? []).map((p) => [p.id, p.display_name]))));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch, then realtime updates
    void refresh();
    const channel = supabase
      .channel("live-lobby")
      .on("postgres_changes", { event: "*", schema: "public", table: "live_games" }, () => void refresh())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId, refresh]);

  // When someone joins my challenge, go straight to the game.
  useEffect(() => {
    const mine = games.find((g) => g.created_by === userId && g.status === "active" && g.moves.length === 0);
    if (mine && sessionStorage.getItem("outpost.live.waiting") === mine.id) {
      sessionStorage.removeItem("outpost.live.waiting");
      router.push(`/live/${mine.id}`);
    }
  }, [games, userId, router]);

  async function create() {
    if (!supabase || !userId) return;
    setBusy(true);
    setError(null);
    const side = color === "random" ? (Math.random() < 0.5 ? "w" : "b") : color;
    const t = LIVE_TIME_CONTROLS[tc];
    const { data, error } = await supabase
      .from("live_games")
      .insert({
        created_by: userId,
        white_id: side === "w" ? userId : null,
        black_id: side === "b" ? userId : null,
        initial_ms: t.initial,
        increment_ms: t.inc,
        white_ms: t.initial,
        black_ms: t.initial,
      })
      .select("id")
      .single();
    setBusy(false);
    if (error) setError(error.message);
    else if (data) sessionStorage.setItem("outpost.live.waiting", data.id);
  }

  async function join(id: string) {
    if (!supabase) return;
    const { error } = await supabase.rpc("join_live_game", { game: id });
    if (error) setError(error.message);
    else router.push(`/live/${id}`);
  }

  async function cancel(id: string) {
    await supabase?.rpc("finish_live_game", { game: id, kind: "abort" });
    sessionStorage.removeItem("outpost.live.waiting");
  }

  if (userId === undefined) return null;
  if (!userId || !profile || (profile.role !== "coach" && !profile.coach_id)) {
    return (
      <div className="mx-auto max-w-lg p-10 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-accent-soft text-accent">
          <Radio size={22} />
        </span>
        <h1 className="mt-4 text-xl font-semibold">Play your training partners</h1>
        <p className="mt-1 text-sm text-muted">
          Live games are played inside your coach&apos;s group. {userId ? "Join a group with your coach's invite code." : "Sign in to play."}
        </p>
        <Link href={userId ? "/account" : "/login?next=/live"} className={`${buttonClass("primary")} mt-5`}>
          {userId ? "Open account" : "Sign in"}
        </Link>
      </div>
    );
  }

  const waiting = games.filter((g) => g.status === "waiting");
  const mine = games.filter((g) => g.status === "active" && (g.white_id === userId || g.black_id === userId));
  const watching = games.filter((g) => g.status === "active" && g.white_id !== userId && g.black_id !== userId);

  return (
    <div className="mx-auto max-w-5xl p-5 md:p-10">
      <h1 className="text-2xl font-semibold tracking-tight">Live</h1>
      <p className="mt-1 text-sm text-muted">Challenge your training partners to a real-time game.</p>

      <div className="mt-8 grid gap-5 lg:grid-cols-[320px_1fr] lg:items-start">
        <Card className="p-5">
          <h2 className="font-semibold">New challenge</h2>
          <p className="mt-4 text-xs font-medium text-muted">Time control</p>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {LIVE_TIME_CONTROLS.map((t, i) => (
              <button
                key={t.label}
                onClick={() => setTc(i)}
                className={`rounded-lg border py-2 text-sm tabular transition-colors ${
                  tc === i ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-text"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="mt-4 text-xs font-medium text-muted">Play as</p>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {(
              [
                ["w", "White"],
                ["random", "Random"],
                ["b", "Black"],
              ] as const
            ).map(([c, label]) => (
              <button
                key={c}
                onClick={() => setColor(c)}
                className={`rounded-lg border py-2 text-sm transition-colors ${
                  color === c ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-text"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <Button variant="primary" className="mt-5 w-full" onClick={create} disabled={busy}>
            <Swords size={16} /> Create challenge
          </Button>
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        </Card>

        <div className="space-y-5">
          {mine.length > 0 && (
            <Section title="Your games">
              {mine.map((g) => (
                <Row key={g.id} g={g} names={names}>
                  <Link href={`/live/${g.id}`} className={buttonClass("primary", "sm")}>
                    Resume
                  </Link>
                </Row>
              ))}
            </Section>
          )}

          <Section title="Open challenges">
            {waiting.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-faint">No open challenges. Create one and your group can join.</p>
            ) : (
              <AnimatePresence initial={false}>
                {waiting.map((g) => (
                  <Row key={g.id} g={g} names={names}>
                    {g.created_by === userId ? (
                      <span className="flex items-center gap-2">
                        <span className="flex items-center gap-1.5 text-xs text-muted">
                          <motion.span className="h-1.5 w-1.5 rounded-full bg-accent" animate={{ opacity: [1, 0.2, 1] }} transition={{ repeat: Infinity, duration: 1.4 }} />
                          Waiting…
                        </span>
                        <button onClick={() => cancel(g.id)} className="grid h-8 w-8 place-items-center rounded-md text-faint hover:text-danger" aria-label="Cancel">
                          <X size={15} />
                        </button>
                      </span>
                    ) : (
                      <Button size="sm" variant="primary" onClick={() => join(g.id)}>
                        Accept
                      </Button>
                    )}
                  </Row>
                ))}
              </AnimatePresence>
            )}
          </Section>

          {watching.length > 0 && (
            <Section title="Being played now">
              {watching.map((g) => (
                <Row key={g.id} g={g} names={names}>
                  <Link href={`/live/${g.id}`} className={buttonClass("secondary", "sm")}>
                    Watch
                  </Link>
                </Row>
              ))}
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <h2 className="border-b border-line px-5 py-3.5 text-sm font-semibold">{title}</h2>
      <div className="divide-y divide-line">{children}</div>
    </Card>
  );
}

function Row({ g, names, children }: { g: LiveGame; names: Names; children: React.ReactNode }) {
  const creator = names[g.created_by] ?? "Someone";
  const label =
    g.status === "waiting"
      ? `${creator} · plays ${g.white_id ? "White" : "Black"}`
      : `${names[g.white_id ?? ""] ?? "?"} vs ${names[g.black_id ?? ""] ?? "?"}`;
  return (
    <motion.div layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-3 px-5 py-3">
      <Avatar name={creator} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{label}</span>
        <span className="text-xs text-muted tabular">
          {tcLabel(g)}
          {g.status === "active" ? ` · move ${Math.floor(g.moves.length / 2) + 1}` : ""}
        </span>
      </span>
      {children}
    </motion.div>
  );
}
