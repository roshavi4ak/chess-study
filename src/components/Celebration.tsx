"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useMotionAllowed } from "@/lib/effects";
import { playSound, type SoundName } from "@/lib/sounds";
import { cn } from "@/lib/utils";
import { CharacterSays, type CharacterId, type Mood } from "./Character";

const COLORS = ["#f59e0b", "#22c55e", "#3b82f6", "#ec4899", "#8b5cf6", "#ef4444"];
const CONFETTI_MS = 3000;
// The same calm shower every time; the numbers only spread the pieces out.
const PIECES = Array.from({ length: 48 }, (_, index) => ({
    left: `${(index * 37) % 100}%`, width: 7 + (index % 3) * 3, height: 10 + (index % 4) * 3,
    backgroundColor: COLORS[index % COLORS.length], borderRadius: index % 5 ? 2 : 999, animationDelay: `${(index % 12) * 45}ms`,
    "--drift": `${((index * 53) % 160) - 80}px`, "--spin": `${360 + ((index * 97) % 540)}deg`,
}) as CSSProperties);

export function useSoundOnce(name: SoundName | null, delay = 0) {
    useEffect(() => {
        if (!name) return;
        const timer = setTimeout(() => playSound(name), delay);
        return () => clearTimeout(timer);
    }, [name, delay]);
}

// Confetti for real milestones. It never blocks a click and cleans itself up.
export function Confetti() {
    const motion = useMotionAllowed();
    const [over, setOver] = useState(false);
    useSoundOnce("celebrate");
    useEffect(() => {
        const timer = setTimeout(() => setOver(true), CONFETTI_MS);
        return () => clearTimeout(timer);
    }, []);
    if (!motion || over) return null;
    return <div aria-hidden data-testid="confetti" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">{PIECES.map((style, index) => <span key={index} className="fx-confetti absolute top-0" style={style} />)}</div>;
}

const STAR_GAP_MS = 420;

// Earned stars fly in one by one into their empty places.
export function StarRow({ earned, total = 3, className }: { earned: number; total?: number; className?: string }) {
    useEffect(() => {
        const timers = Array.from({ length: earned }, (_, index) => setTimeout(() => playSound("star"), index * STAR_GAP_MS + 250));
        return () => timers.forEach(clearTimeout);
    }, [earned]);
    return (
        <p role="img" aria-label={`${earned}/${total}`} className={cn("flex justify-center gap-2 text-5xl leading-none", className)}>
            {Array.from({ length: total }, (_, index) => (
                <span key={index} aria-hidden className="relative inline-block text-gray-300 dark:text-gray-600">
                    ★{index < earned && <span className="fx-star absolute inset-0 text-amber-500" style={{ animationDelay: `${index * STAR_GAP_MS}ms` }}>★</span>}
                </span>
            ))}
        </p>
    );
}

// A turned-over card that flips to its picture.
export function FlipCard({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
    useSoundOnce("card", delay);
    return (
        <span className={cn("block [perspective:600px]", className)}>
            <span className="fx-flip relative block h-full w-full [transform-style:preserve-3d]" style={{ animationDelay: `${delay}ms` }}>
                <span className="block h-full w-full overflow-hidden rounded-xl [backface-visibility:hidden]">{children}</span>
                <span aria-hidden className="absolute inset-0 flex items-center justify-center rounded-xl border-4 border-amber-200 bg-amber-600 text-3xl text-white [backface-visibility:hidden] [transform:rotateY(180deg)]">♞</span>
            </span>
        </span>
    );
}

// A character at the end of a round: cheering for a milestone, kind when it did not work out.
export function ResultCheer({ who, mood = "cheer", confetti = false, sound = null, children, className }: { who: CharacterId; mood?: Mood; confetti?: boolean; sound?: SoundName | null; children: ReactNode; className?: string }) {
    useSoundOnce(confetti ? null : sound);
    return <>
        {confetti && <Confetti />}
        <CharacterSays who={who} mood={mood} tone={mood === "comfort" ? "careful" : "good"} className={cn("mx-auto max-w-md", className)}>{children}</CharacterSays>
    </>;
}
