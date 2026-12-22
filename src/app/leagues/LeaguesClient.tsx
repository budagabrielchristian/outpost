"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, ArrowUp, Lock, Sparkles, Swords, X } from "lucide-react";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { DivisionIcon, TrophyCabinet } from "@/components/league/Trophies";
import { Avatar } from "@/components/shell/Sidebar";
import { BotAvatar } from "@/components/play/parts";
import { useSession, useIsGuest } from "@/lib/data/session";
import { useRatings } from "@/lib/data/progress";
import { getBot } from "@/lib/engine/bot-data";
import {
  DIVISIONS,
  LEAGUE_TC,
  PLAYERS,
  PROMOTE,
  RELEGATE,
  RIVALS,
  TOP,
  countedGames,
  nextRival,
  rivalsFor,
  standings,
  useBotLeague,
  weekProgress,
  type LeagueState,
  type Rival,
} from "@/lib/league";

const EASE = [0.16, 1, 0.3, 1] as const;

function subscribe(cb: () => void) {
  const t = setInterval(cb, 60_000);
  return () => clearInterval(t);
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
  const guest = useIsGuest();
  const { userId } = useSession();
  if (guest) return <LeagueGate />;
  if (userId === undefined) return <Skeleton />;
  if (!userId) return <LeagueGate />;
  return <League />;
}

function Skeleton() {
  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <div className="skeleton h-20 w-72 rounded-xl" />
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="skeleton h-[520px] rounded-2xl" />
        <div className="skeleton h-72 rounded-2xl" />
      </div>
    </div>
  );
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

