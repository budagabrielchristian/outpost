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
    <p className="h-5 text-sm text-muted">
      {part ?? ""}
      {part && name ? "," : ""}
    </p>
  );
}
