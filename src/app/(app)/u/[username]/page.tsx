import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { Card } from "@/components/ui";
import { Avatar } from "@/components/shell/Sidebar";
import { DIVISIONS, type Trophy, type WeekResult } from "@/lib/league-shared";
import { Showcase, type PublicShowcase } from "@/components/profile/Showcase";
import { DivisionIcon, TrophyCabinet } from "@/components/league/Trophies";

type PublicProfile = {
  username: string;
  display_name: string;
  role: "student" | "coach";
  bio: string | null;
  avatar_url: string | null;
  joined: string;
  rating: number | null;
  rating_rd: number | null;
  puzzle_rating: number | null;
  games: number;
  wins: number;
  puzzles_solved: number | null;
  division: number | null;
  trophies: Trophy[];
  league_history: WeekResult[];
};

async function load(username: string): Promise<PublicProfile | null> {
  if (!isSupabaseConfigured || !/^[a-z0-9_]{3,20}$/i.test(username)) return null;
  await connection(); // a signed-in session reads the clock, so this can't be prerendered
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_profile", { handle: username });
  return (data as PublicProfile | null) ?? null;
}

type SharedGame = PublicShowcase["games"][number] & { fen: string | null; moves: string };

/** Pinned games and the prettiest one. Null until migration 0014 has been run. */
async function loadShowcase(username: string): Promise<PublicShowcase | null> {
  if (!isSupabaseConfigured || !/^[a-z0-9_]{3,20}$/i.test(username)) return null;
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_showcase", { handle: username });
  const s = data as (Omit<PublicShowcase, "games"> & { games: SharedGame[] }) | null;
  if (!s) return null;
  return {
    pretty: s.pretty,
    openings: s.openings.filter((o) => typeof o === "string"),
    games: s.games.map(({ fen, moves, ...g }) => ({ ...g, pgn: fen ? `[SetUp "1"]\n[FEN "${fen}"]\n\n${moves}` : moves })),
  };
}

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  const { username } = await params;
  const p = await load(username);
  if (!p) return { title: "Player not found" };
  return {
    title: `${p.display_name} (@${p.username})`,
    description: p.bio ?? `${p.display_name} trains chess on Boardside.`,
  };
}

const month = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

async function ProfileContent({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const [p, shared] = await Promise.all([load(username), loadShowcase(username)]);
  if (!p) notFound();

  const division = p.division ?? 0;
  const div = DIVISIONS[division];
  const best = Math.max(division, ...p.league_history.map((h) => h.division + (h.move === "up" ? 1 : 0)));
  const provisional = (p.rating_rd ?? 350) > 110;
  const stats = [
    { label: "Bot rating", value: p.rating != null ? `${p.rating}${provisional ? "?" : ""}` : "–" },
    { label: "Puzzle rating", value: p.puzzle_rating ?? "–" },
    { label: "Games", value: p.games },
    { label: "Wins", value: p.wins },
    { label: "Puzzles solved", value: p.puzzles_solved ?? 0 },
  ];

  return (
    <div className="mx-auto max-w-4xl p-5 md:p-10">
      <div className="relative overflow-hidden rounded-3xl border border-line p-6 md:p-8">
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <Avatar name={p.display_name} src={p.avatar_url} size={96} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[44px]">{p.display_name}</h1>
              {p.role === "coach" && (
                <span className="rounded-md border border-accent/30 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">Coach</span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-muted">
              @{p.username} · Joined {month(p.joined)}
            </p>
            {p.bio && <p className="mt-3 max-w-xl whitespace-pre-line leading-relaxed text-text/90 text-pretty">{p.bio}</p>}
          </div>
          <div className="card flex items-center gap-3 self-start rounded-2xl px-4 py-3">
            <DivisionIcon division={division} size={26} />
            <div>
              <p className="text-xs text-muted">League</p>
              <p className="font-semibold">{div.name}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <p className="display text-4xl tabular">{s.value}</p>
            <p className="mt-0.5 text-xs text-muted">{s.label}</p>
          </Card>
        ))}
      </div>

      <Showcase username={p.username} shared={shared} />

      <div className="mt-8 grid gap-6 md:grid-cols-[minmax(0,1fr)_300px] md:items-start">
        <TrophyCabinet trophies={p.trophies} title="Trophy cabinet" />
        <Card className="p-5">
          <h2 className="font-semibold">League history</h2>
          <p className="mt-0.5 text-xs text-muted">Highest division: {DIVISIONS[Math.min(best, DIVISIONS.length - 1)].name}</p>
          {p.league_history.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No finished weeks yet.</p>
          ) : (
            <ul className="mt-3 space-y-1.5">
              {p.league_history.slice(0, 8).map((h) => (
                <li key={h.week} className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm">
                  <DivisionIcon division={h.division} size={15} />
                  <span className="flex-1 text-muted">{h.week.replace("-W", " · week ")}</span>
                  <span className="tabular">{h.place}.</span>
                  {h.move === "up" ? <ArrowUp size={14} className="text-success" /> : h.move === "down" ? <ArrowDown size={14} className="text-danger" /> : <Minus size={14} className="text-faint" />}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <p className="mt-10 text-center text-sm text-faint">
        Trains on <Link href="/" className="text-muted hover:text-accent">Boardside</Link>
      </p>
    </div>
  );
}

export default function PublicProfilePage(props: PageProps<"/u/[username]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl space-y-6 p-5 md:p-10">
          <div className="skeleton h-44 rounded-3xl" />
          <div className="skeleton h-24 rounded-2xl" />
        </div>
      }
    >
      <ProfileContent params={props.params} />
    </Suspense>
  );
}