function League() {
  const { profile, userId } = useSession();
  const [ratings, , ratingsLoaded] = useRatings();
  const { state } = useBotLeague(ratings.bots.r, ratingsLoaded);
  const reset = useSyncExternalStore(subscribe, untilReset, () => "");
  const progress = useSyncExternalStore(subscribe, () => Math.round(weekProgress() * 1000) / 1000, () => 0);

  const rivals = useMemo(() => (state && userId ? rivalsFor(userId, state) : []), [state, userId]);
  const table = useMemo(
    () => (state && userId ? standings(userId, state, rivals, progress, profile?.display_name ?? "You") : []),
    [state, userId, rivals, progress, profile],
  );

  if (!state || !userId || !ratingsLoaded) return <Skeleton />;

  const div = DIVISIONS[state.division];
  const next = nextRival(state, rivals);
  const mine = table.find((r) => r.kind === "me")!;
  const myPlace = table.indexOf(mine) + 1;
  const canUp = state.division < TOP;
  const canDown = state.division > 0;
  const results = new Map(countedGames(state).map((g) => [g.rival, g.result]));

  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <PageHeader
        eyebrow="League"
        title={`${div.name} division`}
        subtitle={`${PLAYERS} players, everyone plays everyone once. Week ends in ${reset}. ${canUp ? `Top ${PROMOTE} move up` : "Finish first to be champion of the week"}${canDown ? `, bottom ${RELEGATE} move down.` : "."}`}
      >
        <div className="card flex items-center gap-3 rounded-xl px-4 py-2.5">
          <DivisionIcon division={state.division} size={20} />
          <span className="text-sm text-muted">
            You&apos;re <span className="font-semibold text-text tabular">{ordinal(myPlace)}</span> with{" "}
            <span className="font-semibold text-accent tabular">{mine.points}</span> pts
          </span>
        </div>
      </PageHeader>

      <LastWeek state={state} />
      <Ladder division={state.division} history={state.history} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <Card className="overflow-hidden">
          <div className="grid grid-cols-[2.25rem_1fr_2rem_2rem_2rem_2rem_3rem] items-center gap-x-1 border-b border-line px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-muted sm:grid-cols-[2.25rem_1fr_3.5rem_2rem_2rem_2rem_2rem_3rem]">
            <span>#</span>
            <span>Player</span>
            <span className="hidden text-right sm:block">Rating</span>
            <span className="text-center" title="Played">P</span>
            <span className="text-center" title="Won">W</span>
            <span className="text-center" title="Drawn">D</span>
            <span className="text-center" title="Lost">L</span>
            <span className="text-right">Pts</span>
          </div>
          <ol>
            {table.map((row, i) => {
              const place = i + 1;
              const up = canUp && place <= PROMOTE;
              const down = canDown && place > table.length - RELEGATE;
              const me = row.kind === "me";
              const r = row.rival;
              return (
                <motion.li
                  layout
                  key={me ? "me" : r!.botId}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ layout: { type: "spring", stiffness: 300, damping: 32 }, delay: i * 0.035, ease: EASE }}
                  className={`group relative grid grid-cols-[2.25rem_1fr_2rem_2rem_2rem_2rem_3rem] items-center gap-x-1 border-b border-line px-4 py-2.5 last:border-0 sm:grid-cols-[2.25rem_1fr_3.5rem_2rem_2rem_2rem_2rem_3rem] ${
                    me ? "bg-accent/[0.08]" : "hover:bg-surface-2/60"
                  }`}
                >
                  {(up || down) && <span className={`absolute inset-y-0 left-0 w-[3px] ${up ? "bg-success/70" : "bg-danger/60"}`} />}
                  <span className={`flex items-center gap-1 text-sm font-semibold tabular ${up ? "text-success" : down ? "text-danger" : "text-muted"}`}>
                    {place}
                    {place === PROMOTE && canUp && <ArrowUp size={12} />}
                    {place === table.length - RELEGATE + 1 && canDown && <ArrowDown size={12} />}
                  </span>
                  <span className="flex min-w-0 items-center gap-3">
                    {me ? <Avatar name={row.name} src={profile?.avatar_url} size={32} /> : <BotAvatar bot={getBot(r!.botId)} size={32} />}
                    <span className="min-w-0">
                      <span className={`block truncate text-sm ${me ? "font-semibold" : "font-medium"}`}>{me ? `${row.name} (you)` : row.name}</span>
                      <span className="block truncate text-[11px] text-faint">
                        {me ? `${RIVALS - results.size} left to play` : `@${r!.handle} · ${r!.country}`}
                      </span>
                    </span>
                    {!me && (row.vsMe ? <ResultChip result={row.vsMe} /> : (
                      <Link
                        href={`/play?bot=${r!.botId}&league=1`}
                        className="ml-auto hidden items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs text-muted transition-colors hover:border-accent/50 hover:text-accent group-hover:flex"
                      >
                        <Swords size={12} /> Play
                      </Link>
                    ))}
                  </span>
                  <span className="hidden text-right text-sm tabular text-muted sm:block">{me ? Math.round(ratings.bots.r) : row.rating}</span>
                  <span className="text-center text-sm tabular text-muted">{row.played}</span>
                  <span className="text-center text-sm tabular text-muted">{row.won}</span>
                  <span className="text-center text-sm tabular text-muted">{row.drawn}</span>
                  <span className="text-center text-sm tabular text-muted">{row.lost}</span>
                  <span className={`text-right text-base font-semibold tabular ${me ? "text-accent" : ""}`}>{row.points}</span>
                </motion.li>
              );
            })}
          </ol>
          <p className="border-t border-line px-4 py-2.5 text-[11px] text-faint">
            Your rivals play each other through the week, so the table moves even when you don&apos;t.
          </p>
        </Card>

        <div className="stagger space-y-5">
          {next ? <NextGame rival={next} division={state.division} /> : <AllPlayed place={myPlace} />}

          <Card className="p-5">
            <h2 className="font-semibold">Your fixtures</h2>
            <ol className="mt-3 space-y-1">
              {rivals.map((r) => {
                const res = results.get(r.index);
                return (
                  <li key={r.index} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5 text-sm">
                    <span className="w-4 text-xs tabular text-faint">{r.index + 1}</span>
                    <BotAvatar bot={getBot(r.botId)} size={24} />
                    <span className="min-w-0 flex-1 truncate">{r.name}</span>
                    <span className="text-[11px] text-faint">{r.yourColor === "w" ? "White" : "Black"}</span>
                    {res ? (
                      <ResultChip result={res} />
                    ) : (
                      <Link href={`/play?bot=${r.botId}&league=1`} className="rounded-md px-2 py-0.5 text-xs text-accent hover:bg-accent/10">
                        Play
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Win <b className="text-text">3</b> · draw <b className="text-text">1</b> · loss 0. Rated, {LEAGUE_TC.label}, one game against each rival.
            </p>
          </Card>

          <TrophyCabinet trophies={state.trophies} />
          {profile?.username && (
            <Link href={`/u/${profile.username}`} className="block text-center text-sm text-muted transition-colors hover:text-accent">
              See your public profile →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── pieces ───────────────────────── */

function ResultChip({ result }: { result: "win" | "draw" | "loss" }) {
  return (
    <span
      className={`ml-auto grid h-6 w-6 shrink-0 place-items-center rounded-md text-[11px] font-bold ${
        result === "win" ? "bg-success/15 text-success" : result === "loss" ? "bg-danger/15 text-danger" : "bg-surface-3 text-muted"
      }`}
    >
      {result === "win" ? "W" : result === "loss" ? "L" : "D"}
    </span>
  );
}

function AllPlayed({ place }: { place: number }) {
  return (
    <Card className="relative overflow-hidden p-5">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-accent">Week done</p>
      <p className="mt-2 font-semibold">You&apos;ve played all {RIVALS} rivals.</p>
      <p className="mt-1 text-sm text-muted">
        You&apos;re {ordinal(place)} for now. Your rivals finish their games by Sunday night; the new week starts Monday.
      </p>
    </Card>
  );
}

function NextGame({ rival, division }: { rival: Rival; division: number }) {
  const bot = getBot(rival.botId);
  return (
    <Card className="relative overflow-hidden p-5">
      <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-[radial-gradient(closest-side,var(--accent-glow),transparent)] opacity-70" />
      <p className="relative text-xs font-medium uppercase tracking-[0.14em] text-accent">Round {rival.index + 1} · next match</p>
      <div className="relative mt-3 flex items-center gap-3.5">
        <motion.span animate={{ y: [0, -3, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>
          <BotAvatar bot={bot} size={52} />
        </motion.span>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{rival.name}</p>
          <p className="text-sm text-muted">
            <span className="tabular">{rival.rating}</span> · {rival.country} · you play {rival.yourColor === "w" ? "White" : "Black"}
          </p>
        </div>
      </div>
      <Link href={`/play?bot=${rival.botId}&league=1`} className={`${buttonClass("primary", "lg")} relative mt-5 w-full`}>
        <Swords size={17} /> Play {rival.name.split(" ")[0]}
      </Link>
      <p className="relative mt-2 text-center text-[11px] text-faint">{DIVISIONS[division].name} league · {LEAGUE_TC.label} · rated</p>
    </Card>
  );
}

function Ladder({ division, history }: { division: number; history: LeagueState["history"] }) {
  const best = Math.max(division, ...history.map((h) => h.division + (h.move === "up" ? 1 : 0)));
  return (
    <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
      {DIVISIONS.map((d, i) => {
        const current = i === division;
        const reached = i <= best;
        return (
          <div key={d.id} className="flex items-center gap-1.5">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.06, ease: EASE, duration: 0.5 }}
              className={`flex items-center gap-2 whitespace-nowrap rounded-xl border px-3 py-2 text-sm transition-colors ${
                current ? "card border-transparent font-semibold" : reached ? "border-line text-muted" : "border-dashed border-line text-faint"
              }`}
              style={current ? { boxShadow: `0 0 0 1px ${d.color}66, 0 10px 30px -12px ${d.color}` } : undefined}
            >
              {reached ? <DivisionIcon division={i} size={15} /> : <Lock size={13} />}
              {d.name}
            </motion.div>
            {i < DIVISIONS.length - 1 && <span className={`h-px w-4 shrink-0 ${i < best ? "bg-accent/50" : "bg-line"}`} />}
          </div>
        );
      })}
    </div>
  );
}

function LastWeek({ state }: { state: LeagueState }) {
  const last = state.history[0];
  const key = last ? `outpost.league.seen.${last.week}` : "";
  const [show, setShow] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- shown once per finished week, remembered in this browser
    if (key) setShow(!localStorage.getItem(key));
  }, [key]);
  if (!last) return null;
  const close = () => {
    localStorage.setItem(key, "1");
    setShow(false);
  };
  const to = DIVISIONS[state.division].name;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: -10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, height: 0, marginBottom: 0 }}
          transition={{ duration: 0.6, ease: EASE }}
          className="card relative mb-5 overflow-hidden rounded-2xl p-5"
        >
          {last.move === "up" && (
            <motion.div
              className="pointer-events-none absolute -left-10 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,var(--accent-glow),transparent)]"
              animate={{ scale: [0.8, 1.1, 1] }}
              transition={{ duration: 1.4 }}
            />
          )}
          <div className="relative flex items-center gap-4">
            <motion.span
              initial={{ rotate: -30, scale: 0.4 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 220, damping: 12, delay: 0.2 }}
              className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-line bg-surface-2"
            >
              {last.move === "up" ? (
                <ArrowUp className="text-success" />
              ) : last.move === "down" ? (
                <ArrowDown className="text-danger" />
              ) : (
                <DivisionIcon division={state.division} size={22} />
              )}
            </motion.span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{last.move === "up" ? `Promoted to ${to}` : last.move === "down" ? `Moved down to ${to}` : `Staying in ${to}`}</p>
              <p className="text-sm text-muted">
                Last week you finished {ordinal(last.place)} in {DIVISIONS[last.division].name} with {last.points} points.
              </p>
            </div>
            <button onClick={close} className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-surface-2 hover:text-text" aria-label="Dismiss">
              <X size={15} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ───────────────────────── guests ───────────────────────── */

function LeagueGate() {
  return (
    <div className="mx-auto grid min-h-[calc(100dvh-8rem)] max-w-5xl items-center gap-10 p-5 md:grid-cols-2 md:p-10">
      <div className="rise">
        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-accent">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Bot league
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-balance md:text-[42px] md:leading-[1.1]">Climb from Bronze to Champion</h1>
        <p className="mt-4 max-w-md leading-relaxed text-muted">
          Each week you&apos;re in a division with seven rivals, and everyone plays everyone once. Win for points, finish top two to move up, and collect trophies.
          The league needs a free account so your division and trophies are saved.
        </p>
        <div className="mt-7 flex flex-wrap gap-2">
          <Link href="/signup" className={buttonClass("primary", "lg")}>
            <Sparkles size={16} /> Create a free account
          </Link>
          <Link href="/login?next=/leagues" className={buttonClass("ghost", "lg")}>
            I have one
          </Link>
        </div>
      </div>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: EASE, delay: 0.15 }}
        className="relative"
        aria-hidden
      >
        <div className="card select-none space-y-1 rounded-3xl p-4 [filter:blur(1.2px)]">
          {["Sana", "Bruno", "You", "Lena", "Omar", "Ivo"].map((n, i) => (
            <div key={n} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${n === "You" ? "bg-accent/10" : ""}`}>
              <span className={`w-5 text-sm font-semibold ${i < 3 ? "text-success" : "text-muted"}`}>{i + 1}</span>
              <span className="h-7 w-7 rounded-lg" style={{ background: `hsl(${i * 60 + 20} 55% 50%)` }} />
              <span className="flex-1 text-sm">{n}</span>
              <span className="text-sm font-semibold tabular">{[14, 12, 10, 9, 6, 4][i]}</span>
            </div>
          ))}
        </div>
        <div className="absolute inset-0 grid place-items-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl border border-accent/30 bg-bg/80 text-accent shadow-[0_0_50px_-8px_var(--accent-glow)] backdrop-blur">
            <Lock size={22} />
          </span>
        </div>
      </motion.div>
    </div>
  );
}
