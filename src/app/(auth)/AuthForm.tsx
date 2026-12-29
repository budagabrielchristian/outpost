"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button, Input, Label } from "@/components/ui";
import { signIn, signUp, type FormState } from "./actions";
import { keepForm } from "@/lib/keep-form";

export function AuthForm({ mode, next, coach }: { mode: "login" | "signup"; next?: string; coach?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(mode === "login" ? signIn : signUp, undefined);

  if (state?.message) {
    return (
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-center">
        <h2 className="text-lg font-semibold">Check your inbox</h2>
        <p className="mt-2 text-sm text-muted">{state.message}</p>
      </motion.div>
    );
  }

  return (
    <form action={action} onSubmit={keepForm(action)} className="flex flex-col gap-4">
      {next && <input type="hidden" name="next" value={next} />}
      {coach && <input type="hidden" name="as" value="coach" />}
      {mode === "signup" && (
        <div>
          <Label htmlFor="name">Name</Label>
          <Input id="name" name="name" autoComplete="name" placeholder={coach ? "How your students will see you" : "How your coach will see you"} required maxLength={40} />
        </div>
      )}
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <div className="flex items-baseline justify-between">
          <Label htmlFor="password">Password</Label>
          {mode === "login" && (
            <Link href="/forgot-password" className="text-xs text-muted hover:text-accent">
              Forgot password?
            </Link>
          )}
        </div>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          minLength={mode === "signup" ? 8 : undefined}
          required
        />
      </div>

      <AnimatePresence>
        {state?.error && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="text-sm text-danger"
          >
            {state.error}
          </motion.p>
        )}
      </AnimatePresence>

      <Button type="submit" variant="primary" size="lg" disabled={pending} className="mt-1">
        {pending ? "One moment…" : mode === "login" ? "Sign in" : "Create account"}
      </Button>

      {mode === "signup" && (
        <p className="text-center text-xs leading-relaxed text-faint">
          By creating an account you agree to the{" "}
          <Link href="/terms" className="text-muted underline-offset-2 hover:underline">
            terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-muted underline-offset-2 hover:underline">
            privacy policy
          </Link>
          .
        </p>
      )}

      <p className="text-center text-sm text-muted">
        {mode === "login" ? (
          <>
            New here?{" "}
            <Link href="/signup" className="font-medium text-accent hover:underline">
              Create an account
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-accent hover:underline">
              Sign in
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
