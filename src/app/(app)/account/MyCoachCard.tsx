"use client";

import { useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { Camera, Crown } from "lucide-react";
import { Avatar } from "@/components/shell/Sidebar";
import { Button, Card, Input } from "@/components/ui";
import { MAX_COACH_NAME, useMyCoach } from "@/lib/my-coach";
import { AvatarCropper } from "./AvatarCropper";
import { PresetPicker } from "./PresetPicker";

/** Name and picture for the coach that explains your games. `ownPicture`: may also upload one (site owner only). */
export function MyCoachCard({ ownPicture }: { ownPicture: boolean }) {
  const { coach, named, save, loaded } = useMyCoach();
  const [draft, setDraft] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const name = draft ?? named;

  async function keep(blob: Blob) {
    const reader = new FileReader();
    reader.onload = () => {
      save({ picture: String(reader.result) });
      setFile(null);
    };
    reader.onerror = () => setFile(null);
    reader.readAsDataURL(blob);
  }

  return (
    <div id="my-coach" className="scroll-mt-8">
      <Card className="p-6">
        <AnimatePresence>{file && <AvatarCropper key="crop" file={file} onCancel={() => setFile(null)} onSave={keep} />}</AnimatePresence>
        <h2 className="font-semibold">Your AI coach</h2>
        <p className="mt-1 text-sm text-muted">Explains your games after a review. Give it a name and a picture. They show only on your account.</p>
        <div className="mt-5 flex items-center gap-4">
          <Avatar name={coach.name} src={coach.picture} size={64} />
          <form
            className="min-w-0 flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              save({ name: name.trim() });
              setDraft(null);
            }}
          >
            <label htmlFor="coach-name" className="mb-1.5 block text-sm font-medium text-muted">
              Name
            </label>
            <div className="flex gap-2">
              <Input id="coach-name" value={name} onChange={(e) => setDraft(e.target.value)} maxLength={MAX_COACH_NAME} placeholder="Your coach" disabled={!loaded} />
              <Button type="submit" variant="primary" disabled={!loaded || name.trim() === named}>
                Save
              </Button>
            </div>
          </form>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={() => setChoosing((v) => !v)} aria-expanded={choosing} disabled={!loaded}>
            <Crown size={14} /> Choose a piece
          </Button>
          {ownPicture && (
            <>
              <input
                ref={input}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                aria-label="Picture for your coach"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) setFile(f);
                }}
              />
              <Button type="button" size="sm" variant="ghost" onClick={() => input.current?.click()} disabled={!loaded}>
                <Camera size={14} /> Use my own picture
              </Button>
            </>
          )}
        </div>
        {choosing && (
          <PresetPicker
            current={coach.picture}
            busy={false}
            onSave={(picture) => {
              save({ picture });
              setChoosing(false);
            }}
            onClose={() => setChoosing(false)}
          />
        )}
      </Card>
    </div>
  );
}
