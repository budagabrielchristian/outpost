"use client";

/**
 * Move sounds, synthesized with the Web Audio API (no audio files to license).
 * A "knock" is a short filtered noise burst plus a low pitched thump, which
 * reads as a wooden piece landing on a board.
 */

export type SoundName = "move" | "capture" | "castle" | "check" | "promote" | "illegal" | "start" | "end";

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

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

function noiseBuffer(ac: AudioContext) {
  if (noise) return noise;
  const length = Math.floor(ac.sampleRate * 0.25);
  noise = ac.createBuffer(1, length, ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

function knock(ac: AudioContext, out: AudioNode, t: number, { freq = 1700, gain = 0.55, thump = 170 } = {}) {
  // Click: filtered noise with a very fast decay
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = freq;
  bp.Q.value = 1.1;
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  src.connect(bp).connect(g).connect(out);
  src.start(t);
  src.stop(t + 0.1);

  // Body: short sine thump with a pitch drop
  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(thump * 1.6, t);
  osc.frequency.exponentialRampToValueAtTime(thump, t + 0.05);
  const og = ac.createGain();
  og.gain.setValueAtTime(0, t);
  og.gain.linearRampToValueAtTime(gain * 0.9, t + 0.003);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  osc.connect(og).connect(out);
  osc.start(t);
  osc.stop(t + 0.13);
}

function tone(ac: AudioContext, out: AudioNode, t: number, freq: number, dur: number, gain = 0.18, type: OscillatorType = "sine") {
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playSound(name: SoundName, volume = 0.7) {
  const ac = audio();
  if (!ac || volume <= 0) return;
  const out = ac.createGain();
  out.gain.value = volume;
  out.connect(ac.destination);
  const t = ac.currentTime + 0.005;

  switch (name) {
    case "move":
      knock(ac, out, t);
      break;
    case "capture":
      knock(ac, out, t, { freq: 2500, gain: 0.7, thump: 210 });
      knock(ac, out, t + 0.018, { freq: 1300, gain: 0.35, thump: 140 });
      break;
    case "castle":
      knock(ac, out, t);
      knock(ac, out, t + 0.09, { freq: 1500, gain: 0.45 });
      break;
    case "check":
      knock(ac, out, t, { freq: 2100, gain: 0.6 });
      tone(ac, out, t + 0.01, 880, 0.22, 0.09, "triangle");
      tone(ac, out, t + 0.01, 1320, 0.18, 0.04, "sine");
      break;
    case "promote":
      knock(ac, out, t);
      tone(ac, out, t + 0.02, 660, 0.18, 0.08, "triangle");
      tone(ac, out, t + 0.1, 990, 0.25, 0.08, "triangle");
      break;
    case "illegal":
      tone(ac, out, t, 150, 0.12, 0.12, "triangle");
      break;
    case "start":
      tone(ac, out, t, 523.25, 0.6, 0.1);
      tone(ac, out, t + 0.08, 783.99, 0.7, 0.08);
      break;
    case "end":
      tone(ac, out, t, 783.99, 0.5, 0.09);
      tone(ac, out, t + 0.12, 587.33, 0.5, 0.08);
      tone(ac, out, t + 0.24, 392, 0.9, 0.09);
      break;
  }
}
