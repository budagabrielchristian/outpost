"use client";

import Link from "next/link";
import { useActionState, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Camera, Check, Crown, ExternalLink, Link2, Loader2, Trash2 } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { Avatar } from "@/components/shell/Sidebar";
import { useSession } from "@/lib/data/session";
import type { FormState } from "@/app/(auth)/actions";
import { setAvatar, updateProfile } from "./actions";
import { AvatarCropper } from "./AvatarCropper";
import { PresetPicker } from "./PresetPicker";
import { keepForm } from "@/lib/keep-form";

type Props = {
  name: string;
  username: string;
  bio: string;
  avatar: string | null;
  role: string;
  rating: number;
};

export function ProfileEditor(p: Props) {
  const { supabase, userId } = useSession();
  const [state, action, pending] = useActionState<FormState, FormData>(updateProfile, undefined);
  const [avatar, setAvatarUrl] = useState(p.avatar);
  const [pic, setPic] = useState<FormState>(undefined);
  const [uploading, startUpload] = useTransition();
  const [bio, setBio] = useState(p.bio);
  const [handle, setHandle] = useState(p.username);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [choosing, setChoosing] = useState(false);
  const [picked, setPicked] = useState<File | null>(null);

  const clearOld = async (keep?: string) => {
    if (!supabase || !userId) return;
    const { data } = await supabase.storage.from("avatars").list(userId);
    const old = (data ?? []).map((f) => `${userId}/${f.name}`).filter((n) => n !== keep);
    if (old.length) await supabase.storage.from("avatars").remove(old);
  };

  const pick = (file: File) => {
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) return setPic({ error: "Use a PNG, JPG or WebP image." });
    if (file.size > 15 * 1024 * 1024) return setPic({ error: "That image is over 15 MB." });
    setPic(undefined);
    setPicked(file);
  };

  const upload = (blob: Blob) =>
    startUpload(async () => {
      setPicked(null);
      if (!supabase || !userId) return;
      try {
        const path = `${userId}/${Date.now()}.webp`;
        const { error } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
        if (error) return setPic({ error: error.message });
        const url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
        const res = await setAvatar(url);
        setPic(res);
        if (!res?.error) {
          setAvatarUrl(url);
          void clearOld(path);
        }
      } catch (e) {
        setPic({ error: e instanceof Error ? e.message : "Upload failed." });
      }
    });

  const savePreset = (url: string) =>
    startUpload(async () => {
      const res = await setAvatar(url);
      setPic(res);
      if (res?.error) return;
      setAvatarUrl(url);
      setChoosing(false);
      void clearOld();
    });

  const remove = () =>
    startUpload(async () => {
      const res = await setAvatar(null);
      setPic(res);
      if (!res?.error) {
        setAvatarUrl(null);
        void clearOld();
      }
    });

  const profileUrl = typeof window === "undefined" ? `/u/${p.username}` : `${location.origin}/u/${p.username}`;

  return (
    <div>
      <AnimatePresence>{picked && <AvatarCropper key="crop" file={picked} onCancel={() => setPicked(null)} onSave={upload} />}</AnimatePresence>
      <div className="flex flex-wrap items-center gap-5">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="group relative shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-accent"
          aria-label="Change profile picture"
        >
          <Avatar name={p.name} src={avatar} size={76} />
          <span className="absolute inset-0 grid place-items-center rounded-md bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100">
            {uploading ? <Loader2 size={20} className="animate-spin" /> : <Camera size={20} />}
          </span>
          {uploading && (
            <span className="absolute inset-0 grid place-items-center rounded-md bg-black/55 text-white">
              <Loader2 size={20} className="animate-spin" />
            </span>
          )}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) pick(f);
          }}
        />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold">{p.name}</p>
          <p className="text-sm text-muted">
            <span className="capitalize">{p.role}</span> · <span className="tabular">{p.rating}</span> rating
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button type="button" size="sm" variant="ghost" onClick={() => fileRef.current?.click()} disabled={uploading}>
              <Camera size={14} /> Upload a picture
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setChoosing((v) => !v)} aria-expanded={choosing} disabled={uploading}>
              <Crown size={14} /> Choose a piece
            </Button>
            {avatar && (
              <Button type="button" size="sm" variant="ghost" onClick={remove} disabled={uploading}>
                <Trash2 size={14} /> Remove
              </Button>
            )}
          </div>
        </div>
      </div>
      {choosing && <PresetPicker current={avatar} busy={uploading} onSave={savePreset} onClose={() => setChoosing(false)} />}
      {pic && <p className={`mt-3 text-sm ${pic.error ? "text-danger" : "text-success"}`}>{pic.error ?? pic.message}</p>}

      <form action={action} onSubmit={keepForm(action)} className="mt-6 space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-muted">Name</span>
          <Input name="name" defaultValue={p.name} maxLength={40} required />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-muted">Username</span>
          <div className="flex items-center rounded-xl border border-line bg-surface-2/40 focus-within:border-accent/50">
            <span className="pl-3 text-sm text-faint">boardside/u/</span>
            <input
              name="username"
              value={handle}
              onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
              minLength={3}
              maxLength={20}
              required
              className="min-w-0 flex-1 bg-transparent py-2.5 pr-3 text-sm outline-none"
            />
          </div>
        </label>
        <label className="block">
          <span className="mb-1.5 flex items-baseline justify-between text-sm font-medium text-muted">
            Bio <span className={`text-xs tabular ${bio.length > 260 ? "text-accent" : "text-faint"}`}>{bio.length}/280</span>
          </span>
          <textarea
            name="bio"
            value={bio}
            onChange={(e) => setBio(e.target.value.slice(0, 280))}
            rows={3}
            placeholder="Favourite opening, club, goals for this year… (optional)"
            className="w-full resize-none rounded-xl border border-line bg-surface-2/40 px-3 py-2.5 text-sm outline-none transition-colors placeholder:text-faint focus:border-accent/50"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? <Loader2 size={15} className="animate-spin" /> : null} Save profile
          </Button>
          <AnimatePresence>
            {state && (
              <motion.span
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                className={`flex items-center gap-1 text-sm ${state.error ? "text-danger" : "text-success"}`}
              >
                {!state.error && <Check size={14} />} {state.error ?? state.message}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </form>

      <div className="mt-6 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-2/40 p-3">
        <Link2 size={15} className="text-accent" />
        <span className="min-w-0 flex-1 truncate text-sm text-muted">Public profile: /u/{p.username}</span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={async () => {
            await navigator.clipboard.writeText(profileUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          }}
        >
          {copied ? <Check size={14} /> : <Link2 size={14} />} {copied ? "Copied" : "Copy link"}
        </Button>
        <Link href={`/u/${p.username}`} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm text-muted hover:text-accent">
          <ExternalLink size={14} /> View
        </Link>
      </div>
    </div>
  );
}
