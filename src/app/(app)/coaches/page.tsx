import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Avatar } from "@/components/shell/Sidebar";
import { Button, buttonClass } from "@/components/ui";
import { findCoaches, myRequests } from "@/lib/coaches";
import { getViewer } from "@/lib/supabase/server";
import { withdrawRequest } from "./actions";

export const metadata: Metadata = {
  title: "Find a coach",
  description: "Chess coaches who teach on Boardside. Write to one and train together between lessons.",
};

const date = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

async function Requests() {
  const viewer = await getViewer();
  if (viewer?.profile.role !== "student") return null;
  const requests = await myRequests();
  if (!requests.length) return null;
  return (
    <section className="mb-12 border border-line bg-surface">
      <h2 className="border-b border-line px-5 py-4 font-semibold">Your requests</h2>
      <ul className="divide-y divide-line">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 text-sm">
            <div className="min-w-0">
              <p className="font-semibold">
                {r.status === "open" ? `Waiting for ${r.coach_name}` : r.status === "accepted" ? `${r.coach_name} is your coach` : `${r.coach_name} can't take you on right now`}
              </p>
              {r.reply && <p className="mt-1 max-w-xl whitespace-pre-line text-muted">{r.reply}</p>}
              <p className="mt-1 text-xs text-muted">
                {r.answered_at ? `Answered ${date(r.answered_at)}` : `Sent ${date(r.created_at)}`}
              </p>
            </div>
            {r.status === "open" && (
              <form action={withdrawRequest}>
                <input type="hidden" name="id" value={r.id} />
                <Button type="submit" size="sm" variant="ghost">
                  Withdraw
                </Button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Coaches() {
  const [coaches, viewer] = await Promise.all([findCoaches(), getViewer()]);
  const coach = viewer?.profile.role === "coach";
  return (
    <>
      {coaches.length === 0 ? (
        <div className="border-t border-line py-10">
          <h2 className="text-xl font-bold">No coaches are taking students right now</h2>
          <p className="mt-2 max-w-lg text-muted">New ones appear here as they join. Until then your daily session and game reviews tell you what to train.</p>
          <Link href="/today" className={`${buttonClass("primary")} mt-5`}>
            Do today&apos;s five minutes
          </Link>
        </div>
      ) : (
        <ul className="border-t border-line">
          {coaches.map((c) => (
            <li key={c.username} className="border-b border-line">
              <Link href={`/coaches/${c.username}`} className="group flex flex-col gap-5 py-7 transition-colors hover:bg-surface sm:flex-row sm:items-center sm:px-4">
                <Avatar name={c.display_name} src={c.avatar_url} size={72} />
                <span className="min-w-0 flex-1">
                  <span className="display block text-4xl transition-colors group-hover:text-accent md:text-5xl">{c.display_name}</span>
                  <span className="mt-2 block max-w-xl">{c.headline}</span>
                  <span className="mt-1 block text-sm text-muted">{[c.languages, c.price].filter(Boolean).join(". ")}</span>
                </span>
                <ArrowRight size={22} className="hidden shrink-0 sm:block" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-10 text-sm text-muted">
        {coach ? (
          <>
            Want to be on this page?{" "}
            <Link href="/account#coach-page" className="font-semibold text-accent hover:underline">
              Switch your coach page on
            </Link>
          </>
        ) : (
          <>
            Do you teach chess?{" "}
            <Link href="/signup?as=coach" className="font-semibold text-accent hover:underline">
              Sign up as a coach
            </Link>
          </>
        )}
      </p>
    </>
  );
}

export default function CoachesPage() {
  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <h1 className="text-[56px] md:text-[104px]">Find a coach</h1>
      <p className="mt-5 mb-10 max-w-xl text-lg text-muted">
        A coach sees your games, your mistakes and the questions you ask, so the lesson starts where you need it.
      </p>
      <Suspense fallback={null}>
        <Requests />
      </Suspense>
      <Suspense fallback={<div className="skeleton h-40" aria-busy />}>
        <Coaches />
      </Suspense>
    </div>
  );
}
