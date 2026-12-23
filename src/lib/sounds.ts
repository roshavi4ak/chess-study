"use client";

import { getEffects } from "./effects";

// Short, soft sounds made in the browser, so there are no files to download and nothing to license.
export type SoundName = "move" | "capture" | "tryAgain" | "star" | "card" | "hop" | "success" | "celebrate";

// [frequency in Hz, start in seconds, length in seconds, loudness from 0 to 1]
type Note = readonly [number, number, number, number];
const NOTES: Record<Exclude<SoundName, "move" | "capture">, { wave: OscillatorType; notes: readonly Note[] }> = {
    tryAgain: { wave: "sine", notes: [[392, 0, 0.16, 0.5], [330, 0.13, 0.24, 0.45]] },
    star: { wave: "sine", notes: [[1047, 0, 0.12, 0.45], [1568, 0.07, 0.25, 0.35]] },
    card: { wave: "triangle", notes: [[523, 0, 0.08, 0.4], [784, 0.07, 0.2, 0.4]] },
    hop: { wave: "sine", notes: [[440, 0, 0.07, 0.4], [660, 0.05, 0.1, 0.35]] },
    success: { wave: "triangle", notes: [[523, 0, 0.14, 0.45], [659, 0.1, 0.14, 0.45], [784, 0.2, 0.34, 0.45]] },
    celebrate: { wave: "triangle", notes: [[523, 0, 0.15, 0.45], [659, 0.12, 0.15, 0.45], [784, 0.24, 0.15, 0.45], [1047, 0.36, 0.5, 0.5], [784, 0.36, 0.5, 0.25]] },
};
const VOLUME = 0.22;

function tone(context: BaseAudioContext, output: AudioNode, wave: OscillatorType, [frequency, start, length, loudness]: Note, at: number) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.value = frequency;
    // A quick fade in and a long fade out avoid clicks.
    gain.gain.setValueAtTime(0.0001, at + start);
    gain.gain.exponentialRampToValueAtTime(loudness * VOLUME, at + start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + start + length);
    oscillator.connect(gain).connect(output);
    oscillator.start(at + start);
    oscillator.stop(at + start + length + 0.02);
}

// A wooden tap: a very short, filtered burst of noise.
function tap(context: BaseAudioContext, output: AudioNode, at: number, pitch: number, loudness: number) {
    const length = 0.07;
    const samples = Math.ceil(context.sampleRate * length);
    const buffer = context.createBuffer(1, samples, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < samples; index++) data[index] = (Math.random() * 2 - 1) * (1 - index / samples) ** 4;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = pitch;
    filter.Q.value = 1.6;
    const gain = context.createGain();
    gain.gain.value = loudness;
    source.connect(filter).connect(gain).connect(output);
    source.start(at);
}

export function scheduleSound(context: BaseAudioContext, name: SoundName, at = context.currentTime, output: AudioNode = context.destination) {
    if (name === "move") { tap(context, output, at, 900, 0.5); return; }
    if (name === "capture") { tap(context, output, at, 520, 0.75); tap(context, output, at + 0.05, 1100, 0.4); return; }
    const { wave, notes } = NOTES[name];
    for (const note of notes) tone(context, output, wave, note, at);
}

let audio: AudioContext | null = null;

export function playSound(name: SoundName) {
    if (typeof window === "undefined" || !getEffects().sound || typeof window.AudioContext !== "function") return;
    try {
        audio ??= new window.AudioContext();
        // Browsers keep audio paused until the child has clicked or tapped once.
        if (audio.state === "suspended") {
            if (window.navigator.userActivation && !window.navigator.userActivation.hasBeenActive) return;
            const ready = audio;
            void ready.resume().then(() => scheduleSound(ready, name)).catch(() => undefined);
            return;
        }
        scheduleSound(audio, name);
    } catch {
        // A device without working audio must never stop a lesson.
    }
}
