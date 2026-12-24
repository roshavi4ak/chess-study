"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { finishTower, getTowerPuzzles, loadTower, saveTower } from "@/app/actions/tower";
import { recordStudentActivity } from "@/lib/recordStudentActivity";
import { playSound } from "@/lib/sounds";
import { newClimb, resumeClimb, saveOf, ticking, towerReducer, type TowerSave, type TowerState } from "@/lib/tower";
import { cn } from "@/lib/utils";
import { plate, TowerButton } from "./parts";
import TaskPanel from "./TaskPanel";
import TowerBook from "./TowerBook";
import { Cards, Stage } from "./TowerFight";
import TowerLevels from "./TowerLevels";
import TowerMap from "./TowerMap";
import TowerRooms from "./TowerRooms";
import styles from "./tower.module.css";

export interface TowerStart { saved: TowerSave | null; passed: number[]; suits: number }

// Fewer puzzles than this, and the next ones are already on their way.
const FEW_PUZZLES = 6;

export default function TowerGame({ start }: { start: TowerStart }) {
    const [climb, setClimb] = useState<{ id: number; state: TowerState; saved: TowerSave | null } | null>(null);
    const [saved, setSaved] = useState(start.saved);
    const [passed, setPassed] = useState(start.passed);
    const [opening, setOpening] = useState<number | null>(null);
    const [failed, setFailed] = useState(false);
    const [asking, setAsking] = useState<number | null>(null);

    async function open(level: number, save: TowerSave | null) {
        setOpening(level);
        setFailed(false);
        try {
            const kit = await loadTower(level, save?.lastRating);
            setClimb(last => ({ id: (last?.id ?? 0) + 1, state: save ? resumeClimb(save, kit) : newClimb(level, kit), saved: save }));
            setAsking(null);
            recordStudentActivity({ action: "tower", subject: String(level + 1) });
        } catch {
            setClimb(null);
            setFailed(true);
        } finally {
            setOpening(null);
        }
    }
    const leave = (save: TowerSave | null) => { setSaved(save); setClimb(null); };

    if (climb) {
        return (
            <Climb key={climb.id} start={climb.state} saved={climb.saved} onLeave={leave}
                onPassed={() => { setSaved(null); setPassed(levels => [...new Set([...levels, climb.state.level])]); }}
                onNextLevel={() => { leave(null); void open(climb.state.level + 1, null); }} />
        );
    }
    return (
        <div className={cn(styles.sky, "min-h-[calc(100dvh-4rem)]")}>
            <TowerLevels saved={saved} passed={passed} suits={start.suits} opening={opening} failed={failed} asking={asking}
                onChoose={level => { if (saved) { setAsking(level); window.scrollTo?.({ top: 0, behavior: "smooth" }); } else void open(level, null); }}
                onContinue={() => { if (saved) void open(saved.level, saved); }}
                onReplace={yes => { if (yes && asking !== null) void open(asking, null); else setAsking(null); }} />
        </div>
    );
}

interface ClimbProps { start: TowerState; saved: TowerSave | null; onLeave: (save: TowerSave | null) => void; onPassed: () => void; onNextLevel: () => void }

