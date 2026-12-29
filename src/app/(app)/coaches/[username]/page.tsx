import type { Metadata } from "next";
import { cache, Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Avatar } from "@/components/shell/Sidebar";
import { buttonClass } from "@/components/ui";
import { findCoaches, myRequests } from "@/lib/coaches";
import { getViewer } from "@/lib/supabase/server";
import { AskForm } from "./AskForm";

const load = cache(async (username: string) => (await findCoaches()).find((c) => c.username === username.toLowerCase()) ?? null);

export async function generateMetadata({ params }: PageProps<"/coaches/[username]">): Promise<Metadata> {
  const c = await load((await params).username);
  return c ? { title: `${c.display_name}, chess coach`, description: c.headline } : { title: "Coach not found" };
}

/** What the visitor can do here depends on who they are. */
async function Contact({ username, name }: { username: string; name: string }) {
  const viewer = await getViewer();
  if (!viewer)
    return (
      <>
        <p className="text-sm text-muted">You need a free account to write to a coach, so they can see how you play before they answer.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/signup" className={buttonClass("primary")}>
            Create a free account
          </Link>
          <Link href={`/login?next=/coaches/${username}`} className={buttonClass("ghost")}>
            Sign in
          </Link>
        </div>
      </>
    );
  const { profile } = viewer;
  if (profile.username === username)
    return (
      <>
        <p className="text-sm text-muted">This is your page, as players see it. Requests arrive on your Students page.</p>
        <Link href="/account#coach-page" className={`${buttonClass("secondary")} mt-4`}>
          Edit your page
        </Link>
      </>
    );
  if (profile.role === "coach") return <p className="text-sm text-muted">Coach accounts can&apos;t ask for coaching.</p>;
  const open = (await myRequests()).find((r) => r.coach_username === username && r.status === "open");
  if (open)
    return (
      <>
        <p className="font-semibold">Your message is with {name}</p>
        <p className="mt-2 whitespace-pre-line border-l-2 border-accent pl-3 text-sm text-muted">{open.message}</p>
        <Link href="/coaches" className={`${buttonClass("secondary")} mt-4`}>
          See your requests
        </Link>
      </>
    );
  if (profile.coach_id)
    return (
      <p className="text-sm text-muted">
        You already have a coach. To change, leave them first on your{" "}
        <Link href="/account" className="font-semibold text-accent hover:underline">
          Account page
        </Link>
        .
      </p>
    );
  return <AskForm coach={username} name={name} />;
}

async function CoachPage({ params }: { params: Promise<{ username: string }> }) {
  const c = await load((await params).username);
  if (!c) notFound();
  const first = c.display_name.split(" ")[0];
  return (
    <>
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
        <Avatar name={c.display_name} src={c.avatar_url} size={120} />
        <div className="min-w-0">
          <h1 className="text-[52px] break-words md:text-[96px]">{c.display_name}</h1>
          <p className="mt-3 max-w-2xl text-lg">{c.headline}</p>
        </div>
      </div>
      <div className="mt-10 grid gap-10 border-t border-line pt-8 md:grid-cols-[1fr_360px] md:items-start">
        <div>
          <p className="max-w-[65ch] whitespace-pre-line leading-relaxed">{c.about}</p>
          <dl className="mt-8 grid gap-5 sm:grid-cols-2">
            {c.languages && (
              <div>
                <dt className="text-sm text-muted">Teaches in</dt>
                <dd className="mt-0.5 font-semibold">{c.languages}</dd>
              </div>
            )}
            {c.price && (
              <div>
                <dt className="text-sm text-muted">Price</dt>
                <dd className="mt-0.5 font-semibold">{c.price}</dd>
              </div>
            )}
          </dl>
        </div>
        <section className="border border-line bg-surface p-5">
          <h2 className="mb-3 text-lg font-bold">Train with {first}</h2>
          <Suspense fallback={<div className="skeleton h-32" aria-busy />}>
            <Contact username={c.username} name={first} />
          </Suspense>
        </section>
      </div>
    </>
  );
}

export default function Page(props: PageProps<"/coaches/[username]">) {
  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <Link href="/coaches" className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
        <ArrowLeft size={15} /> All coaches
      </Link>
      <Suspense fallback={<div className="skeleton h-72" aria-busy />}>
        <CoachPage params={props.params} />
      </Suspense>
    </div>
  );
}
