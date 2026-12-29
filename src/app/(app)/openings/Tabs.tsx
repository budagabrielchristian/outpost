"use client";

import { motion } from "motion/react";

/** A row of flat tabs with an amber edge that slides to the chosen one. Scrolls sideways when it doesn't fit. */
export function Tabs<T extends string>({ id, value, options, onChange, className = "" }: { id: string; value: T; options: [T, string][]; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={`flex max-w-full overflow-x-auto [scrollbar-width:none]! border-b border-line ${className}`}>
      {options.map(([key, label]) => (
        <button
          key={key}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`relative h-11 shrink-0 whitespace-nowrap px-4 text-sm font-medium transition-colors duration-150 ${value === key ? "text-text" : "text-muted hover:text-text"}`}
        >
          {label}
          {value === key && <motion.span layoutId={`tabs-${id}`} className="absolute inset-x-0 bottom-0 h-[3px] bg-accent" transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }} />}
        </button>
      ))}
    </div>
  );
}
