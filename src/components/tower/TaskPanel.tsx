"use client";

import { Heart, Star, Timer, TrendingUp } from "lucide-react";
import { Chess } from "chess.js";
import { findTowerOpening } from "@/lib/towerOpenings";
import { levelOf, solution, STREAK_MAX, streakHit, ticking, weakTo, worth, type OpeningTask, type TowerState, type TowerTask } from "@/lib/tower";
import { cn } from "@/lib/utils";
import { clock, display, plate, TASK_COLORS, TaskIcon, TowerButton, useTowerText, type TowerProps } from "./parts";
import TaskBoard, { boardSide } from "./TaskBoard";
import styles from "./tower.module.css";

const cardOf = (task: TowerTask) => task.type === "puzzle" || task.type === "streak" ? task.puzzle.id : task.type === "opening" ? `${task.opening}-${task.line}` : task.type === "quiz" ? `quiz-${task.step}` : task.type;

// What the child reads above the board and below it.
function useTaskText(state: TowerState, task: TowerTask) {
    const { t, both, kind, say } = useTowerText();
    const { level } = state, simple = level < 2, { help } = levelOf(state);
    const turned = task.trick === "turn" ? t("turned") : "";
    const value = worth(state, task) * (state.foe && weakTo(state.foe, task.type) ? 2 : 1), step = "study" in task && task.study ? state.book.line + 1 : 0;

    function openingAsk(open: OpeningTask): string {
        const tip = findTowerOpening(open.opening)?.lines[open.line].tips[Math.floor(open.at / 2)];
        const parts = open.side === "b" ? [t("askBlack")] : [];
        if (help === "heart" && !open.help) return [...parts, t("askHeart")].join(" ");
        if (help === "all") {
            const { from, to } = solution(open), move = new Chess(open.fen).moves({ verbose: true }).find(option => option.from === from && option.to === to);
            if (move) parts.push(move.san.startsWith("O-O") ? t("askCastle") : t("askMove", { piece: move.piece, square: to }));
        }
        return [...parts, tip && both(tip)].filter(Boolean).join(" ");
    }
    function ask(): string {
        switch (task.type) {
            case "puzzle":
            case "streak": {
                const { puzzle } = task, goal = simple ? (t.has(`goal_${puzzle.kind}`) ? t(`goal_${puzzle.kind}`) : t("goal_strongest")) : t(puzzle.mate ? "goal_mate" : "goal_strongest");
                return `${t(task.side === "w" ? "whiteMoves" : "blackMoves")} ${goal} ${turned}`;
            }
            case "opening": return `${openingAsk(task)} ${turned}`;
            case "solo": return t("askSolo");
            case "quiz": return both(task.asks[task.step].prompt);
            case "find": return level ? t("askFindBlind", { square: task.squares[task.step], side: boardSide(task) }) : t("askFind", { square: task.squares[task.step] });
        }
    }
    function progress(): string {
        switch (task.type) {
            case "opening": {
                const total = Math.floor((task.moves.length + (task.side === "w" ? 1 : 0)) / 2);
                return t("progress_opening", { now: Math.min(Math.floor(task.at / 2) + 1, total), total });
            }
            case "find": return t("progress_find", { now: task.step + 1, total: task.squares.length });
            default: return t(`progress_${task.type}`);
        }
    }
    function note(): string {
        if (task.type === "quiz") {
            if (task.picked === null) return "";
            const { correct, explanation } = task.asks[task.step];
            return `${t(task.picked === correct ? "right" : task.picked < 0 ? "late" : "wrong")} ${both(explanation)}`;
        }
        if (step) return task.lost ? t("bonusKept") : task.done ? t("lineReady", { now: step }) : task.waits && task.limit ? t("clockWaits") : progress();
        if (task.lost) return task.type === "streak" && task.count ? t("lostHalf", { value }) : t(task.type === "find" ? "lostSquare" : "lostMove");
        if (task.type === "streak" && task.between && task.count < STREAK_MAX) return "";
        if (task.done) return t(task.type === "find" ? "guardNow" : "hitNow", { value });
        return task.note ? say(task.note) : progress();
    }
    const power = step ? t("lineNumber", { now: step }) : t(task.type === "find" ? "guard" : "hit", { value: (task.type === "streak" && !task.count) || (task.type === "quiz" && !task.right) ? 0 : value });
    const name = task.type === "opening" ? both(findTowerOpening(task.opening)!.name) : t(`task_${task.type}`);
    const variant = task.type === "opening" && task.moves.length > 5 ? both(findTowerOpening(task.opening)!.lines[task.line].name) : "";
    return { t, kind, value, name, variant, power, ask: task.type !== "quiz" && task.done && task.note ? say(task.note) : ask(), note: note(), simple };
}

