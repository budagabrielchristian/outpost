import type { Metadata } from "next";
import { Suspense } from "react";
import { AnalysisBoard } from "./AnalysisBoard";

export const metadata: Metadata = { title: "Analysis" };

export default function AnalysisPage() {
  return (
    <Suspense>
      <AnalysisBoard />
    </Suspense>
  );
}
