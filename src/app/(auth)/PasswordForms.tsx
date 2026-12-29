"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button, Input, Label } from "@/components/ui";
import { requestPasswordReset, updatePassword, type FormState } from "./actions";
import { keepForm } from "@/lib/keep-form";

function ErrorLine({ state }: { state: FormState }) {
  return (
    <AnimatePresence>
      {state?.error && (
        <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="text-sm text-danger">
          {state.error}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestPasswordReset, undefined);
  if (state?.message) {
    return (
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-center">
        <h2 className="text-lg font-semibold">Check your inbox</h2>
        <p className="mt-2 text-sm text-muted">{state.message}</p>
        <Link href="/login" className="mt-5 inline-block text-sm font-medium text-accent hover:underline">
          Back to sign in
        </Link>
      </motion.div>
    );
  }
  return (
    <form action={action} onSubmit={keepForm(action)} className="flex flex-col gap-4">
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <ErrorLine state={state} />
      <Button type="submit" variant="primary" size="lg" disabled={pending}>
        {pending ? "One moment…" : "Send reset link"}
      </Button>
      <p className="text-center text-sm text-muted">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function ResetForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(updatePassword, undefined);
  return (
    <form action={action} onSubmit={keepForm(action)} className="flex flex-col gap-4">
      <div>
        <Label htmlFor="password">New password</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <div>
        <Label htmlFor="confirm">Type it again</Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <ErrorLine state={state} />
      <Button type="submit" variant="primary" size="lg" disabled={pending}>
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}
