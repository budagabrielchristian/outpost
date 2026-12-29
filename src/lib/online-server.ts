import "server-only";
import type { OnlineGame, OnlineProfile } from "./online";

// Public data only: no keys, no sign-in. Both sites ask API clients to identify themselves.
const HEADERS = { "user-agent": "Boardside chess trainer (coach tool)" };
const MAX_GAMES = 25;

async function getJson(url: string, accept = "application/json") {
  const res = await fetch(url, { headers: { ...HEADERS, accept }, signal: AbortSignal.timeout(10000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return accept === "application/json" ? res.json() : res.text();
}

/* ───────────────────────── Chess.com ───────────────────────── */

type CcSide = { username: string; result: string };
type CcGame = { url: string; pgn?: string; end_time: number; time_class: string; rules: string; white: CcSide; black: CcSide; eco?: string };

const CC_DRAW = new Set(["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"]);

export async function chesscom(user: string): Promise<OnlineProfile | null> {
  const name = user.toLowerCase();
  const player = await getJson(`https://api.chess.com/pub/player/${name}`);
  if (!player) return null;
  const [stats, archives] = await Promise.all([
    getJson(`https://api.chess.com/pub/player/${name}/stats`),
    getJson(`https://api.chess.com/pub/player/${name}/games/archives`),
  ]);
  const months: string[] = (archives?.archives ?? []).slice(-2).reverse();
  const games: OnlineGame[] = [];
  for (const m of months) {
    if (games.length >= MAX_GAMES) break;
    const data = await getJson(m);
    const list: CcGame[] = (data?.games ?? []).filter((g: CcGame) => g.rules === "chess" && g.pgn).reverse();
    for (const g of list) {
      if (games.length >= MAX_GAMES) break;
      const color = g.white.username.toLowerCase() === name ? "w" : "b";
      const mine = color === "w" ? g.white.result : g.black.result;
      games.push({
        id: `cc-${g.url.split("/").pop()}`,
        url: g.url,
        pgn: g.pgn!,
        white: g.white.username,
        black: g.black.username,
        color,
        result: mine === "win" ? "win" : CC_DRAW.has(mine) ? "draw" : "loss",
        timeClass: g.time_class,
        playedAt: g.end_time * 1000,
        opening: g.eco?.split("/").pop()?.replace(/-/g, " "),
      });
    }
  }
  const r = (k: string) => stats?.[k]?.last?.rating as number | undefined;
  return {
    site: "chesscom",
    username: player.username ?? user,
    url: player.url ?? `https://www.chess.com/member/${name}`,
    ratings: {
      bullet: r("chess_bullet"),
      blitz: r("chess_blitz"),
      rapid: r("chess_rapid"),
      classical: r("chess_daily"),
      puzzle: stats?.tactics?.highest?.rating,
    },
    games,
  };
}

/* ───────────────────────── Lichess ───────────────────────── */

type LiGame = {
  id: string;
  speed: string;
  createdAt: number;
  winner?: "white" | "black";
  status: string;
  variant: string;
  pgn?: string;
  opening?: { name: string };
  players: { white: { user?: { name: string } }; black: { user?: { name: string } } };
};

export async function lichess(user: string): Promise<OnlineProfile | null> {
  const profile = await getJson(`https://lichess.org/api/user/${user}`);
  if (!profile || profile.disabled) return null;
  const ndjson = (await getJson(
    `https://lichess.org/api/games/user/${user}?max=${MAX_GAMES}&pgnInJson=true&opening=true&clocks=false&evals=false`,
    "application/x-ndjson",
  )) as string | null;
  const name = (profile.username as string).toLowerCase();
  const games: OnlineGame[] = (ndjson ?? "")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as LiGame)
    .filter((g) => g.variant === "standard" && g.pgn)
    .map((g) => {
      const white = g.players.white.user?.name ?? "Anonymous";
      const black = g.players.black.user?.name ?? "Anonymous";
      const color = white.toLowerCase() === name ? "w" : "b";
      const result = !g.winner ? "draw" : (g.winner === "white") === (color === "w") ? "win" : "loss";
      return {
        id: `li-${g.id}`,
        url: `https://lichess.org/${g.id}`,
        pgn: g.pgn!,
        white,
        black,
        color,
        result,
        timeClass: g.speed,
        playedAt: g.createdAt,
        opening: g.opening?.name,
      } satisfies OnlineGame;
    });
  const p = (k: string) => profile.perfs?.[k]?.rating as number | undefined;
  return {
    site: "lichess",
    username: profile.username,
    url: `https://lichess.org/@/${profile.username}`,
    ratings: { bullet: p("bullet"), blitz: p("blitz"), rapid: p("rapid"), classical: p("classical"), puzzle: p("puzzle") },
    games,
  };
}
