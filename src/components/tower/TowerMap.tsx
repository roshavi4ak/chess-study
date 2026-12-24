"use client";

import { useEffect, useRef } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import Character from "@/components/Character";
import { isLastTower, isMonster, kindOf, MONSTERS, nextRooms, ROOM_IDS, ROOMS, TOP_ROOM, TOWER_LEVELS, type RoomId, type TowerState } from "@/lib/tower";
import { cn } from "@/lib/utils";
import { cardButton, display, Hearts, plate, TASK_COLORS, TaskBadge, TaskIcon, Team, TowerArt, TowerButton, useTowerText, type TowerProps } from "./parts";
import styles from "./tower.module.css";

const FLOOR = 84, HEIGHT = 754, TOP_FLOOR = 8;
const LEVEL_COLORS = ["#1b7a4b", "#8a4b1c", "#6b35a8", "#1f5fc0", "#b02a6b", "#8a5a00"];
export const levelColor = (level: number) => LEVEL_COLORS[level];
// The height of a room's middle above the ground.
const heightOf = (room: RoomId) => ROOMS[room].floor === TOP_FLOOR ? 672 : (ROOMS[room].floor - 1) * FLOOR + FLOOR / 2;
// Each next tower has its own colour of stone.
const TINTS = [0, 285, 60];

export default function TowerMap({ state, dispatch, onChange }: TowerProps & { onChange: () => void }) {
    const { t, say } = useTowerText();
    const tLevels = useTranslations("Levels");
    const { towers, who } = TOWER_LEVELS[state.level];
    return (
        <div className={cn(styles.layout, "px-3.5 pb-7 pt-5")}>
            <div className={cn(styles.intro, "space-y-3.5")}>
                <section className={cn(plate, "px-4 py-3.5")}>
                    <h1 className={cn(display, "text-[2.1rem] leading-tight")}>{t("title")}</h1>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span style={{ backgroundColor: levelColor(state.level) }} className={cn(display, "rounded-xl px-3 py-1 text-white")}>{t("levelTitle", { name: tLevels(`group_${who}`) })}</span>
                        {towers.length > 1 && <span className={display}>{t("towerNow", { now: state.act + 1, total: towers.length })}</span>}
                        <TowerButton tone="plain" onClick={onChange} className="ml-auto min-h-11 rounded-xl border-2 text-base">{t("change")}</TowerButton>
                    </div>
                    <p className="mb-3 mt-2.5 text-[1.05rem] font-semibold leading-snug">{t(isLastTower(state.level, state.act) ? "goalLast" : "goalNext")}</p>
                    <Hearts state={state} />
                    <Team helpers={state.helpers} />
                </section>
                <div className="flex items-center gap-2.5">
                    <Character who="pawn" mood="wave" className="h-20 w-20" />
                    <p aria-live="polite" className={cn(plate, "flex-1 px-3.5 py-2.5 text-lg font-bold leading-snug")}>{say(state.say)}</p>
                </div>
            </div>
            <Tower state={state} dispatch={dispatch} />
            <Legend tricks={state.level > 1} />
        </div>
    );
}

