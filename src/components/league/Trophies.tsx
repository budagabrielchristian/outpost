"use client";

import { motion } from "motion/react";
import { Crown, Gem, Medal, Shield, Trophy } from "lucide-react";
import { Card } from "@/components/ui";
import { DIVISIONS, TOP, type Trophy as TrophyT } from "@/lib/league-shared";

export function DivisionIcon({ division, size = 18 }: { division: number; size?: number }) {
  const Icon = division === TOP ? Crown : division === TOP - 1 ? Gem : division >= 3 ? Medal : Shield;
  return <Icon size={size} style={{ color: DIVISIONS[division].color }} />;
}

export function TrophyCabinet({ trophies, title = "Trophies" }: { trophies: TrophyT[]; title?: string }) {
  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <Trophy size={16} className="text-accent" /> {title}
        {trophies.length > 0 && <span className="text-sm font-normal text-muted">{trophies.length}</span>}
      </h2>
      {trophies.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Win your division, get promoted or have a perfect week to earn your first one.</p>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {[...trophies].reverse().map((t, i) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.05 }}
              className="rounded-xl border border-line bg-surface-2/50 p-3"
              title={t.detail}
            >
              <DivisionIcon division={t.division} size={18} />
              <p className="mt-1.5 text-[13px] font-medium leading-tight">{t.title}</p>
              <p className="mt-0.5 text-[11px] text-faint">{t.week.replace("-W", " · week ")}</p>
            </motion.div>
          ))}
        </div>
      )}
    </Card>
  );
}

