"use client";

import { Pin } from "lucide-react";

export function PinButton({ pinned, full, onToggle, what, className = "" }: { pinned: boolean; full: boolean; onToggle: () => void; what: string; className?: string }) {
  const blocked = full && !pinned;
  const label = pinned ? `Unpin ${what} from your profile` : blocked ? "You can pin 6. Unpin one first." : `Pin ${what} to your profile`;
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={blocked}
      aria-pressed={pinned}
      aria-label={label}
      title={label}
      className={`grid h-8 w-8 shrink-0 place-items-center transition-colors disabled:opacity-30 ${pinned ? "text-accent" : "text-muted hover:bg-surface-2 hover:text-text"} ${className}`}
    >
      <Pin size={16} fill={pinned ? "currentColor" : "none"} />
    </button>
  );
}
