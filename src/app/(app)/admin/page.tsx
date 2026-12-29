import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { Button, Card, PageHeader } from "@/components/ui";
import { AdminDashboard, type Overview } from "./AdminDashboard";
import { approveCoach } from "./actions";

export const metadata: Metadata = { title: "Admin" };

async function AdminContent() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/admin");
  if (!viewer.admin) notFound();

  const supabase = await createClient();
  const [{ data, error }, { data: requests }] = await Promise.all([
    supabase.rpc("admin_overview"),
    supabase.rpc("coach_requests"), // Empty until 0012_coach_requests.sql has been run.
  ]);
  const waiting = (requests ?? []) as { id: string; display_name: string; email: string }[];

  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <PageHeader title="Platform overview" subtitle="Everyone on Boardside, how active they are, and how each coach's group is doing." />
      {waiting.length > 0 && (
        <Card className="mb-8 p-6">
          <h2 className="font-semibold">Waiting for a coach account</h2>
          <ul className="mt-3 divide-y divide-line">
            {waiting.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="min-w-0 text-sm">
                  <span className="block font-medium">{r.display_name}</span>
                  <span className="text-muted">{r.email}</span>
                </span>
                <form action={approveCoach}>
                  <input type="hidden" name="id" value={r.id} />
                  <Button type="submit" size="sm">
                    Make coach
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      )}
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
