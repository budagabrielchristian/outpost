"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useSession } from "@/lib/data/session";
import { readLocal, writeLocal } from "@/lib/data/synced";

const FREE = ["/welcome", "/coaches", "/login", "/signup", "/auth", "/play", "/reset", "/forgot"];

/** Sends a signed-in account that has never seen the welcome flow to /welcome, once. */
export function OnboardingGate() {
  const { supabase, userId } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const checked = useRef<string | null>(null);

  useEffect(() => {
    if (!supabase || !userId || checked.current === userId) return;
    if (FREE.some((p) => pathname.startsWith(p))) return;
    checked.current = userId;
    if (readLocal(userId, "onboarding")) return;
    void supabase
      .from("user_data")
      .select("value, updated_at")
      .eq("user_id", userId)
      .eq("key", "onboarding")
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) return; // don't push anyone around on a network hiccup
        if (data) return writeLocal(userId, "onboarding", data.value, new Date(data.updated_at as string).getTime());
        router.replace("/welcome");
      });
  }, [supabase, userId, pathname, router]);

  return null;
}
