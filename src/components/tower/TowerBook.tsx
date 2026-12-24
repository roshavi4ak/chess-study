"use client";

import { Check } from "lucide-react";
import { LINE_BONUSES } from "@/lib/tower";
import { findTowerOpening, numberedLine, TOWER_OPENINGS } from "@/lib/towerOpenings";
import { cn } from "@/lib/utils";
import { cardButton, display, plate, TowerArt, TowerButton, useTowerText, type TowerProps } from "./parts";

// The opening book: the child chooses an opening and plays its three lines without a mistake, each for a bonus.
export default function TowerBook({ state, dispatch }: TowerProps) {
    const { t, both } = useTowerText();
    const { phase, line } = state.book, opening = state.book.opening ? findTowerOpening(state.book.opening) : undefined, task = state.task?.type === "opening" ? state.task : null;
    // From level 2 on the line disappears with the first move.
    const reading = !!task && !task.done && (task.waits || state.level === 0);
    return (
        <section aria-labelledby="tower-book" className={cn(plate, "flex min-w-0 flex-[1_1_340px] flex-col gap-3.5 rounded-[20px] border-4 bg-[#fff9ea] px-4 pb-5 pt-4 md:max-w-[700px]", opening && "max-md:gap-2")}>
            <div className={cn("flex items-center gap-3.5", opening && "max-md:hidden")}>
                <TowerArt kind="book" className="h-[104px] w-[104px] shrink-0" />
                <div><h1 id="tower-book" className={cn(display, "text-[2rem] leading-tight")}>{t("room_book")}</h1><p className="mt-1.5 text-lg font-semibold leading-snug">{t("bookText")}</p></div>
            </div>
            {opening && <h2 className={cn(display, "text-[1.6rem] leading-tight")}>{both(opening.name)}</h2>}
            <ol className="space-y-2">
                {LINE_BONUSES.map((bonus, index) => {
                    const won = !!opening && (index < line || (index === line && phase === "good")), now = !!opening && index === line && !won;
                    return (
                        <li key={bonus} className={cn("flex items-center gap-2.5 rounded-[14px] border-[3px] border-[#2b1b3d] px-3 py-2", won ? "bg-[#c9f2d8]" : now ? "bg-[#ffeaa6]" : "bg-[#f4effa]", opening && index !== line && "max-md:hidden")}>
                            <span aria-hidden className={cn(display, "w-5 shrink-0 text-2xl leading-none")}>{index + 1}</span>
                            <span className="min-w-0 flex-1 font-semibold leading-tight"><b className={cn(display, "text-[1.2rem]")}>{opening ? both(opening.lines[index].name) : t("lineNumber", { now: index + 1 })}</b><br />{t(`bonus_${bonus}`)}</span>
                            {won && <><Check aria-hidden className="h-8 w-8 text-[#1b7a4b]" strokeWidth={4} /><span className="sr-only">{t("done")}</span></>}
                        </li>
                    );
                })}
            </ol>
            {!opening && <>
                <h2 className={cn(display, "mt-1 text-2xl leading-tight")}>{t("whichOpening")}</h2>
                <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-2.5">
                    {TOWER_OPENINGS.filter(({ side }) => side === "w" || state.level > 2).map(({ id, name, side }) => (
                        <li key={id} className="flex">
                            <button type="button" onClick={() => dispatch({ type: "openBook", opening: id })} className={cn(cardButton, "flex min-h-[58px] w-full items-center gap-2.5 rounded-[14px] border-[3px] border-[#2b1b3d] bg-white px-3 py-2 text-left font-semibold leading-tight")}>
                                <span aria-hidden className={cn("h-[26px] w-[26px] shrink-0 rounded-full border-[3px] border-[#2b1b3d]", side === "w" ? "bg-white" : "bg-[#2b1b3d]")} />
                                <span><b className={cn(display, "text-lg leading-tight")}>{both(name)}</b><br />{t(side === "w" ? "withWhite" : "withBlack")}</span>
                            </button>
                        </li>
                    ))}
                </ul>
                <TowerButton tone="quiet" className="self-start text-base text-[#4b2f86]" onClick={() => dispatch({ type: "leaveBook" })}>{t("notNow")}</TowerButton>
            </>}
            {opening && task && (
                <div className={cn("min-h-[92px] rounded-[14px] border-[3px] border-dashed border-[#8a7a9c] bg-white px-3.5 py-2.5", phase !== "play" && "fx-fade")}>
                    <p className="mb-1.5 font-bold">{t(reading ? (state.level ? "readLineHides" : "readLine") : task.done ? "wholeLine" : "noMistakes")}</p>
                    <p className={cn(display, "text-xl leading-normal")}>{reading || task.done ? numberedLine(opening.lines[line].san) : t("lineHidden")}</p>
                </div>
            )}
        </section>
    );
}
