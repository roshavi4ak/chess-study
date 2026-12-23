import Image from "next/image";
import type { ReactNode } from "react";
import { getAvatarPath } from "@/lib/avatars";
import { cn } from "@/lib/utils";

export type CharacterId = "sloth" | "rook" | "lion";
export type Mood = "idle" | "wave" | "think" | "cheer" | "comfort";

const ANIMALS = { sloth: { file: "Sloth.png", paw: "#c98d5b", toe: "#8a5a35" }, lion: { file: "Lion.png", paw: "#fbc65a", toe: "#e08a3c" } } as const;
const BODY_MOTION: Record<Mood, string> = { idle: "", wave: "", think: "", cheer: "fx-cheer", comfort: "fx-nod" };

function Paw({ color, toe, className }: { color: string; toe: string; className: string }) {
    return (
        <svg viewBox="0 0 24 32" aria-hidden className={cn("absolute h-[42%] w-[32%]", className)}>
            <path d="M7 32V15h10v17z" fill={color} />
            <circle cx="12" cy="12" r="9" fill={color} />
            <g fill={toe}><circle cx="6.5" cy="7" r="2.1" /><circle cx="12" cy="4.8" r="2.1" /><circle cx="17.5" cy="7" r="2.1" /><ellipse cx="12" cy="13.5" rx="4" ry="3.2" /></g>
        </svg>
    );
}

function RookToni({ mood }: { mood: Mood }) {
    const cheer = mood === "cheer";
    return (
        <svg viewBox="0 0 100 100" aria-hidden className="h-full w-full overflow-visible">
            <g stroke="#1e3a8a" strokeWidth="6" strokeLinecap="round" fill="none">
                <path d={cheer ? "M27 58 Q12 48 10 32" : "M27 60 Q14 66 14 78"} />
                <g className={mood === "wave" ? "fx-wave" : undefined} style={{ transformBox: "fill-box", transformOrigin: "0% 100%" }}>
                    <path d={mood === "wave" || cheer ? "M73 58 Q88 48 90 32" : "M73 60 Q86 66 86 78"} />
                </g>
            </g>
            <path d="M22 14h13v9h9v-9h12v9h9v-9h13v22l-9 8H31l-9-8z" fill="#60a5fa" stroke="#1e3a8a" strokeWidth="3" strokeLinejoin="round" />
            <path d="M31 44h38l4 36H27z" fill="#93c5fd" stroke="#1e3a8a" strokeWidth="3" strokeLinejoin="round" />
            <path d="M20 80h60v11a3 3 0 0 1-3 3H23a3 3 0 0 1-3-3z" fill="#60a5fa" stroke="#1e3a8a" strokeWidth="3" strokeLinejoin="round" />
            <g fill="#1e293b">
                <circle cx={mood === "think" ? 44 : 42} cy={mood === "think" ? 53 : 56} r="3.6" /><circle cx={mood === "think" ? 60 : 58} cy={mood === "think" ? 53 : 56} r="3.6" />
            </g>
            <circle cx="36" cy="63" r="3.4" fill="#fb7185" opacity="0.7" /><circle cx="64" cy="63" r="3.4" fill="#fb7185" opacity="0.7" />
            {cheer
                ? <path d="M42 64h16a8 8 0 0 1-16 0z" fill="#be123c" stroke="#1e293b" strokeWidth="2" strokeLinejoin="round" />
                : <path d={mood === "think" ? "M45 68h9" : "M43 65q7 7 14 0"} fill="none" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />}
        </svg>
    );
}

// Club characters. They move for a moment when something happens and stand still while the child thinks.
export default function Character({ who, mood = "idle", className = "h-20 w-20" }: { who: CharacterId; mood?: Mood; className?: string }) {
    const animal = who === "rook" ? null : ANIMALS[who];
    return (
        <span key={mood} aria-hidden data-character={who} data-mood={mood} className={cn("relative inline-block shrink-0", className)}>
            <span className={cn("block h-full w-full", BODY_MOTION[mood])}>
                {animal ? <Image src={getAvatarPath(animal.file)} alt="" width={128} height={128} loading="eager" className="h-full w-full object-contain" /> : <RookToni mood={mood} />}
                {animal && (mood === "wave" || mood === "cheer") && <Paw color={animal.paw} toe={animal.toe} className={cn("-right-[14%]", mood === "wave" ? "fx-wave bottom-[2%]" : "bottom-[14%] rotate-12")} />}
                {animal && mood === "cheer" && <Paw color={animal.paw} toe={animal.toe} className="-left-[14%] bottom-[14%] -rotate-12" />}
            </span>
            {mood === "think" && <span className="absolute -right-2 -top-2 text-[1.4em] leading-none">💭</span>}
        </span>
    );
}

export function CharacterSays({ who, mood, children, className, tone = "plain" }: { who: CharacterId; mood?: Mood; children: ReactNode; className?: string; tone?: "plain" | "good" | "careful" }) {
    return (
        <div className={cn("flex items-end gap-4 text-left", className)}>
            <Character who={who} mood={mood} className="h-16 w-16" />
            <div className={cn("min-w-0 flex-1 rounded-2xl rounded-bl-none border px-4 py-3 text-gray-900 dark:text-gray-100",
                tone === "good" ? "border-green-300 bg-green-50 dark:border-green-800 dark:bg-green-950/60" : tone === "careful" ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/60" : "border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800")}>
                {children}
            </div>
        </div>
    );
}
