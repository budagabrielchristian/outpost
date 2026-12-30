"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Moon, Sun, Volume2 } from "lucide-react";
import { Board } from "@/components/board/Board";
import { Button, Card, PageHeader } from "@/components/ui";
import { useRatings } from "@/lib/data/progress";
import { syncAllLocal } from "@/lib/data/synced";
import { useSession } from "@/lib/data/session";
import { formatRating, NEW_RATING } from "@/lib/rating";
import { BOARD_THEMES } from "@/lib/board-themes";
import { useSettings, type AnimationSpeed } from "@/lib/settings";
import { useGame } from "@/lib/chess/useGame";
import { playSound, setSoundStyle, SOUND_STYLES } from "@/lib/sounds";

export function SettingsPanel() {
  const { settings, update } = useSettings();
  const game = useGame();

  return (
    <div className="mx-auto max-w-5xl p-5 md:p-10">
      <PageHeader title="Settings" subtitle="Saved on this device." />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="space-y-5">
          <Section title="Appearance">
            <Row label="Theme">
              <Segmented
                value={settings.theme}
                onChange={(theme) => update({ theme })}
                options={[
                  { value: "dark", label: "Dark", icon: <Moon size={14} /> },
                  { value: "light", label: "Light", icon: <Sun size={14} /> },
                ]}
                id="theme"
              />
            </Row>
            <Row label="Board" stacked>
              <div className="flex flex-wrap gap-2.5">
                {BOARD_THEMES.map((t) => {
                  const active = settings.boardTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => update({ boardTheme: t.id })}
                      className={`group flex flex-col items-center gap-1.5 rounded-lg p-1.5 transition-colors ${active ? "bg-accent-soft" : "hover:bg-surface-2"}`}
                    >
                      <span
                        className={`grid h-12 w-12 grid-cols-2 overflow-hidden rounded-md ring-2 transition-all ${active ? "ring-accent" : "ring-transparent"}`}
                      >
                        <span style={{ background: t.light }} />
                        <span style={{ background: t.dark }} />
                        <span style={{ background: t.dark }} />
                        <span style={{ background: t.light }} />
                      </span>
                      <span className={`text-xs ${active ? "text-accent" : "text-muted"}`}>{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </Row>
            <Row label="Coordinates">
              <Toggle checked={settings.showCoordinates} onChange={(v) => update({ showCoordinates: v })} />
            </Row>
            <Row label="Show legal moves">
              <Toggle checked={settings.showLegalMoves} onChange={(v) => update({ showLegalMoves: v })} />
            </Row>
            <Row label="Piece animation">
              <Segmented<AnimationSpeed>
                value={settings.animationSpeed}
                onChange={(animationSpeed) => update({ animationSpeed })}
                options={[
                  { value: "off", label: "Off" },
                  { value: "fast", label: "Fast" },
                  { value: "normal", label: "Normal" },
                  { value: "slow", label: "Slow" },
                ]}
                id="anim"
              />
            </Row>
          </Section>

          <Section title="Sound">
            <Row label="Move sounds">
              <Toggle checked={settings.sound} onChange={(v) => update({ sound: v })} />
            </Row>
            <Row label="Style">
              <Segmented
                value={settings.soundStyle}
                onChange={(soundStyle) => {
                  update({ soundStyle });
                  setSoundStyle(soundStyle);
                  if (settings.sound) playSound("capture", settings.volume);
                }}
                options={SOUND_STYLES}
                id="sound-style"
              />
            </Row>
            <Row label="Volume">
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.volume}
                  disabled={!settings.sound}
                  onChange={(e) => update({ volume: Number(e.target.value) })}
                  className="w-36 accent-[var(--accent)] disabled:opacity-40"
                  aria-label="Volume"
                />
                <button
                  onClick={() => playSound("capture", settings.volume)}
                  disabled={!settings.sound}
                  className="grid h-8 w-8 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40"
                  aria-label="Test sound"
                  title="Test sound"
                >
                  <Volume2 size={16} />
                </button>
              </div>
            </Row>
          </Section>

          <Section title="Progress">
            <ResetBotRating />
            <SyncStatus />
          </Section>
        </div>

        <Card className="p-4 lg:sticky lg:top-10">
          <p className="mb-3 text-xs font-medium text-faint">Preview · try a move</p>
          <Board fen={game.fen} lastMove={game.lastMove} onMove={game.move} />
          <button onClick={game.reset} className="mt-3 w-full text-center text-xs text-muted hover:text-text">
            Reset position
          </button>
        </Card>
      </div>
    </div>
  );
}

/** Puts the bot rating back to the starting value. Puzzles, XP and games are left alone. */
function ResetBotRating() {
  const [ratings, setRatings, loaded] = useRatings();
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const isNew = ratings.bots.games === 0 && ratings.bots.r === NEW_RATING.r;

  function reset() {
    setRatings((r) => ({ ...r, bots: NEW_RATING }));
    setConfirming(false);
    setDone(true);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
      <span>
        <span className="block text-sm">Bot rating</span>
        <span className="block text-xs text-muted">
          {loaded ? (done ? `Reset to ${NEW_RATING.r}.` : `Now ${formatRating(ratings.bots)}. Starts again at ${NEW_RATING.r}; puzzles and XP stay.`) : " "}
        </span>
      </span>
      <AnimatePresence mode="wait" initial={false}>
        {confirming ? (
          <motion.div key="confirm" initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button size="sm" className="!border-danger/50 !text-danger" onClick={reset}>
              Reset rating
            </Button>
          </motion.div>
        ) : (
          <motion.div key="ask" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Button size="sm" onClick={() => setConfirming(true)} disabled={!loaded || isNew}>
              Reset
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

type SyncState = { tone: "ok" | "warn" | "wait"; text: string };

/** Checks, from this browser, that progress reaches the account in Supabase. */
function SyncStatus() {
  const { supabase, userId } = useSession();
  const [state, setState] = useState<SyncState>({ tone: "wait", text: "Checking…" });

  useEffect(() => {
    let cancelled = false;
    const set = (s: SyncState) => !cancelled && setState(s);
    async function check() {
      if (!supabase) return set({ tone: "warn", text: "Accounts aren't connected in this browser. Refresh the page." });
      if (userId === undefined) return;
      if (userId === null) {
        const { data, error } = await supabase.auth.getSession();
        return set({
          tone: "warn",
          text: error
            ? `Not signed in here: ${error.message}`
            : data.session
              ? "Signed in, but this tab hasn't picked it up. Refresh the page."
              : "Playing as a guest: progress stays in this browser. Sign in to save it to your account.",
        });
      }
      const write = await supabase
        .from("user_data")
        .upsert({ user_id: userId, key: "sync-check", value: { at: new Date().toISOString() }, updated_at: new Date().toISOString() });
      if (write.error) return set({ tone: "warn", text: `Can't save to your account: ${write.error.message} (${write.error.code ?? "?"})` });
      await syncAllLocal(supabase, userId);
      const { count, error } = await supabase.from("user_data").select("key", { count: "exact", head: true }).eq("user_id", userId);
      if (error) return set({ tone: "warn", text: `Can't read your account: ${error.message}` });
      set({ tone: "ok", text: `Saving to your account (${(count ?? 1) - 1} items synced).` });
    }
    void check();
    return () => {
      cancelled = true;
    };
  }, [supabase, userId]);

  return (
    <div className="flex items-center justify-between gap-4 px-5 py-4">
      <span className="text-sm">Account sync</span>
      <span className={`flex items-center gap-2 text-right text-xs ${state.tone === "warn" ? "text-danger" : "text-muted"}`}>
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${
            state.tone === "ok" ? "bg-success" : state.tone === "warn" ? "bg-danger" : "bg-faint"
          }`}
        />
        {state.text}
      </span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <h2 className="border-b border-line px-5 py-3.5 text-sm font-semibold">{title}</h2>
      <div className="divide-y divide-line">{children}</div>
    </Card>
  );
}

function Row({ label, children, stacked }: { label: string; children: React.ReactNode; stacked?: boolean }) {
  return (
    <div className={`flex gap-4 px-5 py-4 ${stacked ? "flex-col" : "items-center justify-between"}`}>
      <span className="text-sm">{label}</span>
      {children}
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-accent" : "bg-surface-3"}`}
    >
      <motion.span
        className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow"
        animate={{ x: checked ? 20 : 0 }}
        transition={{ type: "spring", stiffness: 700, damping: 35 }}
      />
    </button>
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
  id,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  id: string;
}) {
  return (
    <div className="flex rounded-lg border border-line bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`relative flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] transition-colors ${value === o.value ? "text-text" : "text-muted hover:text-text"}`}
        >
          {value === o.value && (
            <motion.span
              layoutId={`seg-${id}`}
              className="absolute inset-0 rounded-md bg-surface shadow-sm ring-1 ring-line"
              transition={{ type: "spring", stiffness: 600, damping: 40 }}
            />
          )}
          <span className="relative flex items-center gap-1.5">
            {o.icon}
            {o.label}
          </span>
        </button>
      ))}
    </div>
  );
}
