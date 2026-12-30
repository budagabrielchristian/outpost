"use client";

import { motion, useReducedMotion } from "motion/react";
import { Check, Target } from "lucide-react";
import { ENDLESS, nextStop, type Learn, type Stop } from "@/lib/learn";
import { Piece } from "./ChapterArt";
import { pieceOf } from "./walk";

/**
 * A short piece of the road for the end of a lesson: the piece steps from the stop just finished to the next one.
 * Only a picture; the buttons beside it do the work. Sits on an amber block.
 */
export function RoadStep({ from, learn }: { from?: Stop; learn: Learn }) {
  const reduce = useReducedMotion();
  const next = nextStop(learn);
  const after = next === ENDLESS ? undefined : nextStop({ ...learn, done: { ...learn.done, [next.id]: 0 } });
  const step = from && from.id !== next.id ? from : undefined;
  const was = pieceOf(step?.chapter ?? next.chapter);
  const code = pieceOf(next.chapter);
  const wait = 0.9;
  const square = "relative flex aspect-square max-w-44 min-w-0 flex-1 flex-col justify-between p-2 @md:p-3";
  const name = "display block text-[length:clamp(13px,4.2cqw,24px)] leading-[0.95]";
  return (
    <div aria-hidden className="@container max-w-xl">
      <div className="flex items-center">
        {step && (
          <>
            <div className={`${square} bg-accent-ink text-[#f2a33a]`}>
              <Check strokeWidth={3.5} className="h-5 w-auto self-start @md:h-7" />
              <span className={name}>{step.title}</span>
            </div>
            <span className="h-3 w-[7%] max-w-10 bg-accent-ink" />
          </>
        )}
        <div className={`${square} z-10 bg-[#edeae3]`}>
          <motion.span
            className="relative block h-full w-full"
            initial={reduce ? false : step ? { x: "-125%" } : { y: "-60%", opacity: 0 }}
            animate={{ x: 0, y: 0, opacity: 1 }}
            transition={{ duration: step ? 0.95 : 0.6, delay: step ? wait : 0.6, ease: [0.65, 0, 0.15, 1] }}
          >
            {was !== code && !reduce && (
              <motion.span className="absolute inset-0" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ delay: wait + 0.95, duration: 0.15 }}>
                <Piece code={was} />
              </motion.span>
            )}
            <motion.span
              className="absolute inset-0 origin-bottom"
              initial={was !== code && !reduce ? { opacity: 0, scale: 0.4 } : false}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 14, delay: wait + 1 }}
            >
              <Piece code={code} />
            </motion.span>
          </motion.span>
        </div>
        {after && (
          <>
            <span className="h-3 w-[7%] max-w-10 bg-accent-ink/40" />
            <div className={`${square} border-2 border-accent-ink`}>
              <span className="block h-5 @md:h-7">{after.own && <Target className="h-full w-auto" />}</span>
              <span className={name}>{after.title}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
