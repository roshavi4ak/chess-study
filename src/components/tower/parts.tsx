"use client";

import { useCallback, type ReactNode } from "react";
import Image from "next/image";
import { Balsamiq_Sans } from "next/font/google";
import { BookOpen, CircleHelp, Crosshair, Flame, Heart, Puzzle, Shield, Swords, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Character, { type PieceId } from "@/components/Character";
import { HEADS, MAX_HEARTS, type Foe, type HelperId, type Line, type RoomKind, type TaskType, type TowerAction, type TowerState } from "@/lib/tower";
import { findTowerOpening, type TowerText } from "@/lib/towerOpenings";
import { cn } from "@/lib/utils";
import styles from "./tower.module.css";

// The storybook face of "Play & learn", so the tower belongs to the same shelf.
export const towerFont = Balsamiq_Sans({ weight: "700", subsets: ["cyrillic", "latin"] });
export const display = towerFont.className;

export type Dispatch = (action: TowerAction) => void;
export interface TowerProps { state: TowerState; dispatch: Dispatch }

export const plate = "rounded-2xl border-[3px] border-[#2b1b3d] bg-white text-[#2b1b3d]";
const focus = "focus-visible:outline-[5px] focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]";
export const TASK_COLORS: Record<TaskType, string> = { puzzle: "#c02a4b", streak: "#a83a08", solo: "#1f5fc0", opening: "#1b7a4b", quiz: "#6b35a8", find: "#7a5200" };
const TASK_ICONS: Record<TaskType, LucideIcon> = { puzzle: Puzzle, streak: Flame, solo: Swords, opening: BookOpen, quiz: CircleHelp, find: Crosshair };

export function TaskIcon({ type, className = "h-5 w-5" }: { type: TaskType; className?: string }) {
    const Icon = TASK_ICONS[type];
    return <Icon aria-hidden className={cn("shrink-0 text-white", className)} />;
}

export function TaskBadge({ type, className }: { type: TaskType; className?: string }) {
    return <span style={{ backgroundColor: TASK_COLORS[type] }} className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", className)}><TaskIcon type={type} className="h-[62%] w-[62%]" /></span>;
}

export function TowerButton({ tone = "gold", className, children, ...props }: { tone?: "gold" | "plain" | "quiet"; className?: string; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
    return (
        <button type="button" {...props} className={cn(display, styles["fx-lift"], focus, "min-h-12 cursor-pointer text-lg leading-tight text-[#2b1b3d] disabled:cursor-default disabled:opacity-60",
            tone === "quiet" ? "px-1 underline" : "rounded-2xl border-[3px] border-[#2b1b3d] px-4 py-1.5", tone === "gold" && "bg-[#ffd34d]", tone === "plain" && "bg-white", className)}>
            {children}
        </button>
    );
}
export const cardButton = cn(styles["fx-lift"], focus, "cursor-pointer text-[#2b1b3d]");

export function PowerBar({ share, color, className }: { share: number; color: string; className?: string }) {
    return (
        <span aria-hidden className={cn("block h-[18px] flex-1 overflow-hidden rounded-full border-2 border-[#2b1b3d] bg-[#d8cfe6]", className)}>
            <span style={{ width: `${Math.round(share * 100)}%`, backgroundColor: color }} className={cn("block h-full", styles["fx-fill"])} />
        </span>
    );
}

// In the hall there is little room on a phone, so there the bar goes under the numbers.
export function Hearts({ state, narrow = false }: { state: TowerState; narrow?: boolean }) {
    const t = useTranslations("Tower");
    // Outside a fight it is the shield that every fight begins with.
    const shield = state.screen === "fight" ? state.shield : state.startShield;
    return (
        <div className={cn(display, "flex items-center gap-2 whitespace-nowrap text-lg leading-none", narrow && "max-md:flex-wrap max-md:gap-1.5 max-md:[&_svg]:h-5 max-md:[&_svg]:w-5")}>
            <Heart aria-hidden className="h-6 w-6 shrink-0 fill-[#d3264b] text-[#d3264b]" />
            <PowerBar share={state.hearts / MAX_HEARTS} color="#e2395c" className={narrow ? "max-md:order-last max-md:h-3.5 max-md:basis-full" : undefined} />
            <span aria-label={t("heartsLabel", { hearts: state.hearts })}>{state.hearts} / {MAX_HEARTS}</span>
            {shield > 0 && <span aria-label={t("shieldLabel", { shield })} className="flex items-center gap-1 text-[#1f5fc0]"><Shield aria-hidden className="h-6 w-6 fill-[#1f5fc0]" />{shield}</span>}
        </div>
    );
}

export function useHelperName() {
    const tGames = useTranslations("MiniGames");
    return useCallback((id: PieceId) => tGames(`${id}Name`), [tGames]);
}

export function Team({ helpers, className }: { helpers: HelperId[]; className?: string }) {
    const nameOf = useHelperName();
    if (!helpers.length) return null;
    return <ul className={cn("mt-1.5 flex gap-1", className)}>{helpers.map(id => <li key={id}><span className="sr-only">{nameOf(id)}</span><Character who={id} className="h-10 w-10" /></li>)}</ul>;
}

// The tower's pictures: monsters and quiet rooms. The lamya closes the eyes of every head that has no strength left.
export function TowerArt({ kind, heads, className }: { kind: Exclude<RoomKind, "start">; heads?: Foe["heads"]; className?: string }) {
    const file = kind === "lamya" ? `lamya-${HEADS.map(head => !heads || heads[head] > 0 ? 1 : 0).join("")}` : kind;
    return <Image src={`/img/tower/${file}.svg`} alt="" width={208} height={208} loading="eager" draggable={false} className={className} />;
}

export function useTowerText() {
    const t = useTranslations("Tower");
    const tKinds = useTranslations("PuzzleCategories");
    const locale = useLocale();
    const both = useCallback((text: TowerText) => text[locale === "bg" ? 1 : 0], [locale]);
    const kind = useCallback((name: string) => tKinds.has(name) ? tKinds(name) : name, [tKinds]);
    const opening = useCallback((id: string) => { const found = findTowerOpening(id); return found ? both(found.name) : id; }, [both]);
    // Turns a line of the rules into the child's language.
    const say = useCallback(({ key, values }: Line) => t(key, {
        ...values,
        ...(values?.kind ? { kind: kind(String(values.kind)) } : {}),
        ...(values?.opening ? { opening: opening(String(values.opening)) } : {}),
    }), [t, kind, opening]);
    return { t, both, kind, opening, say };
}
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
