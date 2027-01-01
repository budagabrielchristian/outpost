"use client";

import { Chess, DEFAULT_POSITION, type Move, type Square } from "chess.js";
import { useCallback, useMemo, useState } from "react";
import { playSound, type SoundName } from "@/lib/sounds";
import { useSettings } from "@/lib/settings";
import type { BoardMove } from "@/components/board/Board";

export type PlayedMove = {
  san: string;
  from: Square;
  to: Square;
  color: "w" | "b";
  fen: string; // position after the move
  sound: SoundName;
};

type GameState = {
  startFen: string;
  moves: PlayedMove[];
  ply: number; // number of moves applied in the shown position
  headers: Record<string, string>;
};

export function soundForMove(move: Move, after: Chess): SoundName {
  if (after.isCheckmate()) return "end";
  if (after.inCheck()) return "check";
  if (move.promotion) return "promote";
  if (move.flags.includes("k") || move.flags.includes("q")) return "castle";
  if (move.captured) return "capture";
  return "move";
}

export function toPlayed(move: Move, after: Chess): PlayedMove {
  return { san: move.san, from: move.from, to: move.to, color: move.color, fen: after.fen(), sound: soundForMove(move, after) };
}

export type GameEnd = { result: "1-0" | "0-1" | "1/2-1/2"; reason: string };

/** How the game ended (needs the full history for repetition and the 50-move rule). */
export function gameEnd(chess: Chess): GameEnd | null {
  if (chess.isCheckmate()) return { result: chess.turn() === "w" ? "0-1" : "1-0", reason: "checkmate" };
  if (chess.isStalemate()) return { result: "1/2-1/2", reason: "stalemate" };
  if (chess.isInsufficientMaterial()) return { result: "1/2-1/2", reason: "insufficient material" };
  if (chess.isThreefoldRepetition()) return { result: "1/2-1/2", reason: "threefold repetition" };
  if (chess.isDrawByFiftyMoves()) return { result: "1/2-1/2", reason: "50-move rule" };
  return null;
}

export function gameStatus(fen: string): string | null {
  try {
    const c = new Chess(fen);
    if (c.isCheckmate()) return c.turn() === "w" ? "Checkmate. Black wins" : "Checkmate. White wins";
    if (c.isStalemate()) return "Stalemate";
    if (c.isInsufficientMaterial()) return "Draw by insufficient material";
    if (c.isThreefoldRepetition()) return "Draw by repetition";
    if (c.isDraw()) return "Draw";
  } catch {
    return null;
  }
  return null;
}

