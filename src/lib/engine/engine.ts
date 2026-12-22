"use client";

/**
 * Stockfish (GPL-3, loaded as a separate web worker from /engine/stockfish.js)
 * driven over UCI. One search runs at a time per engine; searches queue up.
 */

export type EngineLine = {
  multipv: number;
  depth: number;
  /** Centipawns from White's point of view (undefined when mate is found). */
  cp?: number;
  /** Moves to mate from White's point of view: positive = White mates. */
  mate?: number;
  pv: string[]; // UCI moves
};

export type SearchOptions = {
  depth?: number;
  movetime?: number;
  multipv?: number;
  /** Limit strength to an Elo (1320–3190). */
  elo?: number;
  /** Skill Level 0–20. */
  skill?: number;
  onInfo?: (lines: EngineLine[]) => void;
};

export type SearchResult = { bestmove: string | null; lines: EngineLine[] };

type Job = {
  fen: string;
  opts: SearchOptions;
  resolve: (r: SearchResult) => void;
};

export class Engine {
  private worker: Worker;
  private ready: Promise<void>;
  private listeners = new Set<(line: string) => void>();
  private queue: Job[] = [];
  private running: Job | null = null;
  /** False until the engine confirms (readyok) it has finished everything sent before this job. */
  private synced = true;
  /** The running job was cancelled before its search began. */
  private dropRunning = false;
  private lines = new Map<number, EngineLine>();
  private whiteToMove = true;

  constructor() {
    this.worker = new Worker("/engine/stockfish.js");
    this.worker.onmessage = (e: MessageEvent) => {
      const line = typeof e.data === "string" ? e.data : "";
      if (line) this.listeners.forEach((l) => l(line));
    };
    this.ready = new Promise((resolve) => {
      const onLine = (line: string) => {
        if (line === "uciok") this.send("isready");
        if (line === "readyok") {
          this.listeners.delete(onLine);
          resolve();
        }
      };
      this.listeners.add(onLine);
      this.send("uci");
    });
    this.listeners.add((line) => this.handle(line));
  }

  private send(cmd: string) {
    this.worker.postMessage(cmd);
  }

  /** Analyse a position. Resolves when the engine reports its best move. */
  search(fen: string, opts: SearchOptions = {}): Promise<SearchResult> {
    return new Promise((resolve) => {
      this.queue.push({ fen, opts, resolve });
      void this.pump();
    });
  }

  /** Stop the current search and drop queued ones (they resolve with no move). */
  cancelAll() {
    for (const job of this.queue) job.resolve({ bestmove: null, lines: [] });
    this.queue = [];
    if (this.running && !this.synced) this.dropRunning = true;
    else if (this.running) this.send("stop");
  }

  private async pump() {
    if (this.running || !this.queue.length) return;
    const job = this.queue.shift()!;
    this.running = job;
    await this.ready;
    const { opts } = job;
    this.lines = new Map();
    this.whiteToMove = job.fen.split(" ")[1] !== "b";
    const limit = opts.elo !== undefined;
    this.send(`setoption name UCI_LimitStrength value ${limit}`);
    if (limit) this.send(`setoption name UCI_Elo value ${Math.round(Math.min(3190, Math.max(1320, opts.elo!)))}`);
    this.send(`setoption name Skill Level value ${opts.skill ?? 20}`);
    this.send(`setoption name MultiPV value ${opts.multipv ?? 1}`);
    // A stopped search can still be printing its answer. Wait for readyok first, so that answer
    // is never taken as this position's (it would shift every result by one move).
    this.synced = false;
    this.dropRunning = false;
    this.send("isready");
  }

  private go(job: Job) {
    const { opts } = job;
    this.send(`position fen ${job.fen}`);
    const go = opts.depth ? `go depth ${opts.depth}` : `go movetime ${opts.movetime ?? 1000}`;
    this.send(opts.depth && opts.movetime ? `go depth ${opts.depth} movetime ${opts.movetime}` : go);
  }

  private handle(line: string) {
    const job = this.running;
    if (!job) return;
    if (!this.synced) {
      // Anything before readyok belongs to an earlier search.
      if (line === "readyok") {
        this.synced = true;
        if (this.dropRunning) {
          this.running = null;
          job.resolve({ bestmove: null, lines: [] });
          void this.pump();
        } else this.go(job);
      }
      return;
    }
    if (line.startsWith("info") && line.includes(" pv ")) {
      const parsed = parseInfo(line, this.whiteToMove);
      if (parsed) {
        this.lines.set(parsed.multipv, parsed);
        job.opts.onInfo?.(this.sortedLines());
      }
    } else if (line.startsWith("bestmove")) {
      const move = line.split(" ")[1];
      this.running = null;
      job.resolve({ bestmove: move && move !== "(none)" ? move : null, lines: this.sortedLines() });
      void this.pump();
    }
  }

  private sortedLines() {
    return [...this.lines.values()].sort((a, b) => a.multipv - b.multipv);
  }

  terminate() {
    this.cancelAll();
    this.worker.terminate();
  }
}

function parseInfo(line: string, whiteToMove: boolean): EngineLine | null {
  const parts = line.split(" ");
  const get = (key: string) => {
    const i = parts.indexOf(key);
    return i >= 0 ? parts[i + 1] : undefined;
  };
  const scoreIdx = parts.indexOf("score");
  if (scoreIdx < 0) return null;
  const kind = parts[scoreIdx + 1];
  const raw = Number(parts[scoreIdx + 2]);
  const sign = whiteToMove ? 1 : -1;
  const pvIdx = parts.indexOf("pv");
  return {
    multipv: Number(get("multipv") ?? 1),
    depth: Number(get("depth") ?? 0),
    cp: kind === "cp" ? raw * sign : undefined,
    mate: kind === "mate" ? raw * sign : undefined,
    pv: pvIdx >= 0 ? parts.slice(pvIdx + 1) : [],
  };
}

const engines = new Map<string, Engine>();

/** A shared engine per purpose ("play", "analysis", ...), created on first use. */
export function getEngine(name = "main") {
  let e = engines.get(name);
  if (!e) {
    e = new Engine();
    engines.set(name, e);
  }
  return e;
}

/* ───────────────────────── evaluation helpers ───────────────────────── */

/** A line's score as centipawns for White, with mates mapped to ±(10000 − distance). */
export function lineScore(l: Pick<EngineLine, "cp" | "mate">): number {
  if (l.mate !== undefined) return l.mate > 0 ? 10000 - l.mate : l.mate < 0 ? -10000 - l.mate : 0;
  return l.cp ?? 0;
}

/** Winning chances 0–100 for White (Lichess formula). */
export function winPercent(score: number): number {
  if (score >= 9000) return 100;
  if (score <= -9000) return 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score)) - 1);
}

export function formatScore(score: number): string {
  if (Math.abs(score) >= 9000) {
    const n = 10000 - Math.abs(score);
    return `${score > 0 ? "" : "-"}M${n}`;
  }
  const pawns = score / 100;
  return `${pawns > 0 ? "+" : ""}${pawns.toFixed(1)}`;
}
