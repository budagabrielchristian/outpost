"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { askInstall, installWay, watchInstall } from "@/lib/install";

const STEPS = {
  ios: ["Tap the Share button in your browser.", "Scroll down and tap Add to Home Screen.", "Tap Add."],
  android: ["Open your browser's menu.", "Tap Install app or Add to Home screen.", "Tap Install."],
};

/** Puts Boardside on the home screen. Shows nothing where that is not possible, or already done. */
export function InstallApp() {
  const way = useSyncExternalStore(watchInstall, installWay, () => null);
  const [open, setOpen] = useState(false);
  const stepsId = useId();
  if (!way) return null;

  const steps = way === "prompt" ? null : STEPS[way];
  return (
    <div className="mb-8">
      <button
        type="button"
        onClick={() => (steps ? setOpen((o) => !o) : void askInstall())}
        aria-expanded={steps ? open : undefined}
        aria-controls={steps ? stepsId : undefined}
        className="btn btn-secondary flex h-12 w-full items-center justify-center gap-2 text-sm font-semibold"
      >
        <Download size={18} strokeWidth={1.8} aria-hidden />
        Get the app
      </button>
      {steps && (
        <ol id={stepsId} hidden={!open} className="mt-4 list-decimal space-y-2 pl-5 text-[15px] leading-6 marker:font-semibold marker:text-accent">
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      )}
    </div>
  );
}
