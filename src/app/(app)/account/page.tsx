import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getViewer } from "@/lib/supabase/server";
import { Button, Card, PageHeader } from "@/components/ui";
import { Avatar } from "@/components/shell/Sidebar";
import { signOut } from "@/app/(auth)/actions";
import { leaveCoach, regenerateInviteCode } from "./actions";
import { CopyCode, JoinCoachForm } from "./forms";
import { ProfileEditor } from "./ProfileEditor";
import { CoachPageForm, type CoachPageRow } from "./CoachPageForm";
import { MyCoachCard } from "./MyCoachCard";
import { DeleteAccount } from "./DeleteAccount";
import { LinkedAccounts } from "@/components/online/LinkedAccounts";

export const metadata: Metadata = { title: "Account" };

async function AccountContent() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/account");
  const { profile } = viewer;

  let coachName: string | null = null;
  let coachAvatar: string | null = null;
  if (profile.coach_id) {
    const supabase = await createClient();
    const { data } = await supabase.from("profiles").select("display_name, avatar_url").eq("id", profile.coach_id).single();
    coachName = data?.display_name ?? null;
    coachAvatar = (data?.avatar_url as string | null) ?? null;
  }

  let coachPage: CoachPageRow | null = null;
  if (profile.role === "coach") {
    const supabase = await createClient();
    const { data } = await supabase.from("coach_pages").select("listed, headline, about, languages, price").eq("coach_id", profile.id).maybeSingle();
    coachPage = data as CoachPageRow | null;
  }

  return (
    <div className="mx-auto max-w-2xl p-5 md:p-10">
      <PageHeader title="Account" subtitle={viewer.email}>
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="sm">
            Sign out
          </Button>
        </form>
      </PageHeader>

      <div className="space-y-5">
        <Card className="p-6">
          <ProfileEditor
            name={profile.display_name}
            username={profile.username ?? ""}
            bio={profile.bio ?? ""}
            avatar={profile.avatar_url}
            role={profile.role}
            rating={profile.rating}
          />
        </Card>

        <MyCoachCard ownPicture={viewer.admin} />

        <LinkedAccounts />

        {profile.role === "coach" && <CoachPageForm page={coachPage} username={profile.username} />}

        {profile.role === "coach" ? (
          <Card className="p-6">
            <h2 className="font-semibold">Your invite code</h2>
            <p className="mt-1 text-sm text-muted">
              Students enter this code on their account page to join you. Make a new one if a code gets shared too widely.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              {profile.invite_code && <CopyCode code={profile.invite_code} />}
              <form action={regenerateInviteCode}>
                <Button type="submit" variant="ghost" size="sm">
                  New code
                </Button>
              </form>
            </div>
          </Card>
        ) : (
          <Card className="p-6">
            <h2 className="font-semibold">Your coach</h2>
            {coachName ? (
              <div className="mt-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Avatar name={coachName} src={coachAvatar} />
                  <span className="font-medium">{coachName}</span>
                </div>
                <form action={leaveCoach}>
                  <Button type="submit" variant="ghost" size="sm">
                    Leave
                  </Button>
                </form>
              </div>
            ) : (
              <>
                <p className="mt-1 mb-4 text-sm text-muted">Ask your coach for their invite code, then enter it here.</p>
                <JoinCoachForm />
                <p className="mt-4 text-sm text-muted">
                  No coach yet?{" "}
                  <Link href="/coaches" className="font-semibold text-accent hover:underline">
                    Find one
                  </Link>
                </p>
              </>
            )}
          </Card>
        )}

        <DeleteAccount role={profile.role} />
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-64 max-w-2xl animate-pulse p-5 md:p-10"><div className="h-full rounded-xl bg-surface" /></div>}>
      <AccountContent />
    </Suspense>
  );
}
