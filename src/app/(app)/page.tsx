import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { requestsForMe } from "@/lib/coaches";
import { getViewer } from "@/lib/supabase/server";
import { Greeting } from "@/components/Greeting";
import { HomeDashboard } from "@/components/home/HomeDashboard";

/** Home for signed-in players. Guests get the landing page at this address (see proxy.ts). */
export default function Home() {
  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <Suspense fallback={<Heading name={null} />}>
        <ViewerHeading />
      </Suspense>
      <HomeDashboard />
      <Suspense fallback={null}>
        <CoachLink />
      </Suspense>
    </div>
  );
}

function Heading({ name }: { name: string | null }) {
  return (
    <header className="mb-8">
      <Greeting name={name} />
      <h1 className="text-[56px] md:text-[88px]">{name ?? "Boardside"}</h1>
    </header>
  );
}

async function ViewerHeading() {
  const viewer = await getViewer();
  return <Heading name={viewer?.profile.display_name.split(" ")[0] ?? null} />;
}

async function CoachLink() {
  const viewer = await getViewer();
  if (viewer?.profile.role !== "coach") return null;
  const waiting = (await requestsForMe()).length;
  return (
    <Link href="/students" className="card card-hover mt-6 flex items-center justify-between gap-4 p-6">
      <span>
        <span className="block font-semibold">Your students</span>
        <span className="text-sm text-muted">{waiting ? `${waiting} ${waiting === 1 ? "player wants" : "players want"} to train with you.` : "Lessons, homework and what each one needs to work on."}</span>
      </span>
      <ArrowRight size={18} className="shrink-0" />
    </Link>
  );
}
