"use client";

import Image from "next/image";
import { Heart, Shield, Star, Sword, Timer } from "lucide-react";
import { useTranslations } from "next-intl";
import Character from "@/components/Character";
import { HEADS, levelOf, MONSTERS, plannedHit, quizHit, STREAK_MAX, streakHit, strengthOf, TASK_TYPES, taskSeconds, trickOf, weakTo, type Foe, type TaskType, type TowerState } from "@/lib/tower";
import { cn } from "@/lib/utils";
import { cardButton, clock, display, Hearts, plate, PowerBar, TASK_COLORS, TaskBadge, TaskIcon, Team, TowerArt, useTowerText, type TowerProps } from "./parts";
import styles from "./tower.module.css";

const PICTURES: Record<TaskType, string> = { puzzle: "world-knight", streak: "activity-streak", solo: "activity-solo", opening: "activity-freeplay", quiz: "activity-puzzles", find: "activity-coordinates" };

function Torch({ left }: { left: string }) {
    return (
        <svg aria-hidden viewBox="0 0 60 120" style={{ left }} className="absolute top-[33%] w-[7%] min-w-6 overflow-visible" stroke="#2b1b3d" strokeWidth="4">
            <path d="M22 56h16l-4 56h-8Z" fill="#8a5a3c" /><path d="M16 50h28v10H16Z" fill="#6b4a35" />
            <g className={styles["fx-flame"]}><path d="M30 4c3 14 16 20 16 32 0 10-7 16-16 16s-16-6-16-16c0-12 13-16 16-32Z" fill="#ff8a2b" /><path d="M31 26c2 8 7 9 7 16 0 5-3 8-8 8s-8-3-8-8c0-7 7-8 9-16Z" fill="#ffe27a" stroke="none" /></g>
        </svg>
    );
}

