import { NextResponse, type NextRequest } from "next/server";
import { USERNAME_RE, type OnlineSite } from "@/lib/online";
import { chesscom, lichess } from "@/lib/online-server";
import { rateLimited } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  if (rateLimited(request, "online", 30, 60_000)) {
    return NextResponse.json({ error: "Too many lookups. Wait a minute and try again." }, { status: 429 });
  }
  const site = request.nextUrl.searchParams.get("site") as OnlineSite | null;
  const user = request.nextUrl.searchParams.get("user")?.trim() ?? "";
  if ((site !== "chesscom" && site !== "lichess") || !USERNAME_RE.test(user)) {
    return NextResponse.json({ error: "Enter a valid username." }, { status: 400 });
  }
  try {
    const profile = site === "chesscom" ? await chesscom(user) : await lichess(user);
    if (!profile) return NextResponse.json({ error: "No player with that username." }, { status: 404 });
    return NextResponse.json(profile, { headers: { "cache-control": "private, max-age=300" } });
  } catch (e) {
    console.error("online profile", site, e);
    return NextResponse.json({ error: "That site didn't answer. Try again in a minute." }, { status: 502 });
  }
}
