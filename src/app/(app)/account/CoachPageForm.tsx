"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, Card, Input, Label } from "@/components/ui";
import type { FormState } from "@/app/(auth)/actions";
import { saveCoachPage } from "../coaches/actions";
import { keepForm } from "@/lib/keep-form";

export type CoachPageRow = { listed: boolean; headline: string; about: string; languages: string; price: string };

/** A coach writes their public page here and switches it on or off. */
export function CoachPageForm({ page, username }: { page: CoachPageRow | null; username: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveCoachPage, undefined);
  return (
    <Card className="scroll-mt-20 p-6" id="coach-page">
      <h2 className="font-semibold">Your page on Find a coach</h2>
      <p className="mt-1 text-sm text-muted">
        Off until you switch it on. Players write to you through Boardside: your email is never shown, and requests arrive on your Students page.
      </p>
      <form
        action={action}
        onSubmit={keepForm(action)}
        className="mt-5 space-y-4"
      >
        <div>
          <Label htmlFor="cp-headline">Headline</Label>
          <Input id="cp-headline" name="headline" defaultValue={page?.headline} maxLength={90} />
          <p className="mt-1 text-xs text-muted">Who you teach, in one line. For example: juniors and beginners up to 1400.</p>
        </div>
        <div>
          <Label htmlFor="cp-about">About your lessons</Label>
          <textarea
            id="cp-about"
            name="about"
            defaultValue={page?.about}
            rows={6}
            maxLength={1200}
            className="w-full resize-y border border-line-strong bg-surface p-3 text-sm focus:border-accent focus:outline-none"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="cp-languages">Languages</Label>
            <Input id="cp-languages" name="languages" defaultValue={page?.languages} maxLength={80} />
          </div>
          <div>
            <Label htmlFor="cp-price">Price (optional)</Label>
            <Input id="cp-price" name="price" defaultValue={page?.price} maxLength={60} />
          </div>
        </div>
        <label className="flex items-center gap-3 text-sm font-medium">
          <input type="checkbox" name="listed" defaultChecked={page?.listed} className="h-5 w-5 accent-(--accent)" />
          Show my page to everyone
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? "Saving…" : "Save page"}
          </Button>
          {page?.listed && username && (
            <Link href={`/coaches/${username}`} className="text-sm font-medium text-accent hover:underline">
              See your page
            </Link>
          )}
        </div>
        {state && <p className={`text-sm ${state.error ? "text-danger" : "text-success"}`}>{state.error ?? state.message}</p>}
      </form>
    </Card>
  );
}
