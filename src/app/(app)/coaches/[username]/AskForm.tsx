"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui";
import type { FormState } from "@/app/(auth)/actions";
import { askCoach } from "../actions";
import { keepForm } from "@/lib/keep-form";

export function AskForm({ coach, name }: { coach: string; name: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(askCoach, undefined);
  const [text, setText] = useState("");
  return (
    <form action={action} onSubmit={keepForm(action)}>
      <input type="hidden" name="coach" value={coach} />
      <label htmlFor="ask-coach" className="text-sm font-medium">
        What do you want to work on?
      </label>
      <textarea
        id="ask-coach"
        name="message"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        maxLength={600}
        required
        className="mt-2 w-full resize-y border border-line-strong bg-bg p-3 text-sm focus:border-accent focus:outline-none"
      />
      {state?.error && <p className="mt-1 text-sm text-danger">{state.error}</p>}
      <p className="mt-2 text-xs text-muted">
        {name} sees your name, username, rating and this message. If {name} accepts, they also see your games, training and questions. Leave out phone numbers and addresses.
      </p>
      <Button type="submit" variant="primary" className="mt-4 w-full" disabled={pending || text.trim().length < 10}>
        {pending ? "Sending…" : `Send to ${name}`}
      </Button>
    </form>
  );
}
