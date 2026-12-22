"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { isPlayingNow, type BotLiveGame } from "@/lib/bot-live";
import { useSession } from "@/lib/data/session";

type Row = Pick<BotLiveGame, "status" | "updated_at" | "bot_name">;

/** Whether a student is playing a bot right now (checked every 15s). */
function usePlayingNow(studentId: string) {
  const { supabase } = useSession();
  const [row, setRow] = useState<Row | null>(null);
  useEffect(() => {
    if (!supabase) return;
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await supabase.from("bot_live_games").select("status, updated_at, bot_name").eq("user_id", studentId).maybeSingle();
      if (!stopped) setRow(data as Row | null);
    };
    void check();
    const t = setInterval(check, 15_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", check);
    };
  }, [supabase, studentId]);
  return isPlayingNow(row) ? row : null;
}

function LiveDot() {
  return (
    <span className="relative h-1.5 w-1.5 rounded-full bg-accent">
      <span className="absolute inset-0 animate-ping rounded-full bg-accent" />
    </span>
  );
}

/** Button on a student's page: "Watch live" while they play, otherwise a quiet link to the watch page. */
export function WatchLiveButton({ studentId }: { studentId: string }) {
  const playing = usePlayingNow(studentId);
  return (
    <Link href={`/students/${studentId}/watch`} className={buttonClass(playing ? "primary" : "secondary")} title={playing ? `Playing ${playing.bot_name} now` : "Their next bot game shows up live"}>
      {playing ? <LiveDot /> : <Eye size={16} />} {playing ? `Watch live · vs ${playing.bot_name}` : "Watch games"}
    </Link>
  );
}

/** Small badge in the students list, only while that student is playing. */
export function PlayingNowBadge({ studentId }: { studentId: string }) {
  const playing = usePlayingNow(studentId);
  if (!playing) return null;
  return (
    <Link
      href={`/students/${studentId}/watch`}
      className="inline-flex items-center gap-1.5 rounded-md bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent transition-colors hover:bg-accent/25"
    >
      <LiveDot /> Playing now · watch
    </Link>
  );
}
