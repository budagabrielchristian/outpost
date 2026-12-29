import { AnimatedNumber } from "@/components/fx/AnimatedNumber";
import { InView } from "@/components/fx/InView";
import { PHASE_GAP, type OpeningRow, type PhaseRow, type ThemeRow } from "@/lib/strengths";

/*
 * One colour rule in every chart here: amber is what needs work, bone (ink in the light theme) is fine.
 * Every value is also written out, so nothing depends on colour or on hovering.
 */

const pct = (x: number) => `${Math.round(x * 100)}%`;

function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute bottom-full left-0 z-10 mb-1 hidden whitespace-nowrap border border-line-strong bg-bg px-2.5 py-1.5 text-xs text-muted group-hover:block group-focus-visible:block"
    >
      {children}
    </span>
  );
}

/** Solve rate per puzzle theme, weakest first, against the player's own usual rate. */
export function ThemeChart({ rows, usual }: { rows: ThemeRow[]; usual: number }) {
  const sorted = [...rows].sort((a, b) => a.rate - b.rate);
  const weak = (t: ThemeRow) => t.rate < usual - 0.05;
  return (
    <InView className="grid grid-cols-[minmax(6.5rem,auto)_1fr] gap-x-4">
      <span />
      <div className="relative h-7 text-xs text-muted">
        <span className="absolute bottom-1 -translate-x-1/2 whitespace-nowrap" style={{ left: `${Math.min(86, Math.max(14, usual * 90))}%` }}>
          Overall {pct(usual)}
        </span>
      </div>
      <ul className="col-span-2 grid grid-cols-subgrid" aria-label="Puzzles solved by theme, weakest first">
        {sorted.map((t, i) => (
          <li key={t.id} tabIndex={0} style={{ "--i": i } as React.CSSProperties} className="group relative col-span-2 grid grid-cols-subgrid items-center py-[5px] text-sm">
            <span className={weak(t) ? "font-semibold" : "text-muted"}>{t.label}</span>
            <span className="relative flex h-4 items-center">
              <span className={`grow-x h-full ${weak(t) ? "bg-mark" : "bg-mark-ok"} group-hover:opacity-80`} style={{ width: `${Math.max(0.5, t.rate * 90)}%` }} />
              <span className="grow-label relative z-[1] ml-1 bg-bg px-1 text-xs font-medium tabular">{pct(t.rate)}</span>
              {/* The overall rate, drawn row by row so it runs the full height of the plot. */}
              <span className="pointer-events-none absolute -inset-y-[5px] border-l-[1.5px] border-dashed border-muted" style={{ left: `${usual * 90}%` }} />
              <Tip>
                <strong className="text-text">
                  {t.solved} of {t.tries}
                </strong>{" "}
                solved
              </Tip>
            </span>
          </li>
        ))}
      </ul>
    </InView>
  );
}

/** Accuracy in each part of the game. The weakest part gets the amber block. */
export function PhaseFigures({ rows }: { rows: PhaseRow[] }) {
  const low = Math.min(...rows.map((r) => r.accuracy));
  const gap = Math.max(...rows.map((r) => r.accuracy)) - low;
  return (
    <dl className="grid border border-line sm:grid-flow-col sm:auto-cols-fr">
      {rows.map((r) => {
        const weak = gap >= PHASE_GAP && r.accuracy === low;
        return (
          <div key={r.id} className={`p-5 ${weak ? "bg-accent text-accent-ink" : "border-line not-first:border-t sm:not-first:border-t-0 sm:not-first:border-l"}`}>
            <dt className="text-sm font-medium">{r.label}</dt>
            <dd className="display mt-3 text-6xl tabular"><AnimatedNumber value={r.accuracy} suffix="%" /></dd>
            <dd className={`mt-3 text-sm ${weak ? "" : "text-muted"}`}>
              {r.errors} {r.errors === 1 ? "mistake" : "mistakes"} in {r.moves} moves
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

const PARTS = [
  { key: "win", label: "Won", cls: "bg-mark-ok" },
  { key: "draw", label: "Drew", cls: "bg-mark-mid" },
  { key: "loss", label: "Lost", cls: "bg-mark" },
] as const;

/** Results per opening. Bar length is the number of games, so one lucky game never looks like a pattern. */
export function OpeningChart({ rows }: { rows: OpeningRow[] }) {
  const max = Math.max(...rows.map((r) => r.games));
  return (
    <InView>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted" aria-label="Colours">
        {PARTS.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 ${p.cls}`} /> {p.label}
          </li>
        ))}
      </ul>
      <ul className="mt-4 space-y-4">
        {rows.map((r, i) => (
          <li style={{ "--i": i } as React.CSSProperties} key={`${r.color}${r.slot}${r.name}`} tabIndex={0} className="group relative">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">
                <span className="font-medium">{r.name}</span> <span className="text-muted">as {r.color === "w" ? "White" : "Black"}</span>
              </span>
              <span className="shrink-0 font-medium tabular">{pct(r.score)}</span>
            </div>
            <div className="grow-x mt-1.5 flex h-4 gap-[2px] group-hover:opacity-80" style={{ width: `${(r.games / max) * 100}%` }}>
              {PARTS.map((p) => (r[p.key] ? <span key={p.key} className={p.cls} style={{ flexGrow: r[p.key], flexBasis: 0 }} /> : null))}
            </div>
            <Tip>
              <strong className="text-text">
                {r.win} won, {r.draw} drawn, {r.loss} lost
              </strong>
            </Tip>
          </li>
        ))}
      </ul>
    </InView>
  );
}
