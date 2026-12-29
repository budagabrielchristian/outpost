"use client";

import { useActionState, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button, Input } from "@/components/ui";
import type { FormState } from "@/app/(auth)/actions";
import { joinCoach, updateName } from "./actions";
import { keepForm } from "@/lib/keep-form";

function Feedback({ state }: { state: FormState }) {
  if (!state) return null;
  return <p className={`mt-2 text-sm ${state.error ? "text-danger" : "text-success"}`}>{state.error ?? state.message}</p>;
}

export function NameForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateName, undefined);
  return (
    <form action={action} onSubmit={keepForm(action)}>
      <div className="flex gap-2">
        <Input name="name" defaultValue={name} maxLength={40} required aria-label="Display name" />
        <Button type="submit" disabled={pending}>
          Save
        </Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function JoinCoachForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(joinCoach, undefined);
  return (
    <form action={action} onSubmit={keepForm(action)}>
      <div className="flex gap-2">
        <Input
          name="code"
          placeholder="e.g. 7F3A9C"
          maxLength={12}
          className="font-mono uppercase tracking-[0.2em] placeholder:tracking-normal"
          aria-label="Invite code"
          required
        />
        <Button type="submit" variant="primary" disabled={pending}>
          Join
        </Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      }}
      className="group flex items-center gap-3 rounded-lg border border-dashed border-line-strong bg-surface-2 px-4 py-3 transition-colors hover:border-accent"
    >
      <span className="font-mono text-xl font-semibold tracking-[0.3em] text-accent">{code}</span>
      {copied ? <Check size={16} className="text-success" /> : <Copy size={16} className="text-muted group-hover:text-text" />}
    </button>
  );
}
