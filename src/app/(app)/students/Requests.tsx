"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Avatar } from "@/components/shell/Sidebar";
import { Button, Card } from "@/components/ui";
import type { FormState } from "@/app/(auth)/actions";
import type { CoachRequest } from "@/lib/coaches";
import { answerRequest } from "../coaches/actions";
import { keepForm } from "@/lib/keep-form";

/** Players asking to train with this coach. */
export function Requests({ list }: { list: CoachRequest[] }) {
  return (
    <Card className="mb-6">
      <h2 className="border-b border-line px-5 py-4 font-semibold">{list.length === 1 ? "One player wants" : `${list.length} players want`} to train with you</h2>
      <ul className="divide-y divide-line">
        {list.map((r) => (
          <Request key={r.id} r={r} />
        ))}
      </ul>
    </Card>
  );
}

function Request({ r }: { r: CoachRequest }) {
  const [state, action, pending] = useActionState<FormState, FormData>(answerRequest, undefined);
  return (
    <li className="px-5 py-5">
      <div className="flex items-center gap-3">
        <Avatar name={r.display_name} src={r.avatar_url} />
        <div className="min-w-0">
          <p className="font-semibold">{r.display_name}</p>
          <p className="text-sm text-muted">
            Rated {r.rating} against the bots.{" "}
            {r.username && (
              <Link href={`/u/${r.username}`} className="text-accent hover:underline">
                Profile
              </Link>
            )}
          </p>
        </div>
      </div>
      <p className="mt-3 max-w-2xl whitespace-pre-line border-l-2 border-accent pl-3 text-sm">{r.message}</p>
      <form action={action} onSubmit={keepForm(action)} className="mt-4 max-w-2xl">
        <input type="hidden" name="id" value={r.id} />
        <label htmlFor={`reply-${r.id}`} className="text-sm font-medium">
          Your reply (optional)
        </label>
        <textarea
          id={`reply-${r.id}`}
          name="reply"
          rows={2}
          maxLength={600}
          className="mt-1.5 w-full resize-y border border-line-strong bg-bg p-3 text-sm focus:border-accent focus:outline-none"
        />
        <p className="mt-1 text-xs text-muted">Say when the first lesson could be. The player reads this on their Find a coach page.</p>
        <div className="mt-3 flex gap-2">
          <Button type="submit" name="answer" value="accept" variant="primary" size="sm" disabled={pending}>
            Accept
          </Button>
          <Button type="submit" name="answer" value="decline" size="sm" disabled={pending}>
            Decline
          </Button>
        </div>
        {state?.error && <p className="mt-2 text-sm text-danger">{state.error}</p>}
      </form>
    </li>
  );
}
