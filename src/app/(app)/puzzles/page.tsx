import type { Metadata } from "next";
import { Suspense } from "react";
import { PuzzlesClient } from "./PuzzlesClient";

export const metadata: Metadata = { title: "Puzzles" };

export default function PuzzlesPage() {
  return (
    <Suspense>
      <PuzzlesClient />
    </Suspense>
  );
}
