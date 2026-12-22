import type { Metadata } from "next";
import { AuthShell } from "../AuthShell";
import { ForgotForm } from "../PasswordForms";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Forgot your password?" subtitle="We'll email you a link to choose a new one.">
      <ForgotForm />
    </AuthShell>
  );
}
