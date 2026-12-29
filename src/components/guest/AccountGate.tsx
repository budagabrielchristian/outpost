import Link from "next/link";
import { Button, buttonClass } from "@/components/ui";

/** Shown to visitors who have used their free game review: what a free account adds. */
export function AccountGate({ gameSaved, onReopen }: { gameSaved?: boolean; onReopen?: () => void }) {
  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <h1 className="max-w-3xl text-[52px] md:text-[84px]">Keep reviewing with a free account</h1>
      <p className="mt-6 max-w-lg leading-relaxed text-muted">
        You&apos;ve used the review that comes without one. An account is free: review your games, ask why a move was wrong, and train on the mistakes you
        actually make.
      </p>
      {gameSaved && <p className="mt-4 max-w-lg font-medium">This game is kept in your browser and moves to your account when you sign up.</p>}
      <div className="mt-7 flex flex-wrap gap-2">
        <Link href="/signup" className={buttonClass("primary", "lg")}>
          Create a free account
        </Link>
        {onReopen && (
          <Button size="lg" onClick={onReopen}>
            Open your free review
          </Button>
        )}
        <Link href="/login?next=/review" className={buttonClass("ghost", "lg")}>
          Sign in
        </Link>
      </div>
    </div>
  );
}
