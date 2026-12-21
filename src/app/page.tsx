import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, BookOpen, Microscope, Puzzle, Swords, Users } from "lucide-react";
import { getViewer } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { StaticBoard } from "@/components/board/StaticBoard";
import { buttonClass, Card } from "@/components/ui";
import { Greeting } from "@/components/Greeting";
import { HomeDashboard } from "@/components/home/HomeDashboard";

// The Opera Game (Morphy, 1858), after 15...Nxd7: 16.Qb8+! Nxb8 17.Rd8#
const FEATURED_FEN = "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16";

export default function Home() {
  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <header className="mb-10">
        <Suspense fallback={<HomeHeading name={null} />}>
          <ViewerHeading />
        </Suspense>
        <p className="mt-2 max-w-xl text-[15px] text-muted">
          Your training base: play the bots, drill your openings, sharpen your tactics, and review every game with your coach.
        </p>
      </header>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        {/* Featured: analysis board */}
        <Card className="group overflow-hidden">
          <div className="grid gap-8 p-6 sm:grid-cols-[minmax(0,260px)_1fr] sm:items-center md:p-8">
            <div className="pointer-events-none mx-auto w-full max-w-[260px] transition-transform duration-500 group-hover:scale-[1.02]">
              <StaticBoard fen={FEATURED_FEN} lastMove={["f6", "d7"]} />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">
                <Microscope size={13} /> Analysis board
              </span>
              <h2 className="mt-3 text-xl font-semibold tracking-tight">Find the finish</h2>
              <p className="mt-1.5 text-sm text-muted">
                Morphy, Paris 1858. White mates in two. Set up positions, explore lines, or paste a PGN straight from Lichess.
              </p>
              <Link href={`/analysis?fen=${encodeURIComponent(FEATURED_FEN)}`} className={`${buttonClass("primary")} mt-5`}>
                Open board <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </Card>

        <div className="grid gap-5 md:grid-cols-3 xl:grid-cols-1">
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
      <h1 className="mt-1 text-3xl font-semibold tracking-tight md:text-4xl">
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
        <Card className="mt-5 flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="flex items-center gap-4">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-accent-soft text-accent">
              <Users size={18} />
            </span>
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
        <Card className="mt-5 flex flex-wrap items-center justify-between gap-4 p-6">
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
    <Link href={href} className="group">
      <Card className="flex h-full items-center gap-4 p-5 transition-colors group-hover:border-line-strong md:flex-col md:items-start xl:flex-row xl:items-center">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted transition-colors group-hover:bg-accent-soft group-hover:text-accent">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-medium">{title}</h3>
          </div>
          <p className="mt-0.5 text-sm text-muted">{text}</p>
        </div>
        <ArrowRight size={16} className="shrink-0 text-faint transition-transform md:hidden xl:block group-hover:translate-x-0.5 group-hover:text-text" />
      </Card>
    </Link>
  );
}
