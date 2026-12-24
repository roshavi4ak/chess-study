"use client";

import type { ReactNode } from "react";
import { Heart, Sword } from "lucide-react";
import { useTranslations } from "next-intl";
import Character from "@/components/Character";
import { Confetti } from "@/components/Celebration";
import { COUNTED, levelOf, offers, TOWER_LEVELS, type TowerState } from "@/lib/tower";
import { cn } from "@/lib/utils";
import { cardButton, display, plate, TASK_COLORS, TaskIcon, TowerArt, TowerButton, useHelperName, useTowerText, type TowerProps } from "./parts";

function RoomPage({ art, title, children }: { art: ReactNode; title: string; children: ReactNode }) {
    return (
        <section className={cn(plate, "fx-pop mx-auto flex max-w-[720px] flex-col items-center gap-3.5 rounded-3xl border-4 px-5 pb-7 pt-6 text-center")}>
            {art}<h1 className={cn(display, "text-[2rem] leading-tight")}>{title}</h1>{children}
        </section>
    );
}
const Words = ({ children }: { children: ReactNode }) => <p className="max-w-[520px] text-[1.2rem] font-semibold leading-snug">{children}</p>;
const Row = ({ children }: { children: ReactNode }) => <div className="flex w-full flex-wrap justify-center gap-3.5">{children}</div>;
const BigArt = ({ kind }: { kind: "chest" | "fire" | "owl" }) => <TowerArt kind={kind} className="h-[170px] w-[170px]" />;

function ChoiceCard({ art, title, text, onClick }: { art: ReactNode; title: string; text: string; onClick: () => void }) {
    return (
        <button type="button" onClick={onClick} className={cn(cardButton, "flex max-w-[300px] flex-[1_1_190px] flex-col items-center gap-1.5 rounded-[18px] border-4 border-[#2b1b3d] bg-[#fff4cf] px-3 py-3.5 text-[1.05rem] font-semibold leading-snug")}>
            {art}<b className={cn(display, "text-[1.3rem] leading-tight")}>{title}</b>{text}
        </button>
    );
}

// The quiet rooms and the moments between fights.
export default function TowerRooms({ state, dispatch, onChange, onNextLevel, saved }: TowerProps & { onChange: () => void; onNextLevel: () => void; saved: ReactNode }) {
    const { t } = useTowerText();
    const helperName = useHelperName();
    const bye = state.foe ? t(`bye_${state.foe.kind}`) : "";
    switch (state.screen) {
        case "prize": {
            const friends = offers(state);
            return (
                <RoomPage art={<Character who="pawn" mood="cheer" className="h-36 w-36" />} title={bye}>
                    <Words>{t(friends.length ? "chooseFriend" : "allFriends")}</Words>
                    {friends.length
                        ? <Row>{friends.map(id => <ChoiceCard key={id} art={<Character who={id} mood="wave" className="h-24 w-24" />} title={helperName(id)} text={t(`helps_${id}`)} onClick={() => dispatch({ type: "invite", helper: id })} />)}</Row>
                        : <TowerButton onClick={() => dispatch({ type: "takeHearts" })}>{t("takeHearts")}</TowerButton>}
                </RoomPage>
            );
        }
        case "chest": return <RoomPage art={<BigArt kind="chest" />} title={t("chestTitle")}><Words>{t("chestText")}</Words><TowerButton onClick={() => dispatch({ type: "toMap" })}>{t("takeShield")}</TowerButton></RoomPage>;
        case "fire": return (
            <RoomPage art={<BigArt kind="fire" />} title={t("room_fire")}>
                <Words>{t("fireText")}</Words>
                <Row>
                    <ChoiceCard art={<Heart aria-hidden className="h-14 w-14 fill-[#d3264b] text-[#d3264b]" />} title={t("rest")} text={t("restText")} onClick={() => dispatch({ type: "rest" })} />
                    <ChoiceCard art={<Sword aria-hidden className="h-14 w-14 text-[#a3172f]" />} title={t("train")} text={t("trainText")} onClick={() => dispatch({ type: "train" })} />
                </Row>
            </RoomPage>
        );
        case "owl": return <Owl state={state} dispatch={dispatch} />;
        case "tired": {
            const again = levelOf(state).restart;
            return <RoomPage art={<Character who="pawn" mood="comfort" className="h-36 w-36" />} title={t("tiredTitle")}><Words>{t(again ? "tiredRestart" : "tiredText")}</Words><TowerButton onClick={() => dispatch({ type: "retry" })}>{t(again ? "upAgain" : "backToFight")}</TowerButton></RoomPage>;
        }
        case "above": return <RoomPage art={<Character who="pawn" mood="cheer" className="h-36 w-36" />} title={bye}><Words>{t("aboveText")}</Words><TowerButton onClick={() => dispatch({ type: "climb" })}>{t("climb")}</TowerButton></RoomPage>;
        case "win": return <Win state={state} onChange={onChange} onNextLevel={onNextLevel} saved={saved} />;
        default: return null;
    }
}

