/** Shapes shared by the /api/online route and the pages that use it. */

export type OnlineSite = "chesscom" | "lichess";

export const SITE_LABEL: Record<OnlineSite, string> = { chesscom: "Chess.com", lichess: "Lichess" };

export type OnlineGame = {
  id: string;
  url: string;
  pgn: string;
  white: string;
  black: string;
  /** From the linked player's side. */
  color: "w" | "b";
  result: "win" | "loss" | "draw";
  timeClass: string;
  playedAt: number;
  opening?: string;
};

export type OnlineProfile = {
  site: OnlineSite;
  username: string;
  url: string;
  ratings: Partial<Record<"bullet" | "blitz" | "rapid" | "classical" | "puzzle", number>>;
  games: OnlineGame[];
};

export type LinkedAccounts = Partial<Record<OnlineSite, string>>;

export const USERNAME_RE = /^[A-Za-z0-9_-]{2,30}$/;

export async function fetchOnline(site: OnlineSite, username: string): Promise<OnlineProfile> {
  const res = await fetch(`/api/online?site=${site}&user=${encodeURIComponent(username)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Couldn't load that profile.");
  return data as OnlineProfile;
}
