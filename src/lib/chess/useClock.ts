"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Side = "w" | "b";

/** A two-sided chess clock with increment. Times in milliseconds. */
export function useClock(onFlag: (side: Side) => void) {
  const [times, setTimes] = useState({ w: 0, b: 0 });
  const [running, setRunning] = useState<Side | null>(null);
  const timesRef = useRef(times);
  const runningRef = useRef<Side | null>(null);
  const lastRef = useRef(0);
  const incRef = useRef(0);
  const enabledRef = useRef(false);
  const flagRef = useRef(onFlag);

  useEffect(() => {
    flagRef.current = onFlag;
  }, [onFlag]);

  const sync = () => setTimes({ ...timesRef.current });

  const tick = useCallback(() => {
    const side = runningRef.current;
    if (!side) return;
    const now = performance.now();
    const before = timesRef.current[side];
    timesRef.current[side] -= now - lastRef.current;
    lastRef.current = now;
    if (timesRef.current[side] <= 0) {
      timesRef.current[side] = 0;
      runningRef.current = null;
      setRunning(null);
      sync();
      flagRef.current(side);
      return;
    }
    // Redraw only when the clock shows something new: whole seconds, then tenths under 20 seconds.
    const left = timesRef.current[side];
    if (left < 20000 || Math.floor(left / 1000) !== Math.floor(before / 1000)) sync();
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [running, tick]);

  /** Set both clocks. initialMs 0 means an untimed game. */
  const reset = useCallback((initialMs: number, incrementMs: number) => {
    enabledRef.current = initialMs > 0;
    incRef.current = incrementMs;
    timesRef.current = { w: initialMs, b: initialMs };
    runningRef.current = null;
    setRunning(null);
    sync();
  }, []);

  /** The side that just moved presses its clock: it gets the increment and the other side runs. */
  const press = useCallback((moved: Side, startOther = true) => {
    if (!enabledRef.current) return;
    if (runningRef.current) {
      const now = performance.now();
      timesRef.current[runningRef.current] -= now - lastRef.current;
    }
    if (runningRef.current === moved) timesRef.current[moved] += incRef.current;
    const other: Side = moved === "w" ? "b" : "w";
    runningRef.current = startOther ? other : null;
    lastRef.current = performance.now();
    setRunning(runningRef.current);
    sync();
  }, []);

  const stop = useCallback(() => {
    if (runningRef.current) {
      timesRef.current[runningRef.current] -= performance.now() - lastRef.current;
      timesRef.current[runningRef.current] = Math.max(0, timesRef.current[runningRef.current]);
    }
    runningRef.current = null;
    setRunning(null);
    sync();
  }, []);

  return { times, running, reset, press, stop, enabled: times.w > 0 || times.b > 0 };
}
