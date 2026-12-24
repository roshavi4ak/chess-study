"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import Character from "@/components/Character";
import { levelStart, LEVEL_POINTS, ROOMS, TOWER_LEVELS, type TowerSave } from "@/lib/tower";
import { cn } from "@/lib/utils";
import { cardButton, display, plate, TowerButton } from "./parts";
import { levelColor } from "./TowerMap";

// How many short facts each level card lists below its puzzle rating.
const FACTS = [3, 3, 2, 2, 2, 2];

export interface LevelsProps {
    saved: TowerSave | null;
    passed: number[];
    suits: number;
    opening: number | null;
    failed: boolean;
    asking: number | null; // The level that would replace the saved climb
    onChoose: (level: number) => void;
    onContinue: () => void;
    onReplace: (yes: boolean) => void;
}

export default function TowerLevels({ saved, passed, suits, opening, failed, asking, onChoose, onContinue, onReplace }: LevelsProps) {
    const t = useTranslations("Tower");
    const tLevels = useTranslations("Levels");
    const nameOf = (level: number) => tLevels(`group_${TOWER_LEVELS[level].who}`), busy = opening !== null;
    return (
        <div className="mx-auto max-w-[1180px] px-4 pb-12 pt-7">
            <h1 className={cn(display, "text-[2.5rem] leading-tight text-white sm:text-[2.75rem]")}>{t("title")}</h1>
            <p className="mb-6 mt-2 text-xl font-semibold leading-snug text-white">{t("chooseLevel")}</p>
            {failed && <p role="alert" className={cn(plate, "mb-6 bg-[#ffd0c9] px-4 py-3 text-lg font-bold")}>{t("loadError")}</p>}
            {saved && asking === null && (
                <section aria-label={t("continueTitle")} className={cn(plate, "mb-7 flex flex-wrap items-center gap-x-4 gap-y-3 border-4 bg-[#fff4cf] px-4 py-3.5")}>
                    <Character who="pawn" mood="wave" className="h-20 w-20" />
                    <div className="min-w-0 flex-[1_1_220px]">
                        <h2 className={cn(display, "text-2xl leading-tight")}>{t("continueTitle")}</h2>
                        <p className="mt-1 text-lg font-semibold leading-snug">{t("continueText", { level: nameOf(saved.level), tower: saved.act + 1, floor: ROOMS[saved.path[saved.path.length - 1]].floor, hearts: saved.hearts })}</p>
                    </div>
                    <TowerButton disabled={busy} onClick={onContinue} className="min-h-14 px-7 text-xl">{t(busy ? "loading" : "continue")}</TowerButton>
                </section>
            )}
            {saved && asking !== null && (
                <section role="alertdialog" aria-label={t("replaceTitle")} className={cn(plate, "fx-pop mb-7 border-4 bg-[#fff4cf] px-4 py-4")}>
                    <h2 className={cn(display, "text-2xl leading-tight")}>{t("replaceTitle")}</h2>
                    <p className="mt-1 text-lg font-semibold leading-snug">{t("replaceText", { level: nameOf(asking) })}</p>
                    <div className="mt-3 flex flex-wrap gap-3">
                        <TowerButton autoFocus disabled={busy} onClick={() => onReplace(false)}>{t("replaceNo")}</TowerButton>
                        <TowerButton tone="plain" disabled={busy} onClick={() => onReplace(true)}>{t("replaceYes", { level: nameOf(asking) })}</TowerButton>
                    </div>
                </section>
            )}
            <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-x-5 gap-y-6">
                {TOWER_LEVELS.map(({ who, towers }, level) => {
                    const facts = [t("fact_rating", { from: levelStart(level), to: levelStart(level) + LEVEL_POINTS }), ...Array.from({ length: FACTS[level] }, (_, index) => t(`fact_${level + 1}_${index + 1}`))];
                    return (
                        <li key={who} className="flex">
                            <button type="button" disabled={busy} onClick={() => onChoose(level)} className={cn(cardButton, "flex w-full flex-col overflow-hidden rounded-[20px] border-4 border-[#2b1b3d] bg-white text-left shadow-[0_6px_0_rgb(0_0_0/0.35)] disabled:cursor-default")}>
                                <span style={{ backgroundColor: levelColor(level) }} className={cn(display, "flex w-full items-center gap-2.5 px-4 py-2 text-[1.75rem] leading-tight text-white")}>
                                    <span className="text-[2.5rem] leading-none">{level + 1}</span><span className="flex-1">{nameOf(level)}</span>
                                    <span className="rounded-[10px] bg-white px-2.5 py-1 text-[1.05rem] text-[#2b1b3d]">{t("towers", { count: towers.length })}</span>
                                </span>
                                <span className="flex w-full flex-1 items-center gap-3 px-4 pb-5 pt-4">
                                    <Character who={who} mood={opening === level ? "cheer" : "idle"} className="aspect-square h-auto w-[31%] max-w-32" />
                                    <span className="flex min-w-0 flex-1 flex-col gap-2 text-[1.05rem] font-semibold leading-tight">
                                        {opening === level && <span className={cn(display, "text-lg")}>{t("loading")}</span>}
                                        {opening !== level && level === suits && <span className={cn(display, "self-start rounded-[10px] border-2 border-[#2b1b3d] bg-[#ffd34d] px-2 py-0.5")}>{t("suits")}</span>}
                                        {passed.includes(level) && <span className={cn(display, "flex items-center gap-1 self-start rounded-[10px] bg-[#1b7a4b] px-2 py-0.5 text-white")}><Check aria-hidden className="h-4 w-4" strokeWidth={4} />{t("passed")}</span>}
                                        {facts.map(fact => <span key={fact} className="flex gap-2"><span aria-hidden style={{ backgroundColor: levelColor(level) }} className="mt-[7px] h-2 w-2 shrink-0 rounded-full" />{fact}</span>)}
                                    </span>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
