import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, BookOpen, Microscope, Puzzle, Swords, Users } from "lucide-react";
import { getViewer } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { StaticBoard } from "@/components/board/StaticBoard";
import { buttonClass, Card, IconTile } from "@/components/ui";
import { Greeting } from "@/components/Greeting";
import { HomeDashboard } from "@/components/home/HomeDashboard";
import { GuestPanel } from "@/components/guest/GuestPanel";

// The Opera Game (Morphy, 1858), after 15...Nxd7: 16.Qb8+! Nxb8 17.Rd8#
const FEATURED_FEN = "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16";

export default function Home() {
  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <header className="rise mb-10 md:mb-12">
        <Suspense fallback={<HomeHeading name={null} />}>
          <ViewerHeading />
        </Suspense>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted md:text-base">
          Your training base: play the bots, drill your openings, sharpen your tactics, and review every game with your coach.
        </p>
      </header>

      <div className="stagger grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        {/* Featured: analysis board */}
        <Card className="group relative overflow-hidden">
          {/* Warm light pooling behind the board */}
          <div className="pointer-events-none absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full bg-[radial-gradient(closest-side,var(--accent-soft),transparent)] opacity-80 transition-opacity duration-700 group-hover:opacity-100" />
          <div className="relative grid gap-8 p-6 sm:grid-cols-[minmax(0,280px)_1fr] sm:items-center md:p-9">
            <div className="pointer-events-none mx-auto w-full max-w-[280px] rounded-md shadow-[0_30px_60px_-24px_rgb(0_0_0/0.75)] transition-transform duration-700 ease-out-expo group-hover:-translate-y-1 group-hover:rotate-[-0.6deg]">
              <StaticBoard fen={FEATURED_FEN} lastMove={["f6", "d7"]} />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-accent/20 bg-accent-soft px-2 py-1 text-[11px] font-medium uppercase tracking-[0.1em] text-accent">
                <Microscope size={12} /> Analysis board
              </span>
              <h2 className="mt-4 text-2xl font-semibold tracking-[-0.025em]">Find the finish</h2>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
                Morphy, Paris 1858. White mates in two. Set up positions, explore lines, or paste a PGN straight from Lichess.
              </p>
              <Link href={`/analysis?fen=${encodeURIComponent(FEATURED_FEN)}`} className={`${buttonClass("primary")} group/btn mt-6`}>
                Open board <ArrowRight size={16} className="transition-transform duration-300 group-hover/btn:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </Card>

        <div className="stagger grid gap-4 md:grid-cols-3 xl:grid-cols-1">
          <FeatureCard
            href="/play"
            icon={<Swords size={18} />}
            title="Play the bots"
            text="Characters from 400 to 2800, each with their own style."
          />
          <FeatureCard
            href="/puzzles"
            icon={<Puzzle size={18} />}
            title="Puzzles"
            text="Rated tactics by theme, with streaks to keep you sharp."
          />
          <FeatureCard
            href="/openings"
            icon={<BookOpen size={18} />}
            title="Openings"
            text="Explore theory and drill your repertoire with spaced repetition."
          />
        </div>
      </div>

      <HomeDashboard />
      <GuestPanel />

      <Suspense fallback={null}>
        <ViewerCards />
      </Suspense>

      {!isSupabaseConfigured && (
        <p className="mt-8 text-center text-xs text-faint">
          Guest mode: accounts aren’t connected yet. Add your Supabase keys to <code className="font-mono">.env.local</code> to turn them on.
        </p>
      )}
    </div>
  );
}

function HomeHeading({ name }: { name: string | null }) {
  return (
    <>
      <Greeting name={name} />
      <h1 className="mt-2 text-4xl font-semibold leading-[1.05] tracking-[-0.035em] md:text-[52px]">
        {name ?? "Welcome to Outpost"}
        <span className="text-accent">.</span>
      </h1>
    </>
  );
}

async function ViewerHeading() {
  const viewer = await getViewer();
  return <HomeHeading name={viewer?.profile.display_name.split(" ")[0] ?? null} />;
}

async function ViewerCards() {
  const viewer = await getViewer();
  return (
    <>
      {viewer?.profile.role === "coach" && (
        <Card className="rise delay-4 mt-4 flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="flex items-center gap-4">
            <IconTile active>
              <Users size={18} />
            </IconTile>
            <div>
              <h2 className="font-semibold">Your students</h2>
              <p className="text-sm text-muted">Share your invite code and follow their progress.</p>
            </div>
          </div>
          <Link href="/students" className={buttonClass("secondary")}>
            Manage students <ArrowRight size={16} />
          </Link>
        </Card>
      )}

      {!viewer && isSupabaseConfigured && (
        <Card className="rise delay-4 mt-4 flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="font-semibold">Train with your coach</h2>
            <p className="text-sm text-muted">Create an account to save your progress and join your coach.</p>
          </div>
          <div className="flex gap-2">
            <Link href="/login" className={buttonClass("ghost")}>
              Sign in
            </Link>
            <Link href="/signup" className={buttonClass("primary")}>
              Create account
            </Link>
          </div>
        </Card>
      )}

    </>
  );
}

function FeatureCard({ href, icon, title, text }: { href: string; icon: React.ReactNode; title: string; text: string }) {
  return (
    <Link href={href} className="group block rounded-2xl">
      <Card interactive className="flex h-full items-center gap-4 p-5 md:flex-col md:items-start xl:flex-row xl:items-center">
        <IconTile className="group-hover:border-accent/30 group-hover:bg-accent-soft group-hover:text-accent group-hover:shadow-[0_0_24px_-6px_var(--accent-glow)]">
          {icon}
        </IconTile>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-medium">{title}</h3>
          </div>
          <p className="mt-0.5 text-sm text-muted">{text}</p>
        </div>
        <ArrowRight size={16} className="shrink-0 text-faint transition-[transform,color] duration-300 ease-out-expo md:hidden xl:block group-hover:translate-x-1 group-hover:text-accent" />
      </Card>
    </Link>
  );
}
