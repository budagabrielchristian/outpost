import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase/server";
import { AuthShell } from "../AuthShell";
import { AuthForm } from "../AuthForm";

export const metadata: Metadata = { title: "Create account" };

async function RedirectIfSignedIn() {
  if (await getViewer()) redirect("/");
  return null;
}

export default function SignupPage() {
  return (
    <AuthShell title="Create your account" subtitle="Then join your coach with their invite code.">
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <AuthForm mode="signup" />
    </AuthShell>
  );
}
