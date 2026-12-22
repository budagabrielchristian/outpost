/** Coach lessons: shapes shared by the server, the lesson room and the student's views. */

export const LESSON_LENGTHS = [30, 45, 60, 90] as const;

export const BLOCK_KINDS = ["warmup", "review", "tactics", "opening", "endgame", "strategy", "play", "wrapup"] as const;
export type LessonBlockKind = (typeof BLOCK_KINDS)[number];

export const BLOCK_LABEL: Record<LessonBlockKind, string> = {
  warmup: "Warm-up",
  review: "Game review",
  tactics: "Tactics",
  opening: "Openings",
  endgame: "Endgames",
  strategy: "Strategy",
  play: "Practice game",
  wrapup: "Wrap-up",
};

/** A position from the student's own games where they went wrong. */
export type LessonPosition = {
  id: string;
  fen: string;
  played: string;
  best: string | null;
  /** Which game it came from, e.g. "vs Mira · 12 Dec · move 18". */
  source: string;
};

export type LessonBlock = {
  minutes: number;
  title: string;
  kind: LessonBlockKind;
  goal: string;
  steps: string[];
  positions: LessonPosition[];
};

export type LessonPlan = {
  version: 1;
  generatedAt: string;
  summary: string;
  weaknesses: { title: string; evidence: string }[];
  blocks: LessonBlock[];
  homework: string[];
};

export type LessonStatus = "planned" | "live" | "done";

export type Lesson = {
  id: string;
  coach_id: string;
  student_id: string;
  scheduled_at: string;
  duration_min: number;
  focus: string | null;
  status: LessonStatus;
  plan: LessonPlan | null;
  notes: string | null;
  homework: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
};

export const fmtLessonDate = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Homework text as separate tasks (one per line, bullets and numbers removed). */
export function homeworkTasks(text: string | null | undefined): string[] {
  return (text ?? "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[•\-*]|\d+[.)])\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 30);
}

/** Ticked homework, per lesson: { [lessonId]: task indexes }. Saved for the student (synced key "lessonChecks"). */
export type LessonChecks = Record<string, number[]>;
