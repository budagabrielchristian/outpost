import { NextResponse, type NextRequest } from "next/server";
import { Chess } from "chess.js";
import { createClient } from "@/lib/supabase/server";
import { serverSecret } from "@/lib/server-secret";

/**
 * Plays a move in a live game. The server replays the whole game, checks the move is legal
 * and whose turn it is, and works out mate and draws itself; the browser can't claim a result.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/live/[id]/move">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  let body: { uci?: unknown; ply?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const uci = typeof body.uci === "string" ? body.uci : "";
  const ply = Number(body.ply);
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci) || !Number.isInteger(ply) || ply < 0) {
    return NextResponse.json({ error: "Bad move" }, { status: 400 });
  }

  const { data: game } = await supabase.from("live_games").select("moves, status, white_id, black_id, start_fen").eq("id", id).maybeSingle();
  if (!game) return NextResponse.json({ error: "Game not found." }, { status: 404 });
  if (game.status !== "active") return NextResponse.json({ error: "Game is not active" }, { status: 409 });
  const moves = (game.moves ?? []) as string[];
  if (ply !== moves.length) return NextResponse.json({ error: "Out of sync" }, { status: 409 });

  let chess: Chess;
  try {
    chess = new Chess(game.start_fen ?? undefined);
  } catch {
    return NextResponse.json({ error: "This game's start position is damaged." }, { status: 500 });
  }
  try {
    for (const u of moves) chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
  } catch {
    return NextResponse.json({ error: "This game's moves are damaged." }, { status: 500 });
  }
  const mover = chess.turn() === "w" ? game.white_id : game.black_id;
  if (mover !== user.id) return NextResponse.json({ error: "Not your turn" }, { status: 409 });

  try {
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
  } catch {
    return NextResponse.json({ error: "That move isn't legal." }, { status: 400 });
  }

  let endResult: string | null = null;
  let endReason: string | null = null;
  if (chess.isCheckmate()) {
    endResult = chess.turn() === "w" ? "0-1" : "1-0";
    endReason = "checkmate";
  } else if (chess.isStalemate()) [endResult, endReason] = ["1/2-1/2", "stalemate"];
  else if (chess.isInsufficientMaterial()) [endResult, endReason] = ["1/2-1/2", "insufficient material"];
  else if (chess.isThreefoldRepetition()) [endResult, endReason] = ["1/2-1/2", "threefold repetition"];
  else if (chess.isDrawByFiftyMoves()) [endResult, endReason] = ["1/2-1/2", "50-move rule"];

  const { error } = await supabase.rpc("srv_live_move", {
    game: id,
    uci,
    ply,
    end_result: endResult,
    end_reason: endReason,
    secret: serverSecret(),
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ ok: true, ended: endReason });
}
