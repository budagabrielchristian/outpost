"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { Avatar } from "@/components/shell/Sidebar";
import { AVATAR_COLORS, AVATAR_PIECES, parsePreset, PIECE_NAMES, presetUrl, type Preset } from "@/lib/preset-avatar";

/** Pick a piece and a background colour instead of uploading a picture. */
export function PresetPicker({ current, busy, onSave, onClose }: { current: string | null; busy: boolean; onSave: (url: string) => void; onClose: () => void }) {
  const start = parsePreset(current);
  const [code, setCode] = useState<Preset["code"]>(start?.code ?? "wK");
  const [color, setColor] = useState<string>(start?.color ?? "amber");
  const url = presetUrl(code, color);
  return (
    <div className="mt-5 border-t border-line pt-5">
      <p className="text-sm font-medium text-muted">Piece</p>
      <div className="mt-2 grid w-fit grid-cols-6 gap-1.5">
        {(["w", "b"] as const).flatMap((side) =>
          AVATAR_PIECES.map((p) => {
            const c = `${side}${p}` as Preset["code"];
            return (
              <button
                key={c}
                type="button"
                onClick={() => setCode(c)}
                aria-pressed={c === code}
                aria-label={`${side === "w" ? "White" : "Black"} ${PIECE_NAMES[p].toLowerCase()}`}
                className={`p-0.5 outline-2 transition-[outline-color] ${c === code ? "outline-accent" : "outline-transparent hover:outline-line-strong"}`}
              >
                <Avatar name="" src={presetUrl(c, color)} size={42} />
              </button>
            );
          }),
        )}
      </div>
      <p className="mt-4 text-sm font-medium text-muted">Background</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {AVATAR_COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setColor(c.id)}
            aria-pressed={c.id === color}
            aria-label={c.name}
            title={c.name}
            className={`h-9 w-9 outline-2 outline-offset-2 transition-[outline-color] ${c.id === color ? "outline-accent" : "outline-transparent hover:outline-line-strong"}`}
            style={{ background: c.hex }}
          />
        ))}
      </div>
      <div className="mt-5 flex gap-2">
        <Button type="button" variant="primary" size="sm" disabled={busy || url === current} onClick={() => onSave(url)}>
          Use this picture
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
