import type { Metadata } from "next";
import { Suspense } from "react";
import { TodayClient, TodayLoading } from "./TodayClient";

export const metadata: Metadata = { title: "Five minutes a day" };

export default function TodayPage() {
  // The day is the visitor's own, so this part only renders in their browser.
  return (
    <Suspense fallback={<TodayLoading />}>
      <TodayClient />
    </Suspense>
  );
}
