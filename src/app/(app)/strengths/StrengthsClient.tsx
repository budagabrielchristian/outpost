"use client";

import { GuestPanel } from "@/components/guest/GuestPanel";
import { StrengthsReport } from "@/components/strengths/StrengthsReport";
import { PageHeader } from "@/components/ui";
import { useStrengths } from "@/lib/data/useStrengths";

const n = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

export function StrengthsClient() {
  const { data, onlineGames, ready } = useStrengths();
  const from = [n(data.games, "game"), n(data.puzzles, "puzzle")].join(" and ");
  return (
    <div className="mx-auto max-w-6xl p-5 md:p-10">
      <PageHeader
        title="Strengths"
        subtitle={ready ? `Based on ${from}${onlineGames ? `, including ${onlineGames} from your linked accounts` : ""}. ${n(data.reviewed, "game")} reviewed.` : "Reading your games and puzzles."}
      />
      {ready ? (
        <StrengthsReport data={data} />
      ) : (
        <div className="space-y-6" aria-busy>
          <div className="skeleton h-64" />
          <div className="skeleton h-40" />
        </div>
      )}
      {ready && (
        <div className="mt-14">
          <GuestPanel />
        </div>
      )}
    </div>
  );
}