function Tower({ state, dispatch }: TowerProps) {
    const t = useTranslations("Tower");
    const hero = useRef<HTMLDivElement>(null);
    const open = nextRooms(state.room);
    // On a phone the ground floor lies far below the title.
    useEffect(() => { hero.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }); }, [state.room, state.act]);

    const walked = (from: RoomId, to: RoomId) => state.path.includes(from) && state.path[state.path.indexOf(from) + 1] === to;
    return (
        <section aria-label={t("title")} className={styles.tower}>
            <div aria-hidden className="flex h-6 gap-[6%] px-[3px]">{Array.from({ length: 6 }, (_, index) => <span key={index} className="flex-1 rounded-t border-4 border-b-0 border-[#2b1b3d] bg-[#8f79b0]" />)}</div>
            <div style={{ height: HEIGHT + 8 }} className="relative overflow-hidden rounded-b-md border-4 border-[#2b1b3d]">
                <div aria-hidden style={{ filter: `hue-rotate(${TINTS[state.act]}deg)` }} className="absolute inset-0">
                    {Array.from({ length: TOP_FLOOR }, (_, index) => index + 1).map(floor => (
                        <div key={floor} style={{ bottom: (floor - 1) * FLOOR, height: floor < TOP_FLOOR ? FLOOR : HEIGHT - 7 * FLOOR, backgroundColor: floor === TOP_FLOOR ? "#8f79b0" : floor % 2 ? "#d6cbe4" : "#c8bbda" }}
                            className={cn(styles.bricks, "absolute inset-x-0 border-b-[7px] border-[#6b4a35]")}>
                            <span className={cn(display, "absolute bottom-1 left-1.5 text-xl leading-none", floor === TOP_FLOOR ? "text-white" : "text-[#2b1b3d]")}>{floor}</span>
                        </div>
                    ))}
                </div>
                <svg aria-hidden viewBox={`0 0 100 ${HEIGHT}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
                    {ROOM_IDS.flatMap(from => nextRooms(from).map(to => {
                        const been = walked(from, to), can = from === state.room;
                        return <line key={from + to} x1={ROOMS[from].x} y1={HEIGHT - heightOf(from)} x2={ROOMS[to].x} y2={HEIGHT - heightOf(to)} vectorEffect="non-scaling-stroke" strokeLinecap="round"
                            stroke={been ? "#7a4a12" : can ? "#d9620f" : "#a596b8"} strokeWidth={been || can ? 6 : 4} strokeDasharray={been ? undefined : "3 10"} />;
                    }))}
                </svg>
                {ROOM_IDS.map(id => <Room key={id} id={id} state={state} open={open.includes(id)} onEnter={() => dispatch({ type: "enter", room: id })} />)}
                <div ref={hero} style={{ left: `${ROOMS[state.room].x}%`, bottom: heightOf(state.room) - 32 }} className={cn(styles["fx-walk"], styles.shadow, "pointer-events-none absolute -ml-9 scroll-mb-6 scroll-mt-56")}>
                    <Character who="pawn" className="h-[72px] w-[72px]" />
                </div>
            </div>
        </section>
    );
}

function Room({ id, state, open, onEnter }: { id: RoomId; state: TowerState; open: boolean; onEnter: () => void }) {
    const t = useTranslations("Tower");
    const kind = kindOf(state, id), weak = isMonster(kind) ? MONSTERS[kind].weak : "", been = state.path.includes(id), size = id === TOP_ROOM ? 136 : 66;
    const name = isMonster(kind) ? t(`monster_${kind}`) : t(`room_${kind}`);
    return (
        <button type="button" onClick={onEnter} style={{ left: `${ROOMS[id].x}%`, bottom: heightOf(id) - size / 2, width: size, height: size, marginLeft: -size / 2 }}
            aria-label={[weak ? t("roomWeak", { room: name, floor: ROOMS[id].floor, weak: t(`many_${weak}`) }) : t("roomLabel", { room: name, floor: ROOMS[id].floor }), open && t("roomOpen")].filter(Boolean).join(", ")}
            className={cn(cardButton, "absolute rounded-full border-4", open ? cn(styles["fx-room"], "border-[#2b1b3d] bg-[#ffd34d]") : been ? "border-[#2b1b3d] bg-white" : "border-[#8a7a9c] bg-[#e4dbef]")}>
            {kind !== "start" && <TowerArt kind={kind} className={cn("absolute left-[9%] top-[8%] h-[82%] w-[82%]", !open && !been && "opacity-75 grayscale-[.45]")} />}
            {weak && <TaskBadge type={weak} className="absolute -bottom-1.5 -right-2 border-2 border-white" />}
            {been && id !== state.room && <span className="absolute -left-1.5 -top-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#1b7a4b] text-white"><Check aria-hidden className="h-4 w-4" strokeWidth={4} /></span>}
        </button>
    );
}

const ROOM_HELP = ["talasam", "owl", "book", "fire", "chest"] as const;
const TRICK_HELP = ["samodiva", "varkolak", "hala", "book"] as const;
const WEAK_TASKS = ["puzzle", "solo", "opening", "quiz"] as const;

function Legend({ tricks }: { tricks: boolean }) {
    const t = useTranslations("Tower");
    return (
        <section className={cn(plate, styles.legend, "px-4 pb-4 pt-3.5")}>
            <h2 className={cn(display, "mb-2.5 text-[1.4rem] leading-tight")}>{t(tricks ? "tricksTitle" : "roomsTitle")}</h2>
            <ul className="space-y-2.5 font-medium leading-snug">
                {tricks
                    ? TRICK_HELP.map(kind => <li key={kind} className="flex items-center gap-2.5"><TowerArt kind={kind} className="h-[52px] w-[52px]" />{t(`help_${kind}`)}</li>)
                    : ROOM_HELP.map(kind => <li key={kind} className="flex items-center gap-3"><TowerArt kind={kind} className="h-[46px] w-[46px]" /><span><b className={cn(display, "text-lg")}>{t(kind === "talasam" ? "room_monster" : `room_${kind}`)}</b><br />{t(`about_${kind}`)}</span></li>)}
            </ul>
            <p className="mb-2 mt-3.5 font-bold leading-snug">{t("weakInfo")}</p>
            <ul className="flex flex-wrap gap-x-3.5 gap-y-2 font-semibold">
                {WEAK_TASKS.map(type => <li key={type} className="flex items-center gap-1.5"><span style={{ backgroundColor: TASK_COLORS[type] }} className="flex h-7 w-7 items-center justify-center rounded-full"><TaskIcon type={type} className="h-4 w-4" /></span>{t(`many_${type}`)}</li>)}
            </ul>
        </section>
    );
}
