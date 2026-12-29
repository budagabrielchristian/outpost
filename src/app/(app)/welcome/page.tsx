import type { Metadata } from "next";
import { Suspense } from "react";
import { WelcomeFlow } from "./WelcomeFlow";

export const metadata: Metadata = { title: "Welcome" };

export default function WelcomePage() {
  return (
    <Suspense fallback={<div className="fixed inset-0 z-[60] bg-bg" />}>
      <WelcomeFlow />
    </Suspense>
  );
}
