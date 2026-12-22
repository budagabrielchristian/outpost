"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "@/lib/data/session";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** What both people in a lesson see on the shared board. */
export type BoardState = {
  fen: string;
  last: [string, string] | null;
  orientation: "white" | "black";
  /** Who may move pieces. The coach can always change everything else. */
  control: "coach" | "student";
  /** The plan position on the board, if any. */
  positionId: string | null;
  /** Show the played/best arrows for that position. */
  reveal: boolean;
  /** Earlier positions, for Undo. */
  trail: string[];
  /** A lesson game in progress (live_games id). */
  game: string | null;
  /** A bot game the student plays inside the lesson, with the coach watching. */
  botGame: LessonBotGame | null;
};

export type LessonBotGame = {
  /** The game's id: the student's saved game and the row the coach watches. */
  id: string;
  botId: string;
  /** The student's color. */
  color: "w" | "b";
  /** A time control id from the Play page. */
  tc: string;
  /** Start position; null for the normal start. */
  fen: string | null;
};

export const EMPTY_BOARD: BoardState = {
  fen: START_FEN,
  last: null,
  orientation: "white",
  control: "coach",
  positionId: null,
  reveal: false,
  trail: [],
  game: null,
  botGame: null,
};

/**
 * The lesson's shared board: live for both people (realtime, with a polling backup), saved
 * through lesson_board_set, which only lets the student move while the coach has handed them the board.
 */
export function useLessonBoard(lessonId: string) {
  const { supabase, userId } = useSession();
  const [state, setStateRaw] = useState<BoardState>(EMPTY_BOARD);
  const stateRef = useRef(state);
  const setState = useCallback((s: BoardState) => {
    stateRef.current = s;
    setStateRaw(s);
  }, []);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const version = useRef(0);
  const writing = useRef<Promise<unknown>>(Promise.resolve());
  const pendingWrites = useRef(0);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("lesson_boards").select("state, v").eq("lesson_id", lessonId).maybeSingle();
    setReady(true);
    // Don't let an older copy from the server undo a change that is still being saved.
    if (pendingWrites.current > 0) return;
    if (data) {
      version.current = data.v as number;
      setState({ ...EMPTY_BOARD, ...(data.state as Partial<BoardState>) });
    }
  }, [supabase, lessonId, setState]);

  useEffect(() => {
    if (!supabase || !userId) return;
    let stopped = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let live = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch, then realtime updates
    void load();
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (stopped) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`lesson-board-${lessonId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "lesson_boards", filter: `lesson_id=eq.${lessonId}` }, (payload) => {
          const row = payload.new as { state?: BoardState; v?: number } | null;
          if (!row?.state || typeof row.v !== "number" || row.v <= version.current || pendingWrites.current > 0) return;
          version.current = row.v;
          setState({ ...EMPTY_BOARD, ...row.state });
        })
        .subscribe((status) => {
          live = status === "SUBSCRIBED";
          if (live) void load();
        });
    })();
    let ticks = 0;
    const poll = setInterval(() => {
      ticks++;
      if (document.visibilityState === "visible" && (!live || ticks % 4 === 0)) void load();
    }, 2000);
    const refresh = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      stopped = true;
      clearInterval(poll);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [supabase, userId, lessonId, load, setState]);

  /** Change the board for both people. Writes go one at a time, each on top of the last. */
  const update = useCallback(
    (fn: (s: BoardState) => BoardState) => {
      if (!supabase) return;
      const next = fn(stateRef.current);
      setState(next);
      pendingWrites.current++;
      writing.current = writing.current.then(async () => {
        const { data, error: e } = await supabase.rpc("lesson_board_set", { lesson: lessonId, state: next, base_v: version.current });
        pendingWrites.current--;
        if (e) {
          setError(e.message === "The board changed" ? null : e.message);
          await load(); // take the server's board
          return;
        }
        setError(null);
        version.current = data as number;
      });
    },
    [supabase, lessonId, load, setState],
  );

  return { state, ready, update, error };
}
