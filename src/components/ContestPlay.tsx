"use client";

import { useRef, useState } from "react";
import { Chess } from "chess.js";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { submitContestEvent, type ContestEvent } from "@/app/actions/contest";
import { formatDuration, isClean, nextOpenPuzzle, type ContestPuzzleState } from "@/lib/puzzleContest";
import type { RaceView } from "@/lib/raceState";
import ContestPuzzleBoard, { type ContestMistakeReport } from "./ContestPuzzleBoard";

// A contestant's screen while the contest runs: puzzle picker, board and clock.
export default function ContestPlay({ view, msLeft }: { view: RaceView; msLeft: number }) {
    const t = useTranslations("Contest");
    const puzzles = view.puzzles ?? [];
    // Kept locally so the board reacts at once; the server records every answer (and restores them after a reload).
    const [states, setStates] = useState<ContestPuzzleState[]>(() => {
        const mine = view.contest?.mine ?? [];
        return puzzles.map((_, index) => mine[index] ?? { mistakes: 0, solved: false });
    });
    const [current, setCurrent] = useState<number | null>(() => {
        const first = states.findIndex(state => !state.solved);
        return first === -1 ? null : first;
    });
    const [message, setMessage] = useState<"wrong" | "right" | null>(null);
    const [saveFailed, setSaveFailed] = useState(false);
    // Answers are sent one at a time, in order.
    const queue = useRef<Promise<unknown>>(Promise.resolve());

    function send(event: ContestEvent) {
        queue.current = queue.current.then(async () => {
            for (let attempt = 0; attempt < 3; attempt++) {
                try {
                    await submitContestEvent(view.code, event);
                    setSaveFailed(false);
                    return;
                } catch {
                    await new Promise(resolve => setTimeout(resolve, 800 * (attempt + 1)));
                }
            }
            setSaveFailed(true);
        });
    }

    function update(index: number, change: (state: ContestPuzzleState) => ContestPuzzleState) {
        setStates(previous => previous.map((state, position) => position === index ? change(state) : state));
    }

    function mistake(index: number, report: ContestMistakeReport) {
        update(index, state => ({ ...state, mistakes: state.mistakes + 1 }));
        setMessage("wrong");
        send({ index, result: "mistake", ...report });
    }

    function solved(index: number) {
        const next = states.map((state, position) => position === index ? { ...state, solved: true } : state);
        setStates(next);
        setMessage("right");
        send({ index, result: "solved" });
        setCurrent(nextOpenPuzzle(next, index));
    }

    function open(index: number) {
        setMessage(null);
        setCurrent(index);
    }

    const clean = states.filter(isClean).length;
    const solvedCount = states.filter(state => state.solved).length;
    const puzzle = current === null ? null : puzzles[current];
    const state = current === null ? null : states[current];
    const color = puzzle ? (new Chess(puzzle.fen).turn() === "w" ? "black" : "white") : null;
    const lowTime = msLeft < 60_000;

    const next = current === null ? null : nextOpenPuzzle(states, current);

    return (
        <div className="space-y-3">
            <div className="flex items-center gap-x-4 gap-y-1 bg-white dark:bg-gray-800 rounded-lg shadow px-3 py-2">
                <span className={`text-2xl sm:text-3xl font-black tabular-nums ${lowTime ? "text-red-600" : "text-gray-900 dark:text-white"}`}>{formatDuration(msLeft)}</span>
                <span className="leading-tight">
                    <span className="block whitespace-nowrap"><span className="font-black text-green-600">{clean}</span> {t("cleanShort")}</span>
                    <span className="block whitespace-nowrap text-sm text-gray-600 dark:text-gray-300">{t("solvedOf", { solved: solvedCount, total: puzzles.length })}</span>
                </span>
                {next !== null && next !== current && (
                    <button type="button" onClick={() => open(next)}
                        className="ml-auto inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-gray-100 dark:bg-gray-700 font-medium whitespace-nowrap">
                        {t("nextPuzzle")} <ChevronRight className="h-4 w-4" />
                    </button>
                )}
            </div>

            <div className="flex flex-wrap gap-1.5" role="list" aria-label={t("puzzles")}>
                {states.map((item, index) => {
                    const tone = item.solved
                        ? item.mistakes === 0 ? "bg-green-600 text-white" : "bg-yellow-400 text-gray-900"
                        : item.mistakes > 0 ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200 border-2 border-red-400" : "bg-gray-100 dark:bg-gray-700";
                    return (
                        <button key={index} type="button" role="listitem" disabled={item.solved} onClick={() => open(index)}
                            aria-current={index === current ? "true" : undefined}
                            title={item.solved ? (item.mistakes === 0 ? t("statusClean") : t("statusSolved")) : item.mistakes > 0 ? t("statusMistake") : t("statusOpen")}
                            className={`w-9 h-9 rounded-lg text-sm font-bold tabular-nums ${tone} ${index === current ? "ring-4 ring-blue-500" : ""} disabled:cursor-default`}>
                            {index + 1}
                        </button>
                    );
                })}
            </div>

            {puzzle && state && current !== null ? (
                <div className="space-y-2">
                    <p className="font-bold">{t("puzzleNumber", { number: current + 1, total: puzzles.length })} · {color === "white" ? t("youPlayWhite") : t("youPlayBlack")}</p>
                    <div className="max-w-[600px]">
                        <ContestPuzzleBoard key={`${puzzle.id}-${current}`} fen={puzzle.fen} solution={puzzle.solution}
                            onMistake={report => mistake(current, report)} onSolved={() => solved(current)} />
                    </div>
                    <p className={`min-h-6 font-medium ${message === "wrong" ? "text-red-600 dark:text-red-400" : message === "right" ? "text-green-600 dark:text-green-400" : "text-amber-700 dark:text-amber-300"}`} aria-live="polite">
                        {message === "wrong" ? t("wrongMove") : message === "right" ? t("rightMove") : state.mistakes > 0 ? t("notCleanAnymore") : ""}
                    </p>
                </div>
            ) : (
                <p className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 text-center text-xl font-bold">{t("allSolved")}</p>
            )}
            {saveFailed && <p className="text-red-600 dark:text-red-400">{t("saveFailed")}</p>}
        </div>
    );
}
