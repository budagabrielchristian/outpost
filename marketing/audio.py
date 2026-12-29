"""The promo's soundtrack: a 120 bpm beat and wooden piece sounds, all synthesised here (nothing to license)."""
import sys, wave
import numpy as np

SR, LEN = 48000, 30.0
rng = np.random.default_rng(7)
N = int(SR * LEN)
music, fx = np.zeros(N), np.zeros(N)


def add(track, at, sig, gain=1.0):
    i = int(at * SR)
    sig = sig[: max(0, N - i)]
    track[i : i + len(sig)] += sig * gain


def tt(d):
    return np.arange(int(SR * d)) / SR


def band(x, lo, hi):
    f = np.fft.rfft(x)
    q = np.fft.rfftfreq(len(x), 1 / SR)
    f *= 1 / (1 + (lo / np.maximum(q, 1)) ** 4) / (1 + (q / hi) ** 4)
    return np.fft.irfft(f, len(x))


def kick():
    t = tt(0.3)
    return np.sin(2 * np.pi * (48 * t + 5.5 * (1 - np.exp(-t * 32)))) * np.exp(-t * 13)


def hat(d=0.05):
    t = tt(d)
    return band(rng.standard_normal(len(t)), 7000, 15000) * np.exp(-t * 70)


def clap():
    t = tt(0.2)
    return band(rng.standard_normal(len(t)), 900, 4500) * (np.exp(-t * 26) + 0.6 * np.exp(-np.abs(t - 0.012) * 300))


def bass(f, d):
    t = tt(d)
    x = sum(np.sin(2 * np.pi * f * k * t) / k for k in (1, 2, 3))
    return x * np.minimum(1, t / 0.006) * np.exp(-t * 5)


def pluck(f, d=0.5):
    t = tt(d)
    x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) * np.exp(-t * 14)
    return x * np.minimum(1, t / 0.004) * np.exp(-t * 7)


def knock(freq=1700, gain=0.55, thump=170):
    t = tt(0.14)
    click = band(rng.standard_normal(len(t)), freq * 0.7, freq * 1.4) * np.exp(-t * 90)
    body = np.sin(2 * np.pi * thump * (t + 0.012 * (1 - np.exp(-t * 60)))) * np.exp(-t * 45)
    return gain * (click + 0.9 * body)


hz = lambda m: 440 * 2 ** ((m - 69) / 12)
B = 0.5  # one beat
ROOTS = [45, 41, 48, 43]  # Am F C G, two seconds each
CHORD = {45: [69, 72, 76], 41: [69, 72, 77], 48: [67, 72, 76], 43: [67, 71, 74]}

for beat in range(60):
    at = beat * B
    root = ROOTS[(beat // 4) % 4]
    intro, end = at < 4, at >= 28
    if end:
        break
    if not intro:
        add(music, at, kick(), 0.85)
        add(music, at + B / 2, hat(), 0.16)
        if beat % 2:
            add(music, at, clap(), 0.2)
        for k, step in enumerate((0, 0.75)):
            add(music, at + step * B, bass(hz(root - 12 if k == 0 else root), 0.24), 0.2)
    elif beat % 2 == 0:
        add(music, at, bass(hz(root - 12), 0.9), 0.24)
    if at >= 4:
        notes = CHORD[root]
        for k in range(2):
            add(music, at + k * B / 2, pluck(hz(notes[(beat * 2 + k) % 3])), 0.085)

add(music, 28.0, kick(), 0.8)
for m in (45, 57, 69, 72, 76):
    t = tt(2.0)
    add(music, 28.0, np.sin(2 * np.pi * hz(m) * t) * np.exp(-t * 2.2) * np.minimum(1, t / 0.01), 0.1)

# Piece landings: a little after each move starts, when the piece arrives.
D = 0.12
for at, kind in [(1, "m"), (2, "k"), (2.5, "m"), (3, "x"), (6.5, "k"), (7.25, "m"), (20.5, "m"), (21.25, "m")]:
    if kind == "x":
        add(fx, at + D, knock(2500, 0.7, 210))
        add(fx, at + D + 0.018, knock(1300, 0.35, 140))
    else:
        add(fx, at + D, knock())
    if kind == "k":
        t = tt(0.25)
        add(fx, at + D, np.sin(2 * np.pi * 880 * t) * np.exp(-t * 16), 0.12)
for i, at in enumerate((23.5, 24.0, 24.5)):  # homework ticks
    add(fx, at, pluck(hz(81 + 2 * i), 0.3), 0.16)
t = tt(0.4)
for at in (3.8, 25.3):  # the amber slab
    add(fx, at, band(rng.standard_normal(len(t)), 300, 2600) * np.sin(np.pi * t / 0.4) ** 2, 0.12)

mix = music * 0.75 + fx * 0.9
mix = np.tanh(mix * 1.15)
mix *= 0.84 / np.max(np.abs(mix))
fade = int(SR * 0.6)
mix[-fade:] *= np.linspace(1, 0, fade)
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(np.repeat((mix * 32767).astype("<i2"), 2).tobytes())
