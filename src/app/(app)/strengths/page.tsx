import type { Metadata } from "next";
import { StrengthsClient } from "./StrengthsClient";

export const metadata: Metadata = { title: "Strengths" };

export default function StrengthsPage() {
  return <StrengthsClient />;
}
