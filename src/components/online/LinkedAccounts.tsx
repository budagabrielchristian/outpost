"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ExternalLink, Link2, Loader2, X } from "lucide-react";
import { Button, Card, Input } from "@/components/ui";
import { useSynced } from "@/lib/data/synced";
import { fetchOnline, SITE_LABEL, USERNAME_RE, type LinkedAccounts as Linked, type OnlineProfile, type OnlineSite } from "@/lib/online";

const SITES: OnlineSite[] = ["chesscom", "lichess"];

export function useLinkedAccounts() {
  return useSynced<Linked>("linkedAccounts", {});
}

/** Link a Chess.com and/or Lichess username. Shows ratings once linked. */
export function LinkedAccounts({ compact = false }: { compact?: boolean }) {
  const [linked, setLinked, loaded] = useLinkedAccounts();
  return (
    <Card className={compact ? "p-5" : "p-6"}>
      <div className="flex items-center gap-2.5">
        <Link2 size={17} className="text-accent" />
        <h2 className="font-semibold">Online accounts</h2>
      </div>
      <p className="mt-1 text-sm text-muted">
        Link your Chess.com or Lichess profile. Your coach sees your ratings, and you can review your online games here.
      </p>
      <div className="mt-5 space-y-3">
        {loaded &&
          SITES.map((site) => (
            <SiteRow
              key={site}
              site={site}
              username={linked[site]}
              onLink={(u) => setLinked((l) => ({ ...l, [site]: u }))}
              onUnlink={() =>
                setLinked((l) => {
                  const next = { ...l };
                  delete next[site];
                  return next;
                })
              }
            />
          ))}
      </div>
    </Card>
  );
}

function SiteRow({ site, username, onLink, onUnlink }: { site: OnlineSite; username?: string; onLink: (u: string) => void; onUnlink: () => void }) {
  const [text, setText] = useState("");
  const [state, setState] = useState<{ loading?: boolean; error?: string; profile?: OnlineProfile }>({});

  useEffect(() => {
    if (!username) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetching the linked profile
    setState({ loading: true });
    fetchOnline(site, username)
      .then((profile) => !cancelled && setState({ profile }))
      .catch((e: Error) => !cancelled && setState({ error: e.message }));
    return () => {
      cancelled = true;
    };
  }, [site, username]);

  async function link(e: React.FormEvent) {
    e.preventDefault();
    const u = text.trim();
    if (!USERNAME_RE.test(u)) return setState({ error: "Usernames use letters, numbers, - and _." });
    setState({ loading: true });
    try {
      const profile = await fetchOnline(site, u);
      onLink(profile.username);
      setText("");
    } catch (err) {
      setState({ error: (err as Error).message });
    }
  }

  const p = state.profile;
  return (
    <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">{SITE_LABEL[site]}</span>
        {username && (
          <span className="flex items-center gap-1">
            {p && (
              <a href={p.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted hover:text-text">
                {p.username} <ExternalLink size={12} />
              </a>
            )}
            <button onClick={onUnlink} className="grid h-7 w-7 place-items-center rounded-md text-faint hover:bg-surface-3 hover:text-danger" aria-label={`Unlink ${SITE_LABEL[site]}`}>
              <X size={14} />
            </button>
          </span>
        )}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {username ? (
          <motion.div key="linked" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-2.5">
            {state.loading && <p className="flex items-center gap-2 text-xs text-muted"><Loader2 size={13} className="animate-spin" /> Loading ratings…</p>}
            {state.error && <p className="text-xs text-danger">{state.error}</p>}
            {p && (
              <div className="flex flex-wrap gap-2">
                {(["bullet", "blitz", "rapid", "classical", "puzzle"] as const).map((k) =>
                  p.ratings[k] ? (
                    <span key={k} className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs">
                      <span className="capitalize text-muted">{k === "classical" && site === "chesscom" ? "daily" : k}</span>{" "}
                      <span className="font-semibold tabular">{p.ratings[k]}</span>
                    </span>
                  ) : null,
                )}
                <span className="flex items-center gap-1 px-1 py-1.5 text-xs text-success">
                  <Check size={13} /> {p.games.length} recent games
                </span>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.form key="form" onSubmit={link} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-2.5 flex gap-2">
            <Input
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setState({});
              }}
              placeholder={`${SITE_LABEL[site]} username`}
              className="h-9"
              autoComplete="off"
              spellCheck={false}
            />
            <Button size="sm" className="h-9 shrink-0" disabled={!text.trim() || state.loading}>
              {state.loading ? <Loader2 size={14} className="animate-spin" /> : "Link"}
            </Button>
          </motion.form>
        )}
      </AnimatePresence>
      {!username && state.error && <p className="mt-1.5 text-xs text-danger">{state.error}</p>}
    </div>
  );
}
