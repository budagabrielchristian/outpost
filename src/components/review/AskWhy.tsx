"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Markdown } from "@/components/Markdown";
import { buttonClass } from "@/components/ui";
import { MAX_QUESTION, movesMentioned, type AskBody, type AskLine } from "@/lib/ask";
import { useMyCoach } from "@/lib/my-coach";
import { Avatar } from "@/components/shell/Sidebar";
import { useSession } from "@/lib/data/session";
import { getEngine, lineScore } from "@/lib/engine/engine";
import type { MoveClass, ReviewSummary } from "@/lib/engine/review";

type Asked = { id: string; ply: number; question: string; answer: string; mine: boolean };

type Props = {
  /** The saved game, when there is one. */
  gameId?: string;
  startFen: string;
  sans: string[];
  /** Positions before and after the move on the board. */
  before: string;
  after: string;
  ply: number;
  /** The move as UCI. */
  played: string;
  san: string;
  byPlayer: boolean;
  cls: MoveClass;
  player: "w" | "b";
  review: ReviewSummary;
};

const WRONG = new Set<MoveClass>(["inaccuracy", "mistake", "miss", "blunder"]);

function suggestions({ cls, san, byPlayer }: Props) {
  if (WRONG.has(cls)) return byPlayer ? [`Why is ${san} wrong?`, "What should I have looked for?"] : [`Why is ${san} wrong?`, "How could I punish it?"];
  if (cls === "book") return [`What is the idea of ${san}?`, "What's the plan from here?"];
  return byPlayer ? [`Why is ${san} good?`, "What's the plan from here?"] : [`What does ${san} threaten?`, "What's the plan from here?"];
}

/** A short engine line, or null when the search was interrupted. */
async function line(fen: string): Promise<AskLine | null> {
  const { lines } = await getEngine("analysis").search(fen, { depth: 18, movetime: 900 });
  return lines[0]?.pv.length ? { uci: lines[0].pv.slice(0, 8), score: lineScore(lines[0]) } : null;
}

async function lineAfter(fen: string, uci: string): Promise<AskLine | null> {
  const { Chess } = await import("chess.js");
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
  if (c.isGameOver()) return { uci: [uci], score: c.isCheckmate() ? (c.turn() === "w" ? -9999 : 9999) : 0 };
  const l = await line(c.fen());
  return l && { uci: [uci, ...l.uci].slice(0, 8), score: l.score };
}

/** Ask anything about the move on the board. Answers use fresh engine lines; the player's coach sees both. */
export function AskWhy(props: Props) {
  const { gameId, ply, before, after, review } = props;
  const { supabase, userId, profile } = useSession();
  const { coach } = useMyCoach();
  const [asked, setAsked] = useState<Asked[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<{ ply: number; question: string } | null>(null);
  const [error, setError] = useState<{ ply: number; text: string } | null>(null);
  const end = useRef<HTMLDivElement>(null);

  // Earlier questions about this game: the player's own, or a student's when their coach is looking.
  useEffect(() => {
    if (!supabase || !userId || !gameId) return;
    let live = true;
    void supabase
      .from("move_questions")
      .select("id, user_id, ply, question, answer")
      .eq("game_id", gameId)
      .order("created_at")
      .then(({ data }) => {
        if (!live || !data) return;
        const saved = data.map((q) => ({ id: q.id as string, ply: q.ply as number, question: q.question as string, answer: q.answer as string, mine: q.user_id === userId }));
        setAsked((now) => [...saved, ...now.filter((a) => a.id.startsWith("new-"))]);
      });
    return () => {
      live = false;
    };
  }, [supabase, userId, gameId]);

  const here = asked.filter((a) => a.ply === ply);
  const student = profile?.role === "student";

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const at = ply;
    setBusy({ ply: at, question: q });
    setError(null);
    setText("");
    try {
      // One engine: the searches run one after the other.
      const best = await line(before);
      const reply = after === before ? null : await line(after);
      const ideas: AskLine[] = [];
      for (const u of movesMentioned(q, before, props.played)) {
        const l = await lineAfter(before, u);
        if (l) ideas.push(l);
      }
      const body: AskBody = {
        gameId,
        startFen: props.startFen,
        sans: props.sans.slice(0, at),
        ply: at,
        player: props.player,
        evalBefore: review.evals[at - 1],
        evalAfter: review.evals[at],
        best,
        reply,
        ideas,
        question: q,
      };
      const res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        setError({ ply: at, text: data.error ?? "Something went wrong. Try again." });
        setText(q);
      } else {
        const answer = data.answer;
        setAsked((a) => [...a, { id: `new-${Date.now()}`, ply: at, question: q, answer, mine: true }]);
        requestAnimationFrame(() => end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
      }
    } catch {
      setError({ ply: at, text: "Couldn't reach the server. Try again." });
      setText(q);
    } finally {
      setBusy(null);
    }
  }

  if (userId === undefined) return null;
  if (!userId)
    return (
      <p className="shrink-0 border-b border-line px-4 py-3 text-sm text-muted">
        Want to know why?{" "}
        <Link href="/signup" className="font-semibold text-accent hover:underline">
          Create a free account
        </Link>{" "}
        and ask about any move.{gameId ? " This game comes with you." : ""}
      </p>
    );

  const waiting = busy?.ply === ply ? busy : null;
  return (
    <div className="shrink-0 border-b border-line px-4 py-3">
      {(here.length > 0 || waiting) && (
        <div className="mb-3 max-h-72 space-y-4 overflow-y-auto" aria-live="polite">
          {here.map((a) => (
            <div key={a.id}>
              <p className="border-l-2 border-accent pl-3 text-sm font-semibold">
                {!a.mine && <span className="block text-xs font-medium text-muted">Your student asked</span>}
                {a.question}
              </p>
              <div className="mt-2 pl-3.5">
                {a.mine && (
                  <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold">
                    <Avatar name={coach.name} src={coach.picture} size={24} /> {coach.name}
                  </p>
                )}
                <Markdown text={a.answer} />
              </div>
            </div>
          ))}
          {waiting && (
            <div>
              <p className="border-l-2 border-accent pl-3 text-sm font-semibold">{waiting.question}</p>
              <p className="mt-2 pl-3.5 text-sm text-muted">Checking the lines…</p>
            </div>
          )}
          <div ref={end} />
        </div>
      )}
      {!here.length && !waiting && (
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {suggestions(props).map((s) => (
            <button key={s} onClick={() => void ask(s)} disabled={!!busy} className="btn btn-secondary px-2.5 py-1.5 text-left text-[13px] disabled:opacity-50">
              {s}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(text);
        }}
        className="flex gap-2"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MAX_QUESTION}
          aria-label={`Ask about ${props.san}`}
          placeholder={here.length ? "Ask a follow-up" : `Ask about ${props.san}`}
          className="h-10 min-w-0 flex-1 border border-line-strong bg-surface px-3 text-sm placeholder:text-muted focus:border-accent focus:outline-none"
        />
        <button type="submit" disabled={!text.trim() || !!busy} aria-label="Ask" className={`${buttonClass("primary")} w-10 !px-0`}>
          <ArrowRight size={16} />
        </button>
      </form>
      {error?.ply === ply && <p className="mt-2 text-sm text-danger">{error.text}</p>}
      <p className="mt-2 text-xs text-muted">
        Moves and threats are checked by the engine. The wording is by AI and can still be off.
        {student && (profile?.coach_id ? " Your coach sees your questions and the answers." : " If you join a coach, they will see your questions and the answers.")}
      </p>
    </div>
  );
}
