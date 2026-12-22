"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Globe, Loader2 } from "lucide-react";
import { Card, buttonClass } from "@/components/ui";
import { useLinkedAccounts } from "./LinkedAccounts";
import { fetchOnline, SITE_LABEL, type OnlineGame, type OnlineSite } from "@/lib/online";

type Row = OnlineGame & { site: OnlineSite };

/** Recent games from the linked Chess.com / Lichess accounts. */
export function OnlineGames({ onPick, className = "" }: { onPick: (g: OnlineGame) => void; className?: string }) {
  const [linked, , loaded] = useLinkedAccounts();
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
        <div className="flex flex-1 flex-wrap items-center justify-between gap-3 pt-3">
          <p className="text-sm text-muted">Link your Chess.com or Lichess account to review your online games here.</p>
          <Link href="/account" className={buttonClass("secondary", "sm")}>
            Link an account
          </Link>
        </div>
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
