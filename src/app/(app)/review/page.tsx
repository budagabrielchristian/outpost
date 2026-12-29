import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewClient } from "./ReviewClient";

export const metadata: Metadata = { title: "Game review" };

export default function ReviewPage() {
  return (
    <Suspense>
      <ReviewClient />
    </Suspense>
  );
}
