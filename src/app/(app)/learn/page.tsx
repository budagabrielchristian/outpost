import type { Metadata } from "next";
import { Suspense } from "react";
import { LearnRoad } from "@/components/learn/Road";

export const metadata: Metadata = {
  title: "Learn",
  description: "Short chess lessons on a real board, from the first move to advanced tactics. Your own mistakes become lessons.",
};

export default function LearnPage() {
  return (
    <div className="mx-auto max-w-4xl p-5 md:p-10">
      <h1 className="mb-8 text-[56px] md:text-[88px]">Learn</h1>
      {/* The streak depends on the visitor's own clock. */}
      <Suspense fallback={<div className="skeleton h-64" aria-busy />}>
        <LearnRoad />
      </Suspense>
    </div>
  );
}
