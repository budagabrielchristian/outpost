"use client";

import dynamic from "next/dynamic";
import type { Code } from "./walk";

export const Piece = dynamic(() => import("@/components/profile/PieceAvatar"));

/** Left edge, bottom edge and width in percent of the picture; turn in degrees. */
type Actor = [code: Code, x: number, y: number, size: number, turn?: number];

/** A small scene per chapter, about what the chapter teaches. */
const SCENES: Actor[][] = [
  // Everyone lines up.
  [["wR", 0, 0, 38], ["wN", 21, 0, 38], ["wQ", 42, 0, 38], ["wP", 62, 0, 38]],
  // The king has fallen.
  [["wQ", 0, 0, 58], ["bK", 44, -4, 56, 90]],
  // Castled.
  [["wR", 2, 0, 50], ["wK", 42, 0, 58]],
  // A queen left where a pawn can take her.
  [["wP", 0, 0, 40], ["bQ", 34, 22, 62]],
  // One knight, two targets.
  [["bK", 0, 42, 40], ["wN", 26, 0, 52], ["bQ", 62, 42, 40]],
  // Mate on the back rank.
  [["wR", 0, 32, 42], ["bK", 52, 32, 42], ["bP", 36, 0, 32], ["bP", 58, 0, 32]],
  // Fighting for the centre.
  [["wP", 4, 0, 54], ["bP", 44, 0, 54]],
  // One moves away, the other attacks.
  [["wR", 0, 0, 46], ["wB", 32, 34, 46], ["bQ", 58, 0, 42]],
  // King and pawn.
  [["wK", 0, 0, 62], ["wP", 54, 0, 44]],
  // Everybody finds a better square.
  [["wB", 0, 0, 44], ["wN", 28, 22, 44], ["wR", 56, 44, 44]],
  // The same knight, three moves ahead.
  [["wN", 0, 0, 30], ["wN", 20, 8, 42], ["wN", 46, 18, 56]],
  // At the top.
  [["wK", 8, 0, 84]],
];

export function ChapterArt({ chapter, className = "" }: { chapter: number; className?: string }) {
  return (
    <div aria-hidden className={`relative aspect-[4/3] ${className}`}>
      {SCENES[chapter].map(([code, x, y, size, turn], i) => (
        <span key={i} className="absolute block aspect-square" style={{ left: `${x}%`, bottom: `${y}%`, width: `${size}%`, rotate: turn ? `${turn}deg` : undefined }}>
          <Piece code={code} />
        </span>
      ))}
    </div>
  );
}
