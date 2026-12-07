"""Synthesises the soundtrack on the same cue times as the picture.

    python film/sound.py out.wav
"""

import json
import sys
import wave
from pathlib import Path

import numpy as np

C = json.loads((Path(__file__).parent / "cues.json").read_text())
SR = 48000
mix = np.zeros(int(C["duration"] * SR))
rng = np.random.default_rng(7)


def time(length):
    return np.arange(int(length * SR)) / SR


def add(at, sound, gain=1.0):
    if at < 0:
        return
    start = int(at * SR)
    end = min(len(mix), start + len(sound))
    mix[start:end] += sound[: end - start] * gain


def fade(sound, attack=0.005, release=0.05):
    a, r = int(attack * SR), int(release * SR)
    sound = sound.copy()
    sound[:a] *= np.linspace(0, 1, a)
    sound[-r:] *= np.linspace(1, 0, r)
    return sound


def sweep(f0, f1, length):
    """A sine whose pitch glides from f0 to f1."""
    freq = f0 * (f1 / f0) ** (time(length) / length)
    return np.sin(2 * np.pi * np.cumsum(freq) / SR)


def pluck(freq, length=0.5, decay=9.0):
    t = time(length)
    tone = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(4 * np.pi * freq * t)
    return fade(tone * np.exp(-decay * t))


def noise(length, smooth):
    raw = rng.standard_normal(int(length * SR))
    return np.convolve(raw, np.ones(smooth) / smooth, mode="same")


def pad(freqs, length, attack, release):
    t = time(length)
    tone = sum(
        np.sin(2 * np.pi * f * t) + np.sin(2 * np.pi * f * 1.004 * t)
        for f in freqs
    ) / (2 * len(freqs))
    return fade(tone, attack, release)


# each commit lands with its own note
for at, note in zip(C["appear"], [392, 440, 494, 587, 659]):
    add(at + 0.4, pluck(note), 0.30)

# typing
for key, count in (("type1", 23), ("type2", 10), ("type3", 25)):
    start, stop = C[key]
    for n in range(count):
        click = noise(0.025, 3) * np.exp(-time(0.025) * 220)
        add(start + (stop - start) * (n + 0.5) / count, click, 0.16)

# Enter
for key in ("enter1", "enter2", "enter3"):
    add(C[key], fade(sweep(180, 70, 0.18) * np.exp(-time(0.18) * 18)), 0.5)

# the snap and the fall
add(C["enter1"], noise(0.35, 2) * np.exp(-time(0.35) * 16), 0.32)
for k in range(3):
    fall = C["land"][k] - C["enter1"] - 0.2
    add(C["enter1"] + 0.2 + k * 0.1, fade(sweep(900 + 120 * k, 120, fall), 0.1, 0.1), 0.09)
for at in C["land"]:
    thud = sweep(110, 45, 0.45) * np.exp(-time(0.45) * 9) + noise(0.45, 60) * np.exp(-time(0.45) * 14)
    add(at, fade(thud), 0.55)

# the dark: a low, thin hum
add(C["land"][0], pad([55, 82.4], C["found"][0] - C["land"][0] + 1.0, 1.0, 1.2), 0.17)

# the searchlight and each commit it finds
add(C["enter2"], pad([880, 1318.5], 2.6, 0.8, 0.8), 0.035)
for at, note in zip(C["found"], [523.25, 659.25, 783.99]):
    add(at, pluck(note, 0.9, 5), 0.34)
    add(at + 0.09, pluck(note * 2, 0.6, 8), 0.12)

# the lifeline shoots down, then hauls them up
add(C["grab"], fade(sweep(1500, 400, 0.3)), 0.14)
climb = C["home"][2] - C["grab"] - 0.3
add(C["grab"] + 0.3, fade(sweep(130, 780, climb) * np.linspace(0.2, 1, int(climb * SR)), 0.1, 0.1), 0.17)
add(C["grab"] + 0.3, noise(climb, 12) * np.linspace(0, 1, int(climb * SR)) ** 2, 0.10)

# home, one by one
for at, note in zip(C["home"], [523.25, 659.25, 783.99]):
    add(at, pluck(note, 0.9, 6), 0.36)
    add(at, fade(sweep(160, 60, 0.2) * np.exp(-time(0.2) * 16)), 0.4)

# end card: a warm major chord
add(C["card"], pad([130.8, 261.6, 329.6, 392.0, 523.25], C["duration"] - C["card"], 0.5, 1.6), 0.42)

# soften the loudest hits so the whole track can sit higher, with headroom
mix = np.tanh(2.4 * mix / np.max(np.abs(mix)))
mix *= 10 ** (-3 / 20) / np.max(np.abs(mix))

with wave.open(sys.argv[1], "wb") as out:
    out.setnchannels(1)
    out.setsampwidth(2)
    out.setframerate(SR)
    out.writeframes((mix * 32767).astype("<i2").tobytes())
