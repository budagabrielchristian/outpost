"use client";

import { useSynced } from "@/lib/data/synced";
import { parsePreset } from "@/lib/preset-avatar";

/** The player's own coach: a name and a picture. Saved with their account, seen by them alone. */
export type MyCoach = { name: string; picture: string };

export const MAX_COACH_NAME = 24;
const DEFAULT: MyCoach = { name: "", picture: "preset:bN:amber" };

/** A piece picture, or a small image kept inside the setting itself, so it never gets a public address. */
const isPicture = (p: unknown): p is string => typeof p === "string" && (!!parsePreset(p) || (/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(p) && p.length < 120_000));

export function useMyCoach() {
  const [saved, save, loaded] = useSynced<MyCoach>("myCoach", DEFAULT);
  const name = (typeof saved?.name === "string" ? saved.name : "").trim().slice(0, MAX_COACH_NAME);
  const coach: MyCoach = { name: name || "Your coach", picture: isPicture(saved?.picture) ? saved.picture : DEFAULT.picture };
  return { coach, named: name, save: (patch: Partial<MyCoach>) => save((now) => ({ ...DEFAULT, ...now, ...patch })), loaded };
}
