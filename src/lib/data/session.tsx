"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { adoptGuestXp } from "./progress";
import { syncAllLocal } from "./synced";

export type SessionProfile = {
  id: string;
  display_name: string;
  role: "student" | "coach";
  coach_id: string | null;
  rating: number;
  username: string | null;
  bio: string | null;
  avatar_url: string | null;
};

type Ctx = {
  supabase: SupabaseClient | null;
  /** Signed-in user id, or null for guests. Undefined while loading. */
  userId: string | null | undefined;
  profile: SessionProfile | null;
};

const SessionContext = createContext<Ctx>({ supabase: null, userId: null, profile: null });

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => (isSupabaseConfigured ? createClient() : null), []);
  const [userId, setUserId] = useState<string | null | undefined>(isSupabaseConfigured ? undefined : null);
  const [profile, setProfile] = useState<SessionProfile | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    async function load(id: string | null) {
      if (cancelled) return;
      setUserId(id);
      if (!id) {
        setProfile(null);
        return;
      }
      // Outside the auth callback's own tick: supabase-js holds its auth lock while callbacks run.
      setTimeout(() => {
        void adoptGuestXp(supabase!, id);
        void syncAllLocal(supabase!, id);
      }, 0);
      const { data } = await supabase!.from("profiles").select("id, display_name, role, coach_id, rating, username, bio, avatar_url").eq("id", id).single();
      if (!cancelled) setProfile((data as SessionProfile) ?? null);
    }
    // Fires straight away with the saved session, then again on every sign-in and sign-out.
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      void load(session?.user.id ?? null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [supabase]);

  return <SessionContext.Provider value={{ supabase, userId, profile }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  return useContext(SessionContext);
}

/** True when accounts are on but nobody is signed in (not while the session is still loading). */
export function useIsGuest() {
  const { supabase, userId } = useSession();
  return !!supabase && userId === null;
}
