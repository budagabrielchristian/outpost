"use client";

import { useSynced } from "@/lib/data/synced";

/** null = never started. stage "game" = placement puzzles done, the placement game is next. */
export type Onboarding = { done: boolean; skipped?: boolean; stage?: "game"; at: string } | null;

export function useOnboarding() {
  return useSynced<Onboarding>("onboarding", null);
}

/** Rating bands for explaining where a number sits. */
export const BANDS = [
  { from: 0, label: "New to chess" },
  { from: 800, label: "Beginner" },
  { from: 1200, label: "Casual player" },
  { from: 1500, label: "Club player" },
  { from: 1800, label: "Advanced" },
  { from: 2000, label: "Expert" },
  { from: 2200, label: "Master" },
];

export const bandFor = (r: number) => [...BANDS].reverse().find((b) => r >= b.from)!.label;
