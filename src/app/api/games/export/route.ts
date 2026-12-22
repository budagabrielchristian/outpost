import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { joinPgns } from "@/lib/pgn-export";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Every saved game of a player as one PGN file: your own, or a student's for their coach. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const id = request.nextUrl.searchParams.get("user") ?? user.id;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const { data: player } = await supabase.from("profiles").select("id, display_name, coach_id").eq("id", id).maybeSingle();
  if (!player || (player.id !== user.id && player.coach_id !== user.id)) {
    return NextResponse.json({ error: "Not your game list." }, { status: 403 });
  }

  const { data: games, error } = await supabase.from("games").select("pgn").eq("user_id", id).order("created_at", { ascending: true }).limit(2000);
  if (error) return NextResponse.json({ error: "Couldn't load the games." }, { status: 500 });

  const name = String(player.display_name ?? "player")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(joinPgns((games ?? []).map((g) => g.pgn as string)), {
    headers: {
      "content-type": "application/x-chess-pgn; charset=utf-8",
      "content-disposition": `attachment; filename="${name || "player"}-games-${date}.pgn"`,
      "cache-control": "private, no-store",
    },
  });
}
