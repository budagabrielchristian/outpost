import "server-only";
import type { NextRequest } from "next/server";

const hits = new Map<string, number[]>();

/**
 * Simple per-visitor limit kept in this server's memory: `max` requests per `windowMs`.
 * Good enough for one server; a hosted setup with many instances would move this to a shared store.
 */
export function rateLimited(request: NextRequest, bucket: string, max: number, windowMs: number) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return recent.length > max;
}
