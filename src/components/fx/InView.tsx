"use client";

import { useEffect, useRef } from "react";

/**
 * Marks itself once it scrolls into view, so the CSS inside (.grow-x, .slab, .press) plays then and only once.
 * Content is never hidden without JavaScript or with reduced motion (see globals.css).
 */
export function InView({ children, className, amount = 0.25 }: { children: React.ReactNode; className?: string; amount?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        el.dataset.in = "";
        io.disconnect();
      },
      { threshold: amount },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [amount]);
  return (
    <div ref={ref} className={`inview ${className ?? ""}`}>
      {children}
    </div>
  );
}