// The hall where Pepi meets the monster: everything that happens in the fight is played here.
export function Stage({ state, foe }: { state: TowerState; foe: Foe }) {
    const { t, say } = useTowerText();
    const tGames = useTranslations("MiniGames");
    const { effect } = state, trick = trickOf(state.level, foe.kind), boss = foe.kind === "lamya", { weak } = MONSTERS[foe.kind], striking = effect === "bite" || effect === "block";
    // The friends move when something happens and stand still while the child thinks.
    const calm = state.task ? "" : styles["fx-breathe"];
    const hero = effect === "hit" ? styles["fx-jab"] : effect === "bite" ? styles["fx-hurt"] : effect ? styles["fx-brace"] : calm;
    const monster = !foe.hp ? styles["fx-gone"] : effect === "hit" ? styles["fx-hurt"] : striking ? styles["fx-bash"] : calm;
    const row = "mt-1.5 items-center gap-1.5 text-[0.95rem] font-bold leading-tight";
    return (
        <section aria-label={t("battle")} className={cn(styles.stage, state.task && styles.solving, "min-w-0 flex-[1_1_340px] rounded-[20px] border-4 border-[#2b1b3d] md:max-w-[760px]")}>
            <div aria-hidden className={cn(styles.bricks, "absolute inset-0")} />
            <Torch left="5%" /><Torch left="45%" />
            <div aria-hidden className={styles.floor} />
            <div className={styles.hero}>
                <div className={cn("relative", hero)}>
                    <Character who="pawn" mood={effect === "guard" || (effect === "hit" && !foe.hp) ? "cheer" : "idle"} className={cn("block aspect-square w-full", styles.shadow)} />
                    {(effect === "guard" || effect === "block") && <Shield aria-hidden strokeWidth={1.3} className="fx-pop absolute right-[-14%] top-[26%] h-auto w-[62%] fill-[#ffd34d] text-[#2b1b3d]" />}
                </div>
                {effect === "bite" && <span className={cn(display, styles.loss, styles["fx-rise"], "left-[30%] top-[-14%]")}>-{state.pain}</span>}
            </div>
            <div className={styles.foe}>
                <div className={monster}><TowerArt kind={foe.kind} heads={foe.heads} className={cn("h-auto w-full", styles.shadow)} /></div>
                {effect === "hit" && <span className={cn(display, styles.loss, styles["fx-rise"], "left-[34%] top-[4%]")}>-{foe.loss}</span>}
            </div>
            <div className="absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2.5">
                <div className={cn(plate, "min-w-0 flex-[0_1_310px] px-3 py-2")}>
                    <b className={cn(display, "mb-1 block text-base leading-tight md:text-lg")}>{tGames("pawnName")}</b>
                    <Hearts state={state} narrow />
                    <Team helpers={state.helpers} className={styles.extra} />
                </div>
                <div className={cn(plate, "min-w-0 flex-[0_1_340px] px-3 py-2")}>
                    <h2 className={cn(display, "mb-1 text-lg leading-tight")}>{t(`monster_${foe.kind}`)}</h2>
                    {boss ? (
                        <ul className={cn(styles.heads, "space-y-1")}>
                            {HEADS.map(head => (
                                <li key={head} data-asleep={!foe.heads[head] || undefined} className={cn(display, "flex items-center gap-1.5 leading-none")}>
                                    <span className="sr-only">{t(`task_${head}`)}</span><TaskBadge type={head} className="h-6 w-6" />
                                    <PowerBar share={foe.heads[head] / foe.head} color={TASK_COLORS[head]} className="h-4" /><span className="w-7 whitespace-nowrap">{foe.heads[head] || t("asleep")}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className={cn(display, "flex items-center gap-2 text-lg leading-none")}>
                            <Heart aria-hidden className="h-6 w-6 shrink-0 fill-[#7a5aa6] text-[#7a5aa6]" /><PowerBar share={foe.hp / foe.max} color="#8b5fc7" /><span aria-label={t("monsterHeartsLabel", { hearts: foe.hp })}>{foe.hp}</span>
                        </div>
                    )}
                    {weak && <p className={cn(styles.extra, "flex", row)}><TaskBadge type={weak} className="h-6 w-6" /><span><span className={styles.wide}>{t("weakSpot")} </span>{t(`many_${weak}`)}</span></p>}
                    {trick && <p className={cn(styles.extra, "flex", row, "text-[#7a4a00]")}><Star aria-hidden className="h-5 w-5 shrink-0 fill-[#c98a00] text-[#c98a00]" />{t(`trick_${trick}`)}</p>}
                    {foe.hp > 0 && !striking && <p className={cn(styles.extra, "flex", row, "text-[#a3172f]")}><Sword aria-hidden className="h-5 w-5 shrink-0" />{t("willHit", { force: plannedHit(state, foe) })}</p>}
                </div>
            </div>
            <p aria-live="polite" className={cn(plate, display, styles.extra, "absolute inset-x-2.5 bottom-2.5 flex justify-center px-3.5 py-2 text-center text-[clamp(1.05rem,2vw,1.35rem)] leading-tight")}>{say(state.say)}</p>
        </section>
    );
}

// The six task cards. The card played last rests for one turn, so the child tries different kinds of chess.
export function Cards({ state, foe, dispatch }: TowerProps & { foe: Foe }) {
    const { t } = useTowerText();
    const { level } = state, { help, squares } = levelOf(state), busy = !!state.next, next = state.kit.puzzles[0];
    const text = (type: TaskType) => {
        switch (type) {
            case "puzzle": return next ? t("card_puzzle", { rating: next.rating }) : t("card_puzzleWait");
            case "opening": return t(`card_opening_${help}`);
            case "find": return t(level ? "card_findBlind" : "card_find", { count: squares });
            default: return t(`card_${type}`);
        }
    };
    const strength = (type: TaskType) => {
        const twice = weakTo(foe, type) ? 2 : 1;
        if (type === "streak") return t("hitRange", { from: streakHit(state, 1), to: streakHit(state, STREAK_MAX) });
        if (type === "quiz") return t("hitUpTo", { value: quizHit(state, 3) * twice });
        return t(type === "find" ? "guard" : "hit", { value: strengthOf(state, type) * twice });
    };
    return (
        <section aria-label={t("chooseCard")}>
            <h2 className={cn(display, "mb-2.5 text-[1.6rem] leading-tight text-white")}>{t(busy ? "watch" : "chooseCard")}</h2>
            <ul className="grid grid-cols-2 gap-3 min-[1081px]:grid-cols-3">
                {TASK_TYPES.map((type, index) => {
                    const rests = state.rests === type, weak = weakTo(foe, type) && !rests, seconds = taskSeconds(level, type, trickOf(level, foe.kind));
                    return (
                        <li key={type} style={{ animationDelay: `${index * 60}ms` }} className={cn(styles["fx-deal"], "flex")}>
                            <button type="button" onClick={() => dispatch({ type: "play", task: type })} aria-disabled={busy || rests}
                                className={cn(cardButton, "relative flex w-full min-w-0 flex-col overflow-hidden rounded-[18px] border-4 border-[#2b1b3d] bg-white text-left shadow-[0_5px_0_rgb(0_0_0/0.35)]", busy && "opacity-70")}>
                                <span className={cn("block w-full", rests && "opacity-55 grayscale")}>
                                    <Image src={`/img/cards/${PICTURES[type]}.webp`} alt="" width={640} height={640} className="aspect-[2.2] w-full object-cover object-[50%_22%] md:aspect-[1.55]" />
                                    <span style={{ backgroundColor: TASK_COLORS[type] }} className={cn(display, "flex min-h-14 items-center gap-1.5 px-2 py-1.5 text-lg leading-tight text-white")}><TaskIcon type={type} />{t(`task_${type}`)}</span>
                                    <span className="block min-h-[45px] px-2.5 pb-1 pt-1.5 text-[0.95rem] font-semibold leading-tight">{text(type)}</span>
                                </span>
                                {seconds > 0 && !rests && <span className={cn(display, "absolute right-2 top-2 flex items-center gap-1 rounded-[10px] border-2 border-[#2b1b3d] bg-white px-2 py-0.5 leading-tight")}><Timer aria-hidden className="h-[18px] w-[18px]" />{clock(seconds)}</span>}
                                <span className={cn(display, "mt-auto flex w-full items-center gap-1 whitespace-nowrap px-2 pb-2.5 pt-0.5 text-lg leading-tight")}>
                                    {rests ? t("rests") : <>{type === "find" ? <Shield aria-hidden className="h-5 w-5 shrink-0 fill-[#1f5fc0] text-[#1f5fc0]" /> : <Sword aria-hidden className="h-5 w-5 shrink-0 text-[#a3172f]" strokeWidth={2.6} />}{strength(type)}</>}
                                    {weak && <span className="ml-auto rounded-[10px] border-2 border-[#2b1b3d] bg-[#ffd34d] px-1.5 text-base"><span aria-hidden>x2</span><span className="sr-only">{t("double")}</span></span>}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
