"use client";

/**
 * Move sounds, synthesized with the Web Audio API (no audio files to license).
 * A tap is a few short, damped tones close to those of a small wooden block, rolled off so nothing hisses or rings.
 */

export type SoundName = "move" | "capture" | "castle" | "check" | "promote" | "illegal" | "start" | "end";
export type SoundStyle = "felt" | "wood" | "soft";

export const SOUND_STYLES: { value: SoundStyle; label: string }[] = [
  { value: "felt", label: "Felt" },
  { value: "wood", label: "Wood" },
  { value: "soft", label: "Whisper" },
];

/** `base` is the pitch, `partials` are [ratio, loudness, seconds], `roof` cuts everything brighter than this. */
const STYLES: Record<SoundStyle, { base: number; roof: number; gain: number; partials: [number, number, number][] }> = {
  felt: { base: 175, roof: 900, gain: 0.34, partials: [[1, 1, 0.075], [2.4, 0.35, 0.04], [4.1, 0.1, 0.02]] },
  wood: { base: 300, roof: 2200, gain: 0.24, partials: [[1, 1, 0.06], [2.6, 0.5, 0.035], [4.9, 0.22, 0.018]] },
  soft: { base: 130, roof: 500, gain: 0.3, partials: [[1, 1, 0.06], [2.1, 0.2, 0.03]] },
};

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function blip(ac: BaseAudioContext, out: AudioNode, t: number, freq: number, gain: number, dur: number, attack: number) {
  const osc = ac.createOscillator();
  osc.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0005, t + attack + dur);
  g.gain.linearRampToValueAtTime(0, t + attack + dur + 0.01);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + attack + dur + 0.02);
}

function tap(ac: BaseAudioContext, out: AudioNode, t: number, style: SoundStyle, pitch = 1, loud = 1) {
  const s = STYLES[style];
  const roof = ac.createBiquadFilter();
  roof.type = "lowpass";
  roof.frequency.value = s.roof * Math.max(1, pitch);
  roof.connect(out);
  // No two real taps are the same: a small change in pitch keeps a long game from sounding like a machine.
  const p = s.base * pitch * (0.97 + Math.random() * 0.06);
  for (const [ratio, level, dur] of s.partials) blip(ac, roof, t, p * ratio, s.gain * loud * level, dur, 0.003);
}

/** Draws one sound into any audio context. */
export function drawSound(ac: BaseAudioContext, out: AudioNode, t: number, name: SoundName, style: SoundStyle) {
  switch (name) {
    case "move":
      tap(ac, out, t, style);
      break;
    case "capture":
      tap(ac, out, t, style, 1.3, 0.8);
      tap(ac, out, t + 0.045, style, 0.9, 1);
      break;
    case "castle":
      tap(ac, out, t, style);
      tap(ac, out, t + 0.11, style, 1.1, 0.8);
      break;
    case "check":
      tap(ac, out, t, style, 1.25, 1.1);
      blip(ac, out, t + 0.02, 392, 0.035, 0.2, 0.02);
      break;
    case "promote":
      tap(ac, out, t, style);
      blip(ac, out, t + 0.05, 392, 0.04, 0.22, 0.02);
      blip(ac, out, t + 0.15, 523.25, 0.04, 0.3, 0.02);
      break;
    case "illegal":
      tap(ac, out, t, style, 0.65, 0.6);
      break;
    case "start":
      blip(ac, out, t, 261.63, 0.05, 0.35, 0.03);
      blip(ac, out, t + 0.1, 392, 0.045, 0.45, 0.03);
      break;
    case "end":
      blip(ac, out, t, 392, 0.05, 0.4, 0.03);
      blip(ac, out, t + 0.14, 261.63, 0.055, 0.6, 0.03);
      break;
  }
}

/** Set from the player's settings, so every board uses the same style. */
let current: SoundStyle = "felt";
export const setSoundStyle = (s: SoundStyle) => void (current = s in STYLES ? s : "felt");

export function playSound(name: SoundName, volume = 0.7) {
  const ac = audio();
  if (!ac || volume <= 0) return;
  const out = ac.createGain();
  out.gain.value = volume;
  out.connect(ac.destination);
  drawSound(ac, out, ac.currentTime + 0.005, name, current);
}
