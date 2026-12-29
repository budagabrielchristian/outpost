import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase/server";
import { AuthShell } from "../AuthShell";
import { AuthForm } from "../AuthForm";

export const metadata: Metadata = { title: "Create account" };

async function Signup({ searchParams }: PageProps<"/signup">) {
  if (await getViewer()) redirect("/");
  return <SignupView coach={(await searchParams).as === "coach"} />;
}

function SignupView({ coach }: { coach: boolean }) {
  return coach ? (
    <AuthShell title="Sign up as a coach" subtitle="You start with a normal account. We switch on the coach tools by hand, and until then you can use everything a student can.">
      <AuthForm mode="signup" coach />
    </AuthShell>
  ) : (
    <AuthShell title="Create your account" subtitle="Then join your coach with their invite code, or train on your own.">
      <AuthForm mode="signup" />
    </AuthShell>
  );
}

export default function SignupPage(props: PageProps<"/signup">) {
  return (
    <Suspense fallback={null}>
      <Signup {...props} />
    </Suspense>
  );
}
