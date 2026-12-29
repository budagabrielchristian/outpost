import type { Metadata } from "next";
import { Suspense } from "react";
import { OpeningsClient } from "./OpeningsClient";

export const metadata: Metadata = { title: "Openings" };

export default function OpeningsPage() {
  return (
    <Suspense>
      <OpeningsClient />
    </Suspense>
  );
}
