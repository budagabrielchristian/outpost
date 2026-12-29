import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "./config";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are read-only there.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}

export type Profile = {
  id: string;
  display_name: string;
  role: "student" | "coach";
  coach_id: string | null;
  invite_code: string | null;
  rating: number;
  created_at: string;
  username: string | null;
  bio: string | null;
  avatar_url: string | null;
};

export type Viewer = {
  email: string;
  profile: Profile;
  /** Can open /admin (listed in private.admins). */
  admin: boolean;
} | null;

/** The signed-in user and their profile, or null for guests. Cached per request. */
export const getViewer = cache(async (): Promise<Viewer> => {
  if (!isSupabaseConfigured) return null;
  // The auth library reads the clock (token expiry); mark this as per-request work first.
  await connection();
  const supabase = await createClient();
  // The token's signature is verified here, without a trip to the auth server. Actions that change
  // something still use getUser().
  const { data: auth } = await supabase.auth.getClaims();
  const user = auth?.claims;
  if (!user) return null;
  const [{ data: profile }, { data: admin }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.sub).single(),
    supabase.rpc("am_i_admin"),
  ]);
  if (!profile) return null;
  return { email: user.email ?? "", profile: profile as Profile, admin: admin === true };
});
