"use client";

import { Chess, type Square } from "chess.js";
import { useCallback, useRef, useState } from "react";
import type { BoardMove } from "@/components/board/Board";
import { playSound, type SoundName } from "@/lib/sounds";
import { useSettings } from "@/lib/settings";
import { toPlayed, type PlayedMove, type useGame } from "./useGame";

/** A line the player tries, next to the game. It leaves the game after `fromPly` moves. */
export type Branch = { id: number; fromPly: number; moves: PlayedMove[] };
/** Where the board stands inside a branch. Ply 1 is the branch's first move. */
type At = { id: number; ply: number };

/**
 * Side lines for a game. The game itself never changes: a different move opens a branch,
 * and stepping back past the branch's first move returns to the game.
 */
export function useBranches(game: ReturnType<typeof useGame>) {
  const { settings } = useSettings();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [at, setAt] = useState<At | null>(null);
  const nextId = useRef(1);

  const { goTo: goGame, move: moveGame } = game;
  const found = at ? branches.find((b) => b.id === at.id) : undefined;
  const active = found && at ? { ...found, ply: at.ply } : null;
  const current = active ? active.moves[active.ply - 1] : null;
  const fen = current ? current.fen : game.fen;
  const lastMove: [Square, Square] | null = current ? [current.from, current.to] : game.lastMove;

  const sound = (name: SoundName) => {
    if (settings.sound) playSound(name, settings.volume);
  };

  /** Shows a move of the game itself. */
  const goMain = useCallback(
    (ply: number) => {
      setAt(null);
      goGame(ply);
    },
    [goGame],
  );

  /** Shows a move of a branch. Anything before its first move is back in the game. */
  const goBranch = (id: number, ply: number) => {
    const b = branches.find((x) => x.id === id);
    if (!b) return;
    if (ply < 1) return goMain(b.fromPly);
    const to = Math.min(b.moves.length, ply);
    if (at?.id === id && at.ply === to) return;
    sound(b.moves[to - 1].sound);
    setAt({ id, ply: to });
  };

  /** Moves along whatever is on the board: the branch when inside one, else the game. */
  const go = (ply: number) => (active ? goBranch(active.id, ply) : goMain(ply));

  /** Plays a move from the shown position. `extend`: at the end of the game, make the game longer. */
  const move = (m: BoardMove, { extend = false }: { extend?: boolean } = {}) => {
    const chess = new Chess(fen);
    let played: PlayedMove;
    try {
      played = toPlayed(chess.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" }), chess);
    } catch {
      sound("illegal");
      return;
    }
    if (active) {
      sound(played.sound);
      const same = active.moves[active.ply]?.san === played.san;
      if (!same) setBranches((all) => all.map((b) => (b.id === active.id ? { ...b, moves: [...b.moves.slice(0, active.ply), played] } : b)));
      setAt({ id: active.id, ply: active.ply + 1 });
      return;
    }
    // The move the game continued with: just step forward in the game.
    if (game.moves[game.ply]?.san === played.san) return goGame(game.ply + 1);
    if (extend && game.atEnd) return void moveGame(m);
    sound(played.sound);
    const again = branches.find((b) => b.fromPly === game.ply && b.moves[0].san === played.san);
    if (again) return setAt({ id: again.id, ply: 1 });
    const id = nextId.current++;
    setBranches((all) => [...all, { id, fromPly: game.ply, moves: [played] }]);
    setAt({ id, ply: 1 });
  };

  /** Back to the game, where the branch left it. The branch stays in the list. */
  const back = useCallback(() => {
    const b = branches.find((x) => x.id === at?.id);
    if (b) goMain(b.fromPly);
  }, [branches, at, goMain]);

  const remove = (id: number) => {
    const b = branches.find((x) => x.id === id);
    if (at?.id === id && b) goMain(b.fromPly);
    setBranches((all) => all.filter((x) => x.id !== id));
  };

  const clear = useCallback(() => {
    setBranches([]);
    setAt(null);
  }, []);

  return {
    branches,
    at,
    active,
    fen,
    lastMove,
    /** Position and length of the line on the board. */
    ply: active ? active.ply : game.ply,
    length: active ? active.moves.length : game.moves.length,
    atStart: !active && game.ply === 0,
    atEnd: active ? active.ply === active.moves.length : game.atEnd,
    go,
    goMain,
    goBranch,
    move,
    back,
    remove,
    clear,
  };
}
