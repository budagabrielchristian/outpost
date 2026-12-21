"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export type SessionProfile = {
  id: string;
  display_name: string;
  role: "student" | "coach";
  coach_id: string | null;
  rating: number;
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
      const { data } = await supabase!.from("profiles").select("id, display_name, role, coach_id, rating").eq("id", id).single();
      if (!cancelled) setProfile((data as SessionProfile) ?? null);
    }
    supabase.auth.getUser().then(({ data }) => load(data.user?.id ?? null));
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
