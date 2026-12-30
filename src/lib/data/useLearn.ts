"use client";

import { NO_LEARN, type Learn } from "@/lib/learn";
import { useSynced } from "./synced";

export function useLearn() {
  return useSynced<Learn>("learn", NO_LEARN);
}
