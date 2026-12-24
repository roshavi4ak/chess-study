import Image from "next/image";
import type { ReactNode } from "react";
import { getAvatarPath } from "@/lib/avatars";
import type { PieceKind } from "@/lib/miniGames";
import { cn } from "@/lib/utils";

export type PieceId = "rook" | "bishop" | "queen" | "king" | "knight" | "pawn";
export type CharacterId = "sloth" | "lion" | PieceId;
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

// The chess pieces of the mini-game worlds. They share arms, base and face; only the colours and the head differ.
const BODY = "M31 42h38l4 38H27z";
const PIECES: Record<PieceId, { main: string; line: string; head: ReactNode }> = {
    rook: {
        main: "#60a5fa", line: "#1e3a8a",
        head: <><path d="M22 14h13v9h9v-9h12v9h9v-9h13v22l-9 8H31l-9-8z" /><path d="M31 44h38l4 36H27z" fill="#93c5fd" /></>,
    },
    bishop: {
        main: "#c084fc", line: "#581c87",
        head: <><path d="M50 15C70 28 78 46 73 64L70 80H30l-3-16C22 46 30 28 50 15z" fill="#d8b4fe" /><path d="M60 24 50 40" fill="none" strokeWidth="5" strokeLinecap="round" /><circle cx="50" cy="11" r="5.5" /></>,
    },
    queen: {
        main: "#f472b6", line: "#831843",
        head: <><path d={BODY} fill="#fbcfe8" /><path d="M26 43 17 19l17 11 6-18 10 16 10-16 6 18 17-11-9 24z" /><circle cx="17" cy="17" r="4" /><circle cx="40" cy="10" r="4" /><circle cx="60" cy="10" r="4" /><circle cx="83" cy="17" r="4" /></>,
    },
    king: {
        main: "#fbbf24", line: "#78350f",
        head: <><path d="M50 4v18M42.5 11h15" fill="none" strokeWidth="5" strokeLinecap="round" /><path d={BODY} fill="#fde68a" /><path d="M27 43 20 25q15-9 30-2 15-7 30 2l-7 18z" /></>,
    },
    knight: {
        main: "#c2855a", line: "#5b3216",
        head: <><path d="M29 32 27 10l16 13zM71 32l2-22-16 13z" /><path d="M27 34q23-24 46 0v26q-3 20-23 20T27 60z" /><path d="M39 27q3-14 11-15 8 1 11 15-6-3-7 6-4-6-8 0-1-9-7-6z" fill="#5b3216" /><ellipse cx="50" cy="66" rx="17" ry="12" fill="#f3d9bf" /></>,
    },
    pawn: {
        main: "#4ade80", line: "#14532d",
        head: <><path d="M37 68h26l8 12H29z" /><circle cx="50" cy="48" r="26" fill="#86efac" /></>,
    },
};

export const PIECE_CHARACTER: Record<PieceKind, PieceId> = { R: "rook", B: "bishop", Q: "queen", K: "king", N: "knight", P: "pawn" };
// Each piece presents its own world. Capture Island and Checkmate Castle belong to no piece, so Leo welcomes the child.
export const worldCharacter = (worldId: string): CharacterId => Object.values(PIECE_CHARACTER).find(piece => piece === worldId) ?? "lion";

function PieceFriend({ piece, mood }: { piece: PieceId; mood: Mood }) {
    const { main, line, head } = PIECES[piece];
    const cheer = mood === "cheer", think = mood === "think", horse = piece === "knight";
    const eyes = (horse ? 46 : 56) - (think ? 3 : 0), look = think ? 2 : 0, mouth = horse ? 3 : 0;
    return (
        <svg viewBox="0 0 100 100" aria-hidden className="h-full w-full overflow-visible">
            <g stroke={line} strokeWidth="6" strokeLinecap="round" fill="none">
                <path d={cheer ? "M27 58 Q12 48 10 32" : "M27 60 Q14 66 14 78"} />
                <g className={mood === "wave" ? "fx-wave" : undefined} style={{ transformBox: "fill-box", transformOrigin: "0% 100%" }}>
                    <path d={mood === "wave" || cheer ? "M73 58 Q88 48 90 32" : "M73 60 Q86 66 86 78"} />
                </g>
            </g>
            <g fill={main} stroke={line} strokeWidth="3" strokeLinejoin="round">
                {head}
                <path d="M20 80h60v11a3 3 0 0 1-3 3H23a3 3 0 0 1-3-3z" />
            </g>
            <g fill="#1e293b"><circle cx={42 + look} cy={eyes} r="3.6" /><circle cx={58 + look} cy={eyes} r="3.6" /></g>
            {horse && <g fill={line}><circle cx="44" cy="61" r="1.8" /><circle cx="56" cy="61" r="1.8" /></g>}
            <g fill="#fb7185" opacity="0.7"><circle cx={horse ? 33 : 36} cy={horse ? 54 : 63} r="3.4" /><circle cx={horse ? 67 : 64} cy={horse ? 54 : 63} r="3.4" /></g>
            <g transform={`translate(0 ${mouth})`}>
                {cheer
                    ? <path d="M42 64h16a8 8 0 0 1-16 0z" fill="#be123c" stroke="#1e293b" strokeWidth="2" strokeLinejoin="round" />
                    : <path d={think ? "M45 68h9" : "M43 65q7 7 14 0"} fill="none" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />}
            </g>
        </svg>
    );
}

// Club characters. They move for a moment when something happens and stand still while the child thinks.
export default function Character({ who, mood = "idle", className = "h-20 w-20" }: { who: CharacterId; mood?: Mood; className?: string }) {
    const piece = who === "sloth" || who === "lion" ? null : who, animal = who === "sloth" || who === "lion" ? ANIMALS[who] : null;
    return (
        <span key={mood} aria-hidden data-character={who} data-mood={mood} className={cn("relative inline-block shrink-0", className)}>
            <span className={cn("block h-full w-full", BODY_MOTION[mood])}>
                {piece && <PieceFriend piece={piece} mood={mood} />}
                {animal && <Image src={getAvatarPath(animal.file)} alt="" width={128} height={128} loading="eager" className="h-full w-full object-contain" />}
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
