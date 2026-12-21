import type { Metadata } from "next";
import { LeaguesClient } from "./LeaguesClient";

export const metadata: Metadata = { title: "League" };

export default function LeaguesPage() {
  return <LeaguesClient />;
}
