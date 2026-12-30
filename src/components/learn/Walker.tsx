"use client";

import { useEffect } from "react";
import { useAnimate, useReducedMotion } from "motion/react";
import { Piece } from "./ChapterArt";
import type { Code } from "./walk";

/** Where the piece stood when the road was last on screen in this browser. */
const LAST = "outpost.road.last";
function lastSeen() {
  try {
    return window.localStorage.getItem(LAST);
  } catch {
    return null;
  }
}
function remember(id: string) {
  try {
    window.localStorage.setItem(LAST, id);
  } catch {
    /* storage full */
  }
}

const EASE = [0.65, 0, 0.15, 1] as const;

/**
 * The player's piece. When the player has moved on since the last visit, it walks here
 * from the stop before, and turns into the next piece when a new chapter gives it one.
 */
export function Walker({ id, prev, code, was, via }: { id: string; prev?: string; code: Code; was: Code; via?: [number, number] | null }) {
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  const reduce = useReducedMotion();
  const viaX = via?.[0];
  const viaY = via?.[1];

  useEffect(() => {
    const el = scope.current;
    const last = lastSeen();
    const start = prev && last !== null && last !== id ? document.getElementById(`stop-${prev}`) : null;
    const here = el.closest("li");
    if (reduce || last === id || !here) {
      remember(id);
      return;
    }
    const [old, now] = [...el.children] as HTMLElement[];
    const run: { stop: () => void }[] = [];
    if (!start) {
      run.push(animate(el, { y: ["-70%", "0%"], opacity: [0, 1] }, { type: "spring", stiffness: 320, damping: 20, delay: 0.3 }));
      const t = setTimeout(() => remember(id), 300);
      return () => {
        clearTimeout(t);
        run.forEach((a) => a.stop());
      };
    }
    const a = start.getBoundingClientRect();
    const b = here.getBoundingClientRect();
    const x = [a.left - b.left, 0];
    const y = [a.top - b.top, 0];
    if (viaX !== undefined && viaY !== undefined) {
      x.splice(1, 0, viaX * b.width);
      y.splice(1, 0, viaY * b.height);
    }
    el.style.setProperty("transform", `translate(${x[0]}px, ${y[0]}px)`);
    if (was !== code) {
      old.style.opacity = "1";
      now.style.opacity = "0";
    }
    const go = setTimeout(() => {
      remember(id);
      run.push(animate(el, { x, y }, { duration: 0.95, ease: EASE }));
      if (was !== code) {
        run.push(animate(old, { opacity: 0, scale: [1, 0.5] }, { duration: 0.2, delay: 0.95 }));
        run.push(animate(now, { opacity: [0, 1], scale: [0.4, 1] }, { type: "spring", stiffness: 300, damping: 14, delay: 1.05 }));
      } else run.push(animate(now, { scaleY: [1, 0.86, 1] }, { duration: 0.28, delay: 0.92 }));
    }, 750);
    return () => {
      clearTimeout(go);
      run.forEach((r) => r.stop());
    };
  }, [animate, code, id, prev, reduce, scope, viaX, viaY, was]);

  return (
    <span ref={scope} aria-hidden className="pointer-events-none relative z-20 block h-full w-full">
      <span className="absolute inset-0 origin-bottom opacity-0">{was !== code && <Piece code={was} />}</span>
      <span className="absolute inset-0 origin-bottom">
        <Piece code={code} />
      </span>
    </span>
  );
}