export default function TaskPanel({ state, dispatch }: TowerProps) {
    const task = state.task!, text = useTaskText(state, task), { t } = text;
    const puzzle = task.type === "puzzle" || task.type === "streak" ? task.puzzle : null, quiz = task.type === "quiz" ? task : null, streak = task.type === "streak" ? task : null;
    const study = task.type === "opening" && task.study, busy = !!state.next, answered = quiz?.picked != null;
    const hurry = task.left <= 10, timeColor = hurry ? "#c0172f" : "#1b7a4b";
    const button = "min-h-[46px] text-[1.05rem]";
    return (
        <section aria-label={text.name} className={cn(plate, styles["fx-deal"], "overflow-hidden")}>
            <div style={{ backgroundColor: TASK_COLORS[task.type] }} className={cn(display, "flex items-center gap-2 px-3.5 py-2 text-white")}>
                <TaskIcon type={task.type} className="h-6 w-6" />
                <h2 className="min-w-0 flex-1 text-[clamp(1rem,4.2vw,1.3rem)] leading-tight">{text.name}</h2>
                {task.limit > 0 && (
                    <span role="timer" aria-label={t("timeLeft")} style={{ color: timeColor }} className={cn("flex items-center gap-1 rounded-[10px] bg-white px-2 py-0.5 text-lg", hurry && ticking(state) && styles["fx-beat"])}>
                        <Timer aria-hidden className="h-5 w-5" />{clock(task.left)}
                    </span>
                )}
                <span className="whitespace-nowrap rounded-[10px] bg-white px-2.5 py-0.5 text-lg text-[#2b1b3d]">{text.power}</span>
            </div>
            {(puzzle || quiz || text.variant) && (
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 bg-[#efe8f8] px-3.5 py-1.5 font-semibold leading-snug">
                    <span className="flex items-center gap-1.5">{puzzle && <TrendingUp aria-hidden className="h-5 w-5 text-[#1b7a4b]" strokeWidth={3} />}{puzzle ? t("rating", { rating: puzzle.rating }) : quiz ? t("questionNumber", { now: quiz.step + 1, total: quiz.asks.length }) : text.variant}</span>
                    {puzzle && <span>{t("kind", { kind: text.simple || task.done || task.help ? text.kind(puzzle.kind) : t("guess") })}</span>}
                    {quiz && <span>{t("rightAnswers", { count: quiz.right })}</span>}
                </div>
            )}
            {streak && <Flames state={state} count={streak.count} playing={!task.done} />}
            <p aria-live="polite" className={cn(display, "min-h-[50px] px-3.5 py-2.5 text-[1.15rem] leading-snug", task.lost ? "bg-[#ffd0c9]" : task.done && !quiz && "bg-[#c9f2d8]")}>{text.ask}</p>
            {task.limit > 0 && <div aria-hidden className="h-2 bg-[#d8cfe6]"><div style={{ width: `${task.left / task.limit * 100}%`, backgroundColor: timeColor }} className={cn("h-full", styles["fx-clock"])} /></div>}
            {/* The frame is outside the square, so it does not cover the last row. */}
            <div className="border-y-[3px] border-[#2b1b3d]">
                <div className="relative aspect-square touch-manipulation">
                    <TaskBoard key={cardOf(task)} task={task} letters={task.type !== "find" || state.level === 0} busy={busy && !!task.done} dispatch={dispatch} />
                </div>
            </div>
            {quiz && (
                <div className="grid grid-cols-2 gap-2 px-3 pb-2.5 pt-2.5">
                    {quiz.asks[quiz.step].choices.map((choice, index) => (
                        <button key={index} type="button" disabled={answered} onClick={() => dispatch({ type: "answer", choice: index })}
                            className={cn(display, "min-h-[46px] min-w-0 break-words rounded-[13px] border-[3px] border-[#2b1b3d] px-2 py-1 text-[1.05rem] leading-tight text-[#2b1b3d] focus-visible:outline-[5px] focus-visible:outline-[#38bdf8]",
                                answered && index === quiz.asks[quiz.step].correct ? "bg-[#c9f2d8]" : answered && index === quiz.picked ? "bg-[#ffd0c9]" : "bg-white")}>
                            <Choice text={choice} />
                        </button>
                    ))}
                </div>
            )}
            {(!quiz || answered) && (
                <div className="flex min-h-[68px] flex-wrap items-center gap-x-2.5 gap-y-2 px-3.5 py-2.5">
                    {text.note && <p aria-live="polite" className="flex-[1_1_170px] text-[1.05rem] font-bold leading-snug">{text.note}</p>}
                    {!task.done && !quiz && !streak && !study && !levelOf(state).noHints && <TowerButton className={button} disabled={busy} onClick={() => dispatch({ type: "hint" })}>{t("hint")}</TowerButton>}
                    {streak && !task.done && streak.skips > 0 && <TowerButton tone="plain" className={button} onClick={() => dispatch({ type: "skip" })}>{t("skip")}</TowerButton>}
                    {streak?.between && !busy && <>
                        <TowerButton className={cn(button, "flex-auto")} onClick={() => dispatch({ type: "cash" })}>{t("cash", { value: text.value })}</TowerButton>
                        <TowerButton tone="plain" className={cn(button, "flex-auto")} onClick={() => dispatch({ type: "another" })}>{t("another", { value: streakHit(state, streak.count + 1) })}</TowerButton>
                    </>}
                    {answered && <TowerButton className={button} disabled={busy} onClick={() => dispatch({ type: "nextAsk" })}>{quiz!.step < quiz!.asks.length - 1 ? t("nextQuestion") : quiz!.right ? t("cash", { value: text.value }) : t("toFight")}</TowerButton>}
                    {study && state.book.phase === "good" && state.book.line < 2 && <TowerButton className={button} onClick={() => dispatch({ type: "nextLine" })}>{t("nextLine")}</TowerButton>}
                    {study && state.book.phase !== "play" && <TowerButton tone="plain" className={button} onClick={() => dispatch({ type: "leaveBook" })}>{t("toTower")}</TowerButton>}
                </div>
            )}
        </section>
    );
}

function Choice({ text }: { text: readonly [string, string] }) {
    const { both } = useTowerText();
    return both(text);
}

// The growing hits of a streak. The third puzzle also gives a heart, the fifth makes every hit stronger.
function Flames({ state, count, playing }: { state: TowerState; count: number; playing: boolean }) {
    const { t } = useTowerText();
    return (
        <ol aria-label={t("streakSoFar", { count, total: STREAK_MAX })} className="flex gap-1.5 px-3.5 pb-0.5 pt-2">
            {Array.from({ length: STREAK_MAX }, (_, index) => index + 1).map(number => (
                <li key={number} className={cn(display, "flex min-h-[34px] min-w-0 flex-1 items-center justify-center gap-1 rounded-[11px] border-[3px] text-lg leading-none", number === count + 1 && playing ? "border-[#b3410e]" : "border-[#8a7a9c]", number <= count && "bg-[#ffd34d]")}>
                    {streakHit(state, number)}
                    {number === 3 && <Heart aria-hidden className="h-4 w-4 fill-[#d3264b] text-[#d3264b]" />}
                    {number === STREAK_MAX && <Star aria-hidden className="h-4 w-4 fill-[#8a5a00] text-[#8a5a00]" />}
                </li>
            ))}
        </ol>
    );
}
