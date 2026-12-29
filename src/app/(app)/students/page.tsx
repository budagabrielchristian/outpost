import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import { createClient, getViewer, type Profile } from "@/lib/supabase/server";
import { Button, Card, PageHeader, buttonClass } from "@/components/ui";
import { Avatar } from "@/components/shell/Sidebar";
import { PlayingNowBadge } from "@/components/play/WatchLive";
import { CopyCode } from "../account/forms";
import { removeStudent } from "../account/actions";
import { requestsForMe } from "@/lib/coaches";
import { Requests } from "./Requests";
import { AssignForm } from "./AssignForm";

export const metadata: Metadata = { title: "Students" };

async function StudentsContent() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/students");
  if (viewer.profile.role !== "coach") redirect("/");

  const supabase = await createClient();
  const [{ data }, requests] = await Promise.all([
    supabase.from("profiles").select("*").eq("coach_id", viewer.profile.id).order("display_name"),
    requestsForMe(),
  ]);
  const students = (data ?? []) as Profile[];

  return (
    <div className="mx-auto max-w-4xl p-5 md:p-10">
      <PageHeader
       
        title="Students"
        subtitle={`${students.length} ${students.length === 1 ? "student" : "students"} in your group`}
      >
        {viewer.profile.invite_code && <CopyCode code={viewer.profile.invite_code} />}
      </PageHeader>

      {requests.length > 0 && <Requests list={requests} />}

      {students.length === 0 ? (
        <Card className="grid place-items-center px-6 py-16 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-accent-soft text-accent">
            <Users size={22} />
          </span>
          <h2 className="mt-4 font-semibold">No students yet</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Share your invite code. Students create an account, open{" "}
            <Link href="/account" className="text-accent hover:underline">
              Account
            </Link>
            , and enter it.
          </p>
        </Card>
      ) : (
        <Card className="divide-y divide-line">
          <div className="grid grid-cols-[1fr_6rem_8rem_auto] px-5 py-3 text-xs font-medium text-faint">
            <span>Student</span>
            <span className="text-right">Rating</span>
            <span className="text-right">Joined</span>
            <span />
          </div>
          {students.map((s) => (
            <div key={s.id} className="grid grid-cols-[1fr_6rem_8rem_auto] items-center px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <Link href={`/students/${s.id}`} className="flex min-w-0 items-center gap-3 hover:text-accent">
                  <Avatar name={s.display_name} src={s.avatar_url} />
                  <span className="truncate font-medium">{s.display_name}</span>
                </Link>
                <PlayingNowBadge studentId={s.id} />
              </div>
              <span className="text-right text-sm tabular">{s.rating}</span>
              <span className="text-right text-sm text-muted tabular">
                {new Date(s.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
              </span>
              <div className="flex items-center justify-end gap-1">
                <Link href={`/students/${s.id}?lesson=1`} className={buttonClass("secondary", "sm")}>
                  Start lesson
                </Link>
                <form action={removeStudent}>
                  <input type="hidden" name="student" value={s.id} />
                  <Button type="submit" variant="ghost" size="sm">
                    Remove
                  </Button>
                </form>
              </div>
            </div>
          ))}
        </Card>
      )}
      {students.length > 0 && (
        <Card className="mt-6 p-5">
          <h2 className="font-semibold">Assign to several students</h2>
          <p className="mb-4 mt-0.5 text-sm text-muted">Open a student for their progress, games and individual assignments.</p>
          <AssignForm students={students.map((s) => ({ id: s.id, name: s.display_name }))} />
        </Card>
      )}
    </div>
  );
}

export default function StudentsPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-64 max-w-4xl animate-pulse p-5 md:p-10"><div className="h-full rounded-xl bg-surface" /></div>}>
      <StudentsContent />
    </Suspense>
  );
}
