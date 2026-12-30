"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const PACE = 1100;

/** Plays a game by itself, one move at a time. Any step the viewer makes by hand stops it. */
export function useAutoplay(ply: number, total: number, go: (ply: number) => void) {
  const [playing, setPlaying] = useState(false);
  const expected = useRef(ply);
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });

  useEffect(() => {
    if (!playing) return;
    // Someone stepped or picked a move by hand, or the game is over.
    if (ply !== expected.current || ply >= total) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => {
      expected.current = ply + 1;
      goRef.current(ply + 1);
    }, PACE);
    return () => clearTimeout(t);
  }, [playing, ply, total]);

  const toggle = useCallback(() => {
    if (playing) return setPlaying(false);
    if (!total) return;
    // From the last move, start over.
    const from = ply >= total ? 0 : ply;
    expected.current = from;
    if (from !== ply) goRef.current(from);
    setPlaying(true);
  }, [playing, ply, total]);

  return { playing, toggle };
}
