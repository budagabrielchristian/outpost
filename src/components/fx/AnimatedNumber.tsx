"use client";

import { useEffect, useRef } from "react";
import { animate, useInView, useReducedMotion } from "motion/react";

/** Counts up to `value` when it scrolls into view, and glides to new values after that. */
export function AnimatedNumber({ value, suffix = "", duration = 1.1 }: { value: number; suffix?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const inView = useInView(ref, { once: true });
  const still = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || !inView) return;
    if (still) {
      shown.current = value;
      el.textContent = `${Math.round(value)}${suffix}`;
      return;
    }
    const controls = animate(shown.current, value, {
      duration: shown.current === 0 ? duration : 0.6,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        shown.current = v;
        el.textContent = `${Math.round(v)}${suffix}`;
      },
    });
    return () => controls.stop();
  }, [value, suffix, duration, inView, still]);

  return (
    <span ref={ref} className="tabular">
      {`0${suffix}`}
    </span>
  );
}
