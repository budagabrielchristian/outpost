import type { Metadata } from "next";
import { Suspense } from "react";
import { LessonClient, LessonLoading } from "./LessonClient";

export const metadata: Metadata = { title: "Lesson" };

export default function LessonPage() {
  return (
    <Suspense fallback={<LessonLoading />}>
      <LessonClient />
    </Suspense>
  );
}
