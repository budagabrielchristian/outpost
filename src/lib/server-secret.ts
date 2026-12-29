import "server-only";

/** Proves to the database that a write comes from the Boardside server (see migration 0005). */
export function serverSecret() {
  const s = process.env.OUTPOST_SERVER_SECRET;
  if (!s) throw new Error("OUTPOST_SERVER_SECRET is missing from .env.local");
  return s;
}
