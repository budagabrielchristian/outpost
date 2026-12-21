"use client";

import type { Square } from "chess.js";
import { Board, type Orientation } from "./Board";

/** A non-interactive board, for previews and thumbnails. */
export function StaticBoard({
  fen,
  orientation = "white",
  lastMove,
}: {
  fen: string;
  orientation?: Orientation;
  lastMove?: [Square, Square];
}) {
  return <Board fen={fen} orientation={orientation} movable="none" lastMove={lastMove} />;
}