function Climb({ start, saved, onLeave, onPassed, onNextLevel }: ClimbProps) {
    const t = useTranslations("Tower");
    const tCommon = useTranslations("Common");
    const [state, dispatch] = useReducer(towerReducer, start);
    const { screen, next, cue, beat, kit, level } = state, solving = !!state.task;

    // What follows by itself: the monster's answer, the opponent's move, the hit after a solved task.
    useEffect(() => {
        if (!next) return;
        const timer = setTimeout(() => dispatch(next.action), next.ms);
        return () => clearTimeout(timer);
    }, [next]);

    const runs = ticking(state);
    useEffect(() => {
        if (!runs) return;
        const timer = setInterval(() => dispatch({ type: "tick" }), 1000);
        return () => clearInterval(timer);
    }, [runs]);

    useEffect(() => { if (cue) playSound(cue); }, [cue, beat]);

    // The next puzzles, always above the hardest one the child already has.
    const few = kit.puzzles.length < FEW_PUZZLES, after = kit.puzzles[kit.puzzles.length - 1]?.rating ?? state.lastRating;
    const [tries, setTries] = useState(0);
    useEffect(() => {
        if (!few) return;
        let stale = false, timer: ReturnType<typeof setTimeout> | undefined;
        getTowerPuzzles(level, after)
            .then(puzzles => { if (!stale && puzzles.length) dispatch({ type: "puzzles", puzzles }); })
            .catch(() => { if (!stale) timer = setTimeout(() => setTries(count => count + 1), 5000); });
        return () => { stale = true; clearTimeout(timer); };
    }, [few, after, level, tries]);

    // The climb is saved between tasks, and the finished tower once at the end.
    const save = saveOf(state), text = save && JSON.stringify(save);
    const known = saved && JSON.stringify(saved), latest = useRef(known), stored = useRef(known);
    const [trouble, setTrouble] = useState(false);
    const store = useCallback(async () => {
        const wanted = latest.current;
        if (!wanted || wanted === stored.current) return;
        await saveTower(JSON.parse(wanted));
        stored.current = wanted;
    }, []);
    useEffect(() => {
        if (!text) return;
        latest.current = text;
        store().then(() => setTrouble(false), () => setTrouble(true));
    }, [text, store]);

    const [winLost, setWinLost] = useState(false);
    const finish = () => store()
        .then(() => finishTower({ done: state.done, topRating: state.topRating, streakBest: state.streakBest }))
        .then(() => { setWinLost(false); onPassed(); }, () => setWinLost(true));
    const finished = useRef(false);
    useEffect(() => {
        if (screen !== "win" || finished.current) return;
        finished.current = true;
        void finish();
    });

    // On a phone the board opens below the battle, and the hit is played above it.
    const top = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (screen === "map") return;
        const board = solving && window.innerWidth < 768 ? panel.current : null;
        (board ?? top.current)?.scrollIntoView?.({ block: board ? "nearest" : "start", behavior: "smooth" });
    }, [screen, solving]);

    const props = { state, dispatch };
    return (
        <div ref={top} className={cn(screen === "map" ? styles.sky : styles.night, "min-h-[calc(100dvh-4rem)]")}>
            {trouble && screen !== "win" && (
                <div role="alert" className="flex flex-wrap items-center justify-center gap-3 bg-[#ffd0c9] px-4 py-2 font-bold text-[#2b1b3d]">
                    {t("notSaved")}<TowerButton tone="plain" className="min-h-10 text-base" onClick={() => { store().then(() => setTrouble(false), () => setTrouble(true)); }}>{tCommon("tryAgain")}</TowerButton>
                </div>
            )}
            {screen === "map" ? <TowerMap {...props} onChange={() => onLeave(save)} />
                : screen === "fight" && state.foe ? (
                    <div className="mx-auto flex max-w-[1250px] flex-wrap items-start justify-center gap-x-[22px] gap-y-3.5 px-3.5 pb-6 pt-3.5">
                        <Stage state={state} foe={state.foe} />
                        <div ref={panel} className="min-w-0 max-w-[500px] flex-[1_1_340px]">{solving ? <TaskPanel {...props} /> : <Cards {...props} foe={state.foe} />}</div>
                    </div>
                ) : screen === "book" ? (
                    <div className="mx-auto flex max-w-[1250px] flex-wrap items-start justify-center gap-x-[22px] gap-y-3.5 px-3.5 pb-6 pt-3.5">
                        <TowerBook {...props} />
                        {solving && <div ref={panel} className="min-w-0 max-w-[500px] flex-[1_1_340px]"><TaskPanel {...props} /></div>}
                    </div>
                ) : (
                    <div className="px-3.5 py-8">
                        <TowerRooms {...props} onChange={() => onLeave(null)} onNextLevel={onNextLevel} saved={winLost && (
                            <div role="alert" className={cn(plate, "flex flex-wrap items-center justify-center gap-3 bg-[#ffd0c9] px-4 py-2 font-bold")}>
                                {t("winNotSaved")}<TowerButton tone="plain" onClick={() => void finish()}>{tCommon("tryAgain")}</TowerButton>
                            </div>
                        )} />
                    </div>
                )}
        </div>
    );
}
