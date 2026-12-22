"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button, buttonClass } from "@/components/ui";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="grid min-h-[calc(100dvh-8rem)] place-items-center p-5 text-center">
      <div className="rise max-w-sm">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-line bg-surface-2 text-accent">
          <TriangleAlert size={24} />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-[-0.02em]">Something went wrong</h1>
        <p className="mt-2 text-muted">This page hit an error. Your saved progress is safe. Try again, or head home.</p>
        {error.digest && <p className="mt-2 font-mono text-xs text-faint">Error {error.digest}</p>}
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="primary" onClick={reset}>
            <RotateCcw size={15} /> Try again
          </Button>
          <Link href="/" className={buttonClass("ghost")}>
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}
