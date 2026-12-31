"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { setSoundStyle, type SoundStyle } from "@/lib/sounds";

export type Theme = "dark" | "light";
export type AnimationSpeed = "off" | "fast" | "normal" | "slow";

export type Settings = {
  theme: Theme;
  boardTheme: string;
  sound: boolean;
  volume: number; // 0..1
  soundStyle: SoundStyle;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  animationSpeed: AnimationSpeed;
};

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  boardTheme: "ember",
  sound: true,
  volume: 0.7,
  soundStyle: "felt",
  showCoordinates: true,
  showLegalMoves: true,
  animationSpeed: "normal",
};

export const ANIMATION_MS: Record<AnimationSpeed, number> = {
  off: 0,
  fast: 120,
  normal: 200,
  slow: 320,
};

const STORAGE_KEY = "outpost.settings";

type Ctx = {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
};

const SettingsContext = createContext<Ctx | null>(null);

function readStored(): Settings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  // Hydrate from localStorage after mount (the theme itself is applied
  // before paint by the inline script in the root layout).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from storage
    setSettings(readStored());
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", settings.theme === "light" ? "#edeae3" : "#12110f");
  }, [settings.theme]);

  useEffect(() => setSoundStyle(settings.soundStyle), [settings.soundStyle]);

  const update = useCallback((patch: Partial<Settings>) => {
    const root = document.documentElement;
    // A new theme wipes down over the old one, where the browser can do it.
    if (patch.theme && patch.theme !== root.dataset.theme && "startViewTransition" in document) {
      root.classList.add("theme-wipe");
      const wipe = document.startViewTransition(() => {
        root.dataset.theme = patch.theme;
        flushSync(() => apply(patch));
      });
      void wipe.finished.finally(() => root.classList.remove("theme-wipe"));
    } else apply(patch);

    function apply(change: Partial<Settings>) {
      setSettings((prev) => {
        const next = { ...prev, ...change };
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          /* storage full or disabled */
        }
        return next;
      });
    }
  }, []);

  return <SettingsContext.Provider value={{ settings, update }}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside <SettingsProvider>");
  return ctx;
}

/** Inline script that sets the theme before first paint (no flash). */
export const THEME_BOOT_SCRIPT = `(function(){try{var s=JSON.parse(localStorage.getItem('${STORAGE_KEY}')||'{}');document.documentElement.dataset.theme=s.theme==='light'?'light':'dark';}catch(e){document.documentElement.dataset.theme='dark';}})();`;
