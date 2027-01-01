"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "./session";

type Stored<T> = { v: T; t: number };

/** Ratings and league state are checked by the server before they're saved (see /api/data). */
const CHECKED = new Set(["ratings", "botLeague"]);
const refusedUntil = new Map<string, number>();

type PushResult = { ok: true } | { ok: false; current?: { v: unknown; t: number } };

async function pushRemote(supabase: SupabaseClient, userId: string, key: string, value: unknown, t: number): Promise<PushResult> {
  if (!CHECKED.has(key)) {
    const { error } = await supabase.from("user_data").upsert({ user_id: userId, key, value, updated_at: new Date(t).toISOString() });
    if (error) console.warn(`Boardside sync: couldn't save ${key}`, error.message);
    return error ? { ok: false } : { ok: true };
  }
  if ((refusedUntil.get(key) ?? 0) > Date.now()) return { ok: false };
  const res = await fetch("/api/data", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key, value, t }),
  }).catch(() => null);
  if (res?.ok) return { ok: true };
  if (res?.status === 422) {
    // The account's copy wins; don't retry this value for a minute.
    refusedUntil.set(key, Date.now() + 60_000);
    const body = (await res.json().catch(() => null)) as { current?: unknown; t?: number } | null;
    console.warn(`Boardside sync: the server didn't accept ${key}; using the account's copy.`);
    return body && body.current != null ? { ok: false, current: { v: body.current, t: body.t ?? Date.now() } } : { ok: false };
  }
  console.warn(`Boardside sync: couldn't save ${key}`);
  return { ok: false };
}

const localKey = (owner: string, key: string) => `outpost.data.${owner}.${key}`;

export function readLocal<T>(owner: string, key: string): Stored<T> | null {
  try {
    const raw = window.localStorage.getItem(localKey(owner, key));
    return raw ? (JSON.parse(raw) as Stored<T>) : null;
  } catch {
    return null;
  }
}

export function removeLocal(owner: string, key: string) {
  try {
    window.localStorage.removeItem(localKey(owner, key));
  } catch {
    /* ignore */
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
 * Returns [value, update, loaded, shown]. `shown` is true as soon as there is something to display;
 * anything that builds on the value (a new rating, a new week) must wait for `loaded`.
 */
export function useSynced<T>(key: string, initial: T) {
  const { supabase, userId } = useSession();
  const owner = userId ?? "guest";
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  const [cached, setCached] = useState(false);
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
    setCached(!!local);
    // Signed in: "loaded" waits for the account's copy, so nothing builds on a stale local value
    // (a new league week, a fresh rating). A slow network gives up after a few seconds.
    const signedIn = !!(supabase && userId);
    if (!signedIn) setLoaded(true);
    else setLoaded(false);
    const giveUp = signedIn ? setTimeout(() => !cancelled && setLoaded(true), 4000) : null;

    // When the server refuses a value, take the account's copy instead.
    const adopt = (r: PushResult) => {
      if (cancelled || r.ok || !r.current) return;
      valueRef.current = r.current.v as T;
      setValue(r.current.v as T);
      writeLocal(owner, key, r.current.v as T, r.current.t);
    };

    if (supabase && userId) {
      supabase
        .from("user_data")
        .select("value, updated_at")
        .eq("user_id", userId)
        .eq("key", key)
        .maybeSingle()
        .then(({ data, error }) => {
          if (cancelled) return;
          if (giveUp) clearTimeout(giveUp);
          setLoaded(true);
          if (error) return;
          const remoteT = data ? new Date(data.updated_at as string).getTime() : 0;
          if (data && (!local || remoteT > local.t)) {
            valueRef.current = data.value as T;
            setValue(data.value as T);
            writeLocal(owner, key, data.value as T, remoteT);
          } else if (local && local.t > remoteT) {
            void pushRemote(supabase, userId, key, local.v, local.t).then(adopt);
          } else if (!data && !local) {
            // First sign-in on this browser: keep what was played as a guest, and move it to the account.
            const guest = readLocal<T>("guest", key);
            if (guest) {
              valueRef.current = guest.v;
              setValue(guest.v);
              writeLocal(owner, key, guest.v, guest.t);
              removeLocal("guest", key);
              void pushRemote(supabase, userId, key, guest.v, guest.t).then(adopt);
            }
          }
        });
    }
    return () => {
      cancelled = true;
      if (giveUp) clearTimeout(giveUp);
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
          void pushRemote(supabase, userId, key, resolved, now).then((r) => {
            if (r.ok || !r.current || valueRef.current !== resolved) return;
            valueRef.current = r.current.v as T;
            setValue(r.current.v as T);
            writeLocal(owner, key, r.current.v as T, r.current.t);
          });
        }, 800);
      }
    },
    [key, owner, supabase, userId],
  );

  return [value, update, loaded, loaded || cached] as const;
}

/** Everything useSynced stores. Games and XP have their own tables and are handled elsewhere. */
export const SYNCED_KEYS = ["ratings", "puzzleStats", "repertoires", "srs", "linkedAccounts", "onboarding", "botLeague", "lessonChecks", "daily", "openingLessons", "showcase", "learn", "myCoach"] as const;

/**
 * One pass after sign-in: copies this browser's progress to the account, so nothing waits on
 * the right page being opened. Guest progress moves to the account if the account has none.
 * Returns how many items were uploaded.
 */
export async function syncAllLocal(supabase: SupabaseClient, userId: string): Promise<number> {
  const { data: remote, error } = await supabase.from("user_data").select("key, updated_at").eq("user_id", userId);
  if (error) {
    console.warn("Boardside sync: couldn't read the account", error.message);
    return 0;
  }
  const remoteT = new Map((remote ?? []).map((r) => [r.key as string, new Date(r.updated_at as string).getTime()]));
  let pushed = 0;
  for (const key of SYNCED_KEYS) {
    let local = readLocal<unknown>(userId, key);
    if (!local && !remoteT.has(key)) {
      const guest = readLocal<unknown>("guest", key);
      if (guest) {
        writeLocal(userId, key, guest.v, guest.t);
        removeLocal("guest", key);
        local = guest;
      }
    }
    if (!local || local.t <= (remoteT.get(key) ?? 0)) continue;
    const r = await pushRemote(supabase, userId, key, local.v, local.t);
    if (r.ok) pushed++;
    else if (r.current) writeLocal(userId, key, r.current.v, r.current.t);
  }
  return pushed;
}
