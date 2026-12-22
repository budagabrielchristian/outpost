import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { AdminDashboard, type Overview } from "./AdminDashboard";

export const metadata: Metadata = { title: "Admin" };

async function AdminContent() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/admin");
  if (!viewer.admin) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_overview");

  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <PageHeader eyebrow="Admin" title="Platform overview" subtitle="Everyone on Outpost, how active they are, and how each coach's group is doing. Read-only." />
      {error || !data ? (
        <Card className="p-6 text-sm text-danger">Couldn&apos;t load the overview. {error?.message}</Card>
      ) : (
        <AdminDashboard data={data as Overview} />
      )}
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-6 p-5 md:p-10">
          <div className="h-16 w-72 rounded-xl bg-surface" />
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-24 rounded-xl bg-surface" />
            ))}
          </div>
          <div className="h-64 rounded-xl bg-surface" />
        </div>
      }
    >
      <AdminContent />
    </Suspense>
  );
}
