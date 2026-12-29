import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { serverSecret } from "@/lib/server-secret";
import { CHECKED_KEYS, checkLeague, checkRatings, type CheckedKey } from "@/lib/data/checks";
import type { LeagueState } from "@/lib/league-shared";

/**
 * Saves ratings and league state after checking the change is possible.
 * On a refusal it returns the account's current value, so the browser can take it back.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  let body: { key?: unknown; value?: unknown; t?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const key = body.key as CheckedKey;
  if (!CHECKED_KEYS.includes(key)) return NextResponse.json({ error: "Unknown value" }, { status: 400 });
  const t = typeof body.t === "number" && Number.isFinite(body.t) ? Math.min(body.t, Date.now() + 60_000) : Date.now();
  if (JSON.stringify(body.value ?? null).length > 300_000) return NextResponse.json({ error: "Too much data" }, { status: 413 });

  const { data: rows } = await supabase.from("user_data").select("key, value, updated_at").eq("user_id", user.id).in("key", ["ratings", "botLeague"]);
  const row = (k: string) => rows?.find((r) => r.key === k) ?? null;
  const current = row(key);

  let verdict;
  if (key === "ratings") verdict = checkRatings((current?.value as never) ?? null, body.value);
  else {
    const ratings = row("ratings")?.value as { bots?: { r?: number } } | undefined;
    verdict = checkLeague(user.id, (current?.value as LeagueState | undefined) ?? null, body.value, ratings?.bots?.r ?? null);
  }
  if (!verdict.ok) {
    console.warn(`Boardside data check refused ${key} for ${user.id}: ${verdict.why}`);
    return NextResponse.json(
      { error: "That change wasn't accepted.", current: current?.value ?? null, t: current ? new Date(current.updated_at as string).getTime() : 0 },
      { status: 422 },
    );
  }

  const { error } = await supabase.rpc("srv_put_user_data", {
    k: key,
    v: body.value,
    t: new Date(t).toISOString(),
    secret: serverSecret(),
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
