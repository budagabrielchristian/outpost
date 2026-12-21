"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "./session";

type Stored<T> = { v: T; t: number };

const localKey = (owner: string, key: string) => `outpost.data.${owner}.${key}`;

export function readLocal<T>(owner: string, key: string): Stored<T> | null {
  try {
    const raw = window.localStorage.getItem(localKey(owner, key));
    return raw ? (JSON.parse(raw) as Stored<T>) : null;
  } catch {
    return null;
  }
}

export function writeLocal<T>(owner: string, key: string, v: T, t = Date.now()) {
  try {
    window.localStorage.setItem(localKey(owner, key), JSON.stringify({ v, t }));
  } catch {
    /* storage full */
  }
}

/**
 * A value saved in this browser and, when signed in, in Supabase (user_data table).
 * The newer copy wins when the page loads.
 */
export function useSynced<T>(key: string, initial: T) {
  const { supabase, userId } = useSession();
  const owner = userId ?? "guest";
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  const valueRef = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialRef = useRef(initial);

  useEffect(() => {
    if (userId === undefined) return; // session still loading
    let cancelled = false;
    const local = readLocal<T>(owner, key);
    const start = local ? local.v : initialRef.current;
    valueRef.current = start;
    setValue(start);
    setLoaded(true);

    if (supabase && userId) {
      supabase
        .from("user_data")
        .select("value, updated_at")
        .eq("user_id", userId)
        .eq("key", key)
        .maybeSingle()
        .then(({ data }) => {
          if (cancelled) return;
          const remoteT = data ? new Date(data.updated_at as string).getTime() : 0;
          if (data && (!local || remoteT > local.t)) {
            valueRef.current = data.value as T;
            setValue(data.value as T);
            writeLocal(owner, key, data.value as T, remoteT);
          } else if (local && local.t > remoteT) {
            void supabase.from("user_data").upsert({ user_id: userId, key, value: local.v, updated_at: new Date(local.t).toISOString() });
          }
        });
    }
    return () => {
      cancelled = true;
    };
  }, [key, owner, supabase, userId]);

  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      const resolved = typeof next === "function" ? (next as (p: T) => T)(valueRef.current) : next;
      valueRef.current = resolved;
      setValue(resolved);
      const now = Date.now();
      writeLocal(owner, key, resolved, now);
      if (supabase && userId) {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          void supabase.from("user_data").upsert({ user_id: userId, key, value: resolved, updated_at: new Date(now).toISOString() });
        }, 800);
      }
    },
    [key, owner, supabase, userId],
  );

  return [value, update, loaded] as const;
}
