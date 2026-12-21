import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveGameClient } from "./LiveGameClient";

export const metadata: Metadata = { title: "Live game" };

async function Game({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LiveGameClient id={id} />;
}

export default function LiveGamePage(props: PageProps<"/live/[id]">) {
  return (
    <Suspense>
      <Game params={props.params} />
    </Suspense>
  );
}
