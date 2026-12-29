"use client";

import { useEffect, useState } from "react";
import { Globe, Loader2 } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { useLinkedAccounts } from "./LinkedAccounts";
import { fetchOnline, SITE_LABEL, USERNAME_RE, type OnlineGame, type OnlineSite } from "@/lib/online";

type Row = OnlineGame & { site: OnlineSite };

/** Recent games from the linked Chess.com / Lichess accounts. */
export function OnlineGames({ onPick, className = "" }: { onPick: (g: OnlineGame) => void; className?: string }) {
  const [linked, setLinked, loaded] = useLinkedAccounts();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sites = (Object.keys(linked) as OnlineSite[]).filter((s) => linked[s]);
  const key = sites.map((s) => `${s}:${linked[s]}`).join(",");

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    Promise.allSettled(key.split(",").map((pair) => {
      const [site, user] = pair.split(":") as [OnlineSite, string];
      return fetchOnline(site, user).then((p) => p.games.map((g) => ({ ...g, site })));
    })).then((results) => {
      if (cancelled) return;
      const ok = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
      setRows(ok.sort((a, b) => b.playedAt - a.playedAt));
      setError(results.some((r) => r.status === "rejected") ? "One of your accounts didn't load." : null);
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  if (!loaded) return null;

  return (
    <Card className={`flex flex-col p-5 ${className}`}>
      <div className="flex items-center gap-2.5">
        <Globe size={17} className="text-accent" />
        <h2 className="font-semibold">Your online games</h2>
        {sites.length > 0 && <span className="text-xs text-muted">{sites.map((s) => SITE_LABEL[s]).join(" · ")}</span>}
      </div>
      {sites.length === 0 ? (
        <FindGames onFound={(site, user) => setLinked((l) => ({ ...l, [site]: user }))} />
      ) : rows === null ? (
        <div className="space-y-2 pt-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-11 rounded-lg" />
          ))}
          <p className="flex items-center gap-2 pt-1 text-xs text-faint">
            <Loader2 size={12} className="animate-spin" /> Fetching your games…
          </p>
        </div>
      ) : (
        <>
          {error && <p className="mt-2 text-xs text-danger">{error}</p>}
          <div className="mt-3 -mx-2 max-h-[360px] divide-y divide-line overflow-y-auto">
            {rows.length === 0 && <p className="px-2 py-6 text-center text-sm text-faint">No recent games found.</p>}
            {rows.map((g) => (
              <button key={g.id} onClick={() => onPick(g)} className="flex w-full items-center gap-3 px-2 py-2.5 text-left transition-colors hover:bg-surface-2">
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-md text-xs font-bold ${
                    g.result === "win" ? "bg-success/15 text-success" : g.result === "loss" ? "bg-danger/15 text-danger" : "bg-surface-3 text-muted"
                  }`}
                >
                  {g.result === "win" ? "W" : g.result === "loss" ? "L" : "D"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">vs {g.color === "w" ? g.black : g.white}</span>
                  <span className="block truncate text-xs text-muted">
                    {SITE_LABEL[g.site]} · <span className="capitalize">{g.timeClass}</span> ·{" "}
                    {new Date(g.playedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                    {g.opening ? ` · ${g.opening}` : ""}
                  </span>
                </span>
                <span className="text-xs font-medium text-accent">Review</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

/** Asks for a username and fetches that player's public games. */
function FindGames({ onFound }: { onFound: (site: OnlineSite, user: string) => void }) {
  const [site, setSite] = useState<OnlineSite>("chesscom");
  const [user, setUser] = useState("");
  const [state, setState] = useState<{ loading?: boolean; error?: string }>({});
  return (
    <form
      className="pt-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const u = user.trim();
        if (!USERNAME_RE.test(u)) return setState({ error: "Usernames use letters, numbers, - and _." });
        setState({ loading: true });
        try {
          onFound(site, (await fetchOnline(site, u)).username);
        } catch (err) {
          setState({ error: (err as Error).message });
        }
      }}
    >
      <label htmlFor="online-user" className="text-sm text-muted">
        Enter your username and pick one of your recent games.
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <select
          value={site}
          onChange={(e) => setSite(e.target.value as OnlineSite)}
          aria-label="Site"
          className="h-10 border border-line-strong bg-surface px-3 text-sm focus:border-accent focus:outline-none"
        >
          {(Object.keys(SITE_LABEL) as OnlineSite[]).map((s) => (
            <option key={s} value={s}>
              {SITE_LABEL[s]}
            </option>
          ))}
        </select>
        <input
          id="online-user"
          value={user}
          onChange={(e) => setUser(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          className="h-10 min-w-40 flex-1 border border-line-strong bg-surface px-3 text-sm focus:border-accent focus:outline-none"
        />
        <Button type="submit" disabled={!user.trim() || state.loading}>
          {state.loading ? "Looking…" : "Find my games"}
        </Button>
      </div>
      {state.error && <p className="mt-2 text-sm text-danger">{state.error}</p>}
    </form>
  );
}
