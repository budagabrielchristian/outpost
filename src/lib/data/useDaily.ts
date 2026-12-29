"use client";

import { useSynced } from "./synced";
import { NO_DAILY, type Daily } from "@/lib/daily";

export function useDaily() {
  return useSynced<Daily>("daily", NO_DAILY);
}
