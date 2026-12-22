"use client";

import { useSyncExternalStore } from "react";

function partOfDay() {
  const h = new Date().getHours();
  if (h < 5) return "Good evening";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

const noop = () => () => {};

/** Time-of-day greeting from the visitor's own clock (empty on the server). */
export function Greeting({ name }: { name?: string | null }) {
  const part = useSyncExternalStore(noop, partOfDay, () => null);
  return (
    <p className="flex h-5 items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
      <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_10px_var(--accent-glow)]" />
      {part ?? ""}
      {part && name ? "," : ""}
    </p>
  );
}
