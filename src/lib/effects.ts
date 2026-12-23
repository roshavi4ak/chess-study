"use client";

import { useSyncExternalStore } from "react";

// Sound, movement and reading aloud, remembered per browser. `motion: null` follows the device's own setting.
export interface EffectSettings {
    sound: boolean;
    motion: boolean | null;
    readAloud: boolean;
}

const DEFAULTS: EffectSettings = { sound: true, motion: null, readAloud: false };
const STORAGE_KEY = "chess-study:effects";
const REDUCED = "(prefers-reduced-motion: reduce)";
const listeners = new Set<() => void>();
let current: EffectSettings | null = null;

function load(): EffectSettings {
    try {
        const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<EffectSettings> | null;
        return {
            sound: typeof saved?.sound === "boolean" ? saved.sound : DEFAULTS.sound,
            motion: typeof saved?.motion === "boolean" ? saved.motion : DEFAULTS.motion,
            readAloud: typeof saved?.readAloud === "boolean" ? saved.readAloud : DEFAULTS.readAloud,
        };
    } catch {
        // Storage can be blocked; the page then simply starts with the defaults each time.
        return DEFAULTS;
    }
}

export function getEffects(): EffectSettings {
    if (typeof window === "undefined") return DEFAULTS;
    return current ??= load();
}

export function setEffects(change: Partial<EffectSettings>) {
    current = { ...getEffects(), ...change };
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current)); } catch { /* Kept for this visit only. */ }
    listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    const device = window.matchMedia?.(REDUCED);
    device?.addEventListener?.("change", listener);
    return () => { listeners.delete(listener); device?.removeEventListener?.("change", listener); };
}

export function motionAllowed() {
    if (typeof window === "undefined") return true;
    return getEffects().motion ?? !window.matchMedia?.(REDUCED)?.matches;
}

export const useEffects = () => useSyncExternalStore(subscribe, getEffects, () => DEFAULTS);
export const useMotionAllowed = () => useSyncExternalStore(subscribe, motionAllowed, () => true);
