import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase/server";
import { AuthShell } from "../AuthShell";
import { ResetForm } from "../PasswordForms";

export const metadata: Metadata = { title: "Choose a new password" };

async function Gate() {
  // The emailed link signs the person in first (see /auth/callback); without it there is nothing to reset.
  if (!(await getViewer())) redirect("/forgot-password");
  return <ResetForm />;
}

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Choose a new password" subtitle="At least 8 characters.">
      <Suspense fallback={<div className="skeleton h-56 rounded-xl" />}>
        <Gate />
      </Suspense>
    </AuthShell>
  );
}