export function useGame(initialFen: string = DEFAULT_POSITION) {
  const { settings } = useSettings();
  const [state, setState] = useState<GameState>({ startFen: initialFen, moves: [], ply: 0, headers: {} });

  const sound = useCallback(
    (name: SoundName) => {
      if (settings.sound) playSound(name, settings.volume);
    },
    [settings.sound, settings.volume],
  );

  const fen = state.ply === 0 ? state.startFen : state.moves[state.ply - 1].fen;
  const current = state.ply > 0 ? state.moves[state.ply - 1] : null;

  const lastFen = state.moves.length ? state.moves[state.moves.length - 1].fen : state.startFen;

  /** Play a move from the shown position, or (atEnd) from the end of the game. */
  const move = useCallback(
    (m: BoardMove, opts: { atEnd?: boolean; silent?: boolean } = {}): PlayedMove | null => {
      const chess = new Chess(opts.atEnd ? lastFen : fen);
      let result: Move;
      try {
        result = chess.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" });
      } catch {
        sound("illegal");
        return null;
      }
      const played = toPlayed(result, chess);
      setState((s) => {
        if (opts.atEnd) return { ...s, moves: [...s.moves, played], ply: s.moves.length + 1 };
        // Same move as the existing continuation: just step forward and keep the rest.
        if (s.moves[s.ply]?.san === played.san) return { ...s, ply: s.ply + 1 };
        return { ...s, moves: [...s.moves.slice(0, s.ply), played], ply: s.ply + 1 };
      });
      if (!opts.silent) sound(played.sound);
      return played;
    },
    [fen, lastFen, sound],
  );

  /** Remove the last n moves of the game. */
  const takeback = useCallback((n: number) => {
    setState((s) => {
      const moves = s.moves.slice(0, Math.max(0, s.moves.length - n));
      return { ...s, moves, ply: moves.length };
    });
  }, []);

  /** Put these moves after the first `fromPly` moves, in place of what followed. */
  const graft = useCallback((fromPly: number, moves: PlayedMove[], ply: number) => {
    setState((s) => ({ ...s, moves: [...s.moves.slice(0, fromPly), ...moves], ply: fromPly + ply }));
  }, []);

  /** Start over from a position, optionally with PGN headers. */
  const restart = useCallback((startFen: string = DEFAULT_POSITION, headers: Record<string, string> = {}) => {
    setState({ startFen, moves: [], ply: 0, headers });
  }, []);

  const goTo = useCallback(
    (ply: number) => {
      setState((s) => {
        const target = Math.max(0, Math.min(s.moves.length, ply));
        if (target === s.ply) return s;
        if (target === s.ply + 1) sound(s.moves[target - 1].sound === "end" ? "check" : s.moves[target - 1].sound);
        else sound("move");
        return { ...s, ply: target };
      });
    },
    [sound],
  );

  const loadPgn = useCallback((pgn: string): boolean => {
    const chess = new Chess();
    try {
      chess.loadPgn(pgn);
    } catch {
      return false;
    }
    const headers = Object.fromEntries(
      Object.entries(chess.getHeaders()).filter((e): e is [string, string] => typeof e[1] === "string"),
    );
    const startFen = headers.FEN ?? DEFAULT_POSITION;
    const replay = new Chess(startFen);
    const moves = chess.history({ verbose: true }).map((m) => {
      const r = replay.move(m.san);
      return toPlayed(r, replay);
    });
    setState({ startFen, moves, ply: moves.length, headers });
    return true;
  }, []);

  const loadFen = useCallback((newFen: string): boolean => {
    try {
      new Chess(newFen);
    } catch {
      return false;
    }
    setState({ startFen: newFen, moves: [], ply: 0, headers: {} });
    return true;
  }, []);

  const reset = useCallback(() => setState({ startFen: DEFAULT_POSITION, moves: [], ply: 0, headers: {} }), []);

  /** The whole game replayed (for repetition and 50-move checks). */
  const full = useMemo(() => {
    const chess = new Chess(state.startFen);
    for (const m of state.moves) chess.move(m.san);
    return chess;
  }, [state.startFen, state.moves]);
  const end = useMemo(() => gameEnd(full), [full]);

  const pgn = useMemo(() => {
    const chess = new Chess(state.startFen);
    if (state.startFen !== DEFAULT_POSITION) {
      chess.setHeader("SetUp", "1");
      chess.setHeader("FEN", state.startFen);
    }
    for (const [k, v] of Object.entries(state.headers)) if (k !== "FEN" && k !== "SetUp") chess.setHeader(k, v);
    for (const m of state.moves) chess.move(m.san);
    return chess.pgn();
  }, [state]);

  const startMoveNumber = Number(state.startFen.split(" ")[5] ?? 1);
  const startsWithBlack = state.startFen.split(" ")[1] === "b";

  return {
    fen,
    lastFen,
    startFen: state.startFen,
    end,
    atEnd: state.ply === state.moves.length,
    moves: state.moves,
    ply: state.ply,
    headers: state.headers,
    lastMove: current ? ([current.from, current.to] as [Square, Square]) : null,
    status: gameStatus(fen),
    turn: fen.split(" ")[1] as "w" | "b",
    startMoveNumber,
    startsWithBlack,
    pgn,
    move,
    goTo,
    loadPgn,
    loadFen,
    reset,
    takeback,
    graft,
    restart,
  };
}
