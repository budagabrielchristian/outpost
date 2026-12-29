"use client";

import { StrengthsReport } from "@/components/strengths/StrengthsReport";
import { useStrengthsFrom } from "@/lib/data/useStrengths";
import type { LinkedAccounts } from "@/lib/online";
import type { GameInput, ThemeStats } from "@/lib/strengths";

/** The same report the student sees, without the training links. */
export function StudentStrengths(props: { games: GameInput[]; themes?: ThemeStats; puzzles: number; rating?: number; linked?: LinkedAccounts }) {
  const { data, ready } = useStrengthsFrom(props);
  return ready ? <StrengthsReport data={data} own={false} /> : <div className="skeleton h-64" aria-busy />;
}
