"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReviewSummary } from "@/lib/engine/review";

/** Visitors get one full game review without an account. It runs in their browser and stays here so they can reopen it. */
export type FreeReview = { pgn: string; player: "w" | "b"; review: ReviewSummary };

const KEY = "outpost.freeReview";

/** `free` is undefined until this browser has been checked, and null while the free review is still available. */
export function useFreeReview() {
  const [free, setFree] = useState<FreeReview | null | undefined>(undefined);
  useEffect(() => {
    let saved: FreeReview | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as FreeReview | null;
    } catch {
      /* unreadable: treat as unused */
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading this browser's storage
    setFree(saved?.pgn ? saved : null);
  }, []);
  const use = useCallback((r: FreeReview) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(r));
    } catch {
      /* storage full */
    }
    setFree(r);
  }, []);
  return [free, use] as const;
}
