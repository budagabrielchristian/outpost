import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { BotWatch } from "./BotWatch";

export const metadata: Metadata = { title: "Watching" };

async function Watch({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=/students/${id}/watch`);
  if (viewer.profile.role !== "coach") redirect("/");
  const supabase = await createClient();
  const { data: student } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url, rating")
    .eq("id", id)
    .eq("coach_id", viewer.profile.id)
    .maybeSingle();
  if (!student) notFound();
  return <BotWatch studentId={student.id} name={student.display_name} avatar={student.avatar_url} rating={student.rating} />;
}

export default function WatchPage(props: PageProps<"/students/[id]/watch">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl p-5 md:p-8"><div className="h-[60vh] animate-pulse rounded-2xl bg-surface" /></div>}>
      <Watch params={props.params} />
    </Suspense>
  );
}
