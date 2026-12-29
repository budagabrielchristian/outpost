import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/** What anyone may see about a coach who switched their page on (migration 0013). */
export type CoachListing = {
  username: string;
  display_name: string;
  avatar_url: string | null;
  headline: string;
  about: string;
  languages: string;
  price: string;
};

export type MyRequest = {
  id: string;
  coach_name: string;
  coach_username: string | null;
  message: string;
  reply: string | null;
  status: "open" | "accepted" | "declined";
  created_at: string;
  answered_at: string | null;
};

export type CoachRequest = {
  id: string;
  display_name: string;
  username: string | null;
  avatar_url: string | null;
  rating: number;
  message: string;
  created_at: string;
};

export async function findCoaches(): Promise<CoachListing[]> {
  if (!isSupabaseConfigured) return [];
  await connection(); // a signed-in session reads the clock, so this can't be prerendered
  const supabase = await createClient();
  const { data } = await supabase.rpc("find_coaches");
  return (data ?? []) as CoachListing[];
}

export async function myRequests(): Promise<MyRequest[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_requests");
  return (data ?? []) as MyRequest[];
}

export async function requestsForMe(): Promise<CoachRequest[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("requests_for_me");
  return (data ?? []) as CoachRequest[];
}
