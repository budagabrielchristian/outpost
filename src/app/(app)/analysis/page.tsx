import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountOnly } from "@/components/guest/AccountGate";
import { AnalysisBoard } from "./AnalysisBoard";

export const metadata: Metadata = { title: "Analysis" };

export default function AnalysisPage() {
  return (
    <Suspense>
      <AccountOnly title="Analyse with a free account" text="Set up any position or load a game, and see what Stockfish would play.">
        <AnalysisBoard />
      </AccountOnly>
    </Suspense>
  );
}