function Owl({ state, dispatch }: TowerProps) {
    const { t, both } = useTowerText();
    const { step, picked, right } = state.owl, riddle = state.kit.riddles[0], told = picked !== null, correct = picked === riddle.correct;
    return (
        <RoomPage art={<><BigArt kind="owl" /><p className="font-bold leading-snug">{t("owlLesson", { lesson: both(riddle.from) })}<br />{t("questionNumber", { now: step + 1, total: 3 })}</p></>} title={both(riddle.prompt)}>
            <Row>
                {riddle.options.map((option, index) => (
                    <TowerButton key={index} tone="plain" disabled={told} onClick={() => dispatch({ type: "reply", choice: index })}
                        className={cn("min-h-[54px] flex-[1_1_170px] text-[1.15rem] disabled:opacity-100", told && index === riddle.correct ? "bg-[#c9f2d8]" : told && index === picked && "bg-[#ffd0c9]")}>{both(option)}</TowerButton>
                ))}
            </Row>
            {told && <>
                <p aria-live="polite" className="max-w-[560px] text-lg font-bold leading-snug">{correct ? t("right") : t("owlAnswer", { answer: both(riddle.options[riddle.correct]) })} {both(riddle.explanation)}</p>
                <TowerButton onClick={() => dispatch({ type: "nextRiddle" })}>{step < 2 ? t("nextQuestion") : t("owlGift", { right })}</TowerButton>
            </>}
        </RoomPage>
    );
}

function Win({ state, onChange, onNextLevel, saved }: { state: TowerState; onChange: () => void; onNextLevel: () => void; saved: ReactNode }) {
    const { t, opening } = useTowerText();
    const tLevels = useTranslations("Levels");
    const levelName = (level: number) => tLevels(`group_${TOWER_LEVELS[level].who}`), next = state.level + 1;
    return (
        <RoomPage art={<Character who="queen" mood="wave" className="h-52 w-52" />} title={t("winTitle")}>
            <Confetti />
            <Words>{t("winText", { level: levelName(state.level) })}</Words>
            <ul className="flex w-full flex-wrap justify-center gap-3">
                {COUNTED.map(type => (
                    <li key={type} style={{ backgroundColor: TASK_COLORS[type] }} className={cn(display, "flex flex-[1_1_96px] flex-col items-center gap-1 rounded-2xl px-2 py-3 text-lg leading-tight text-white")}>
                        <TaskIcon type={type} className="h-7 w-7" /><span className="text-[2.1rem] leading-none">{state.done[type]}</span>{t(`result_${type}`)}
                    </li>
                ))}
            </ul>
            <Words>
                {[state.topRating > 0 && t("topPuzzle", { rating: state.topRating }), state.streakBest > 0 && t("longestStreak", { count: state.streakBest }), state.learned.length > 0 && t("openingsPlayed", { names: state.learned.map(opening).join(", ") })].filter(Boolean).join(" ")}
            </Words>
            {saved}
            <Row>
                {next < TOWER_LEVELS.length && <TowerButton onClick={onNextLevel}>{t("nextLevel", { level: levelName(next) })}</TowerButton>}
                <TowerButton tone="plain" onClick={onChange}>{t("otherLevel")}</TowerButton>
            </Row>
        </RoomPage>
    );
}
