import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountOnly } from "@/components/guest/AccountGate";
import { ReviewClient } from "./ReviewClient";

export const metadata: Metadata = { title: "Game review" };

export default function ReviewPage() {
  return (
    <Suspense>
      <AccountOnly
        title="Review your games with a free account"
        text="Stockfish checks every move, and you can ask why any of them was wrong. Games you already played in this browser move to your account when you sign up."
      >
        <ReviewClient />
      </AccountOnly>
    </Suspense>
  );
}
