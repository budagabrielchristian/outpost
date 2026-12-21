import type { Metadata } from "next";
import { LiveLobby } from "./LiveLobby";

export const metadata: Metadata = { title: "Live" };

export default function LivePage() {
  return <LiveLobby />;
}
