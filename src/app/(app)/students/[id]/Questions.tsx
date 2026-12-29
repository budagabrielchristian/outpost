"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Markdown } from "@/components/Markdown";
import { Button, Card } from "@/components/ui";

export type StudentQuestion = {
  id: string;
  game_id: string | null;
  ply: number;
  move: string;
  fen: string;
  question: string;
  answer: string;
  created_at: string;
};

const FIRST = 5;

/** What the student asked in game review, newest first. Opening one shows the answer they got. */
export function Questions({ list }: { list: StudentQuestion[] }) {
  const [all, setAll] = useState(false);
  return (
    <Card>
      <div className="border-b border-line px-5 py-4">
        <h2 className="font-semibold">Questions they asked</h2>
        <p className="mt-0.5 text-sm text-muted">From game review, with the AI&apos;s answers. Good places to start a lesson.</p>
      </div>
      <div className="divide-y divide-line">
        {(all ? list : list.slice(0, FIRST)).map((q) => (
          <details key={q.id} className="group">
            <summary className="flex cursor-pointer list-none items-baseline gap-4 px-5 py-3 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
              <span className="w-20 shrink-0 text-sm font-bold tabular">{q.move}</span>
              <span className="min-w-0 flex-1 text-sm">{q.question}</span>
              <span className="shrink-0 text-xs text-muted" suppressHydrationWarning>{new Date(q.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
            </summary>
            <div className="px-5 pb-5 sm:pl-29">
              <Markdown text={q.answer} />
              <Link
                href={q.game_id ? `/review?game=${q.game_id}&ply=${q.ply}` : `/analysis?fen=${encodeURIComponent(q.fen)}`}
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
              >
                {q.game_id ? "Open the game at this move" : "Open the position"} <ArrowRight size={14} />
              </Link>
            </div>
          </details>
        ))}
      </div>
      {!all && list.length > FIRST && (
        <div className="border-t border-line p-3">
          <Button size="sm" variant="ghost" onClick={() => setAll(true)}>
            Show all {list.length}
          </Button>
        </div>
      )}
    </Card>
  );
}
