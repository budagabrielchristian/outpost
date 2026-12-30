"use client";

import { PieceSvg } from "@/components/board/Board";
import type { Preset } from "@/lib/preset-avatar";

export default function PieceAvatar({ code }: { code: Preset["code"] }) {
  return <PieceSvg code={code} />;
}
