"use client";

import { useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { useLocale, useTranslations } from "next-intl";
import { submitActivityAnswer } from "@/app/actions/contest";
import { useLegalMoves } from "@/hooks/useLegalMoves";
import { formatDuration, isClean, nextOpenPuzzle } from "@/lib/puzzleContest";
import type { ActivityTaskView } from "@/lib/raceState";
import type { TaskPosition } from "@/lib/activityContest";
import VisualQuizBoard from "@/components/VisualQuizBoard";

function MoveBoard({ fen, orientation, busy, answer }: { fen: string; orientation: "white" | "black"; busy: boolean; answer: (move: string) => void }) {
    const t = useTranslations("Contest");
    const tMini = useTranslations("MiniGames");
    const [promotion, setPromotion] = useState<string | null>(null);
    const game = useMemo(() => new Chess(fen), [fen]);
    const { onPieceClick, onSquareClick, onPieceDrop, optionSquares } = useLegalMoves({
        game, boardOrientation: orientation,
        onMove: ({ from, to, promotion }) => {
            if (!busy) {
                if (promotion) setPromotion(from + to);
                else answer(from + to);
            }
            return false;
        },
    });
    return <>
        <Chessboard options={{
            position: fen, boardOrientation: orientation, allowDragging: !busy && !promotion,
            onPieceClick: promotion ? undefined : onPieceClick,
            onSquareClick: promotion ? undefined : onSquareClick,
            onPieceDrop: args => { void onPieceDrop(args); return false; },
            squareStyles: optionSquares,
        }} />
        {promotion && <fieldset className="flex flex-wrap gap-2 py-2">
            <legend className="font-medium">{t("promoteTask")}</legend>
            {(["Q", "R", "B", "N"] as const).map(piece => <button key={piece} type="button" onClick={() => {
                setPromotion(null);
                answer(promotion + piece.toLowerCase());
            }} className="rounded-lg bg-blue-50 dark:bg-blue-900 px-3 py-2">{tMini(`piece_${piece}`)}</button>)}
        </fieldset>}
    </>;
}

function SoloBoard({ position, answer, busy }: {
    position: Extract<TaskPosition, { kind: "solo" }>;
    answer: (move: string) => void;
    busy: boolean;
}) {
    const t = useTranslations("Contest");
    const [selected, setSelected] = useState<string | null>(null);
    const targets = position.moves.filter(move => move.from === selected).map(move => move.to);
    function capture(from: string, to: string) {
        if (!busy && position.moves.some(move => move.from === from && move.to === to)) {
            setSelected(null);
            answer(from + to);
        }
    }
    return <div className="max-w-[560px] space-y-2">
        <Chessboard options={{
            position: position.pieces, allowDragging: !busy,
            canDragPiece: ({ square }) => position.moves.some(move => move.from === square),
            onSquareClick: ({ square }) => {
                if (!busy && selected && targets.includes(square)) capture(selected, square);
                else if (!busy) setSelected(square === selected || !position.pieces[square] ? null : square);
            },
            onPieceDrop: ({ sourceSquare, targetSquare }) => {
                if (targetSquare) capture(sourceSquare, targetSquare);
                return false;
            },
            squareStyles: {
                ...Object.fromEntries(targets.map(square => [square, { boxShadow: "inset 0 0 0 3px #2563eb" }])),
                ...(selected ? { [selected]: { backgroundColor: "rgba(245,158,11,.65)" } } : {}),
            },
            squareRenderer: ({ square, children }) => <div className="relative h-full w-full">{children}
                {position.remaining[square] !== undefined && <span className="pointer-events-none absolute right-0.5 top-0.5 rounded bg-gray-900 px-1 text-xs text-white">
                    {position.remaining[square]}
                </span>}
            </div>,
        }} />
        <button type="button" disabled={busy || Object.values(position.remaining).every(count => count === 2)}
            className="rounded-lg bg-gray-100 dark:bg-gray-700 px-3 py-2 disabled:opacity-50" onClick={() => answer("reset")}>
            {t("soloReset")}
        </button>
    </div>;
}

export default function ActivityContestPlay({ raceId, tasks, msLeft }: { raceId: string; tasks: ActivityTaskView[]; msLeft: number }) {
    const t = useTranslations("Contest");
    const tMini = useTranslations("MiniGames");
    const tFun = useTranslations("Fun");
    const tQuiz = useTranslations("VisualQuiz");
    const quizLanguage = useLocale() === "bg" ? 1 : 0;
    const [local, setLocal] = useState<Record<number, ActivityTaskView>>({});
    const [current, setCurrent] = useState<number | null>(() => {
        const first = tasks.findIndex(task => !task.solved);
        return first < 0 ? null : first;
    });
    const [navigationPage, setNavigationPage] = useState<number | null>(null);
    const [text, setText] = useState("");
    const [feedback, setFeedback] = useState<"wrong" | "right" | "failed" | null>(null);
    const [busy, setBusy] = useState(false);
    const sending = useRef(false);
    const states = tasks.map((task, index) => local[index]?.revision > task.revision ? local[index] : task);
    const index = current === null || states[current]?.solved ? states.findIndex(task => !task.solved) : current;
    const task = states[index];
    const position = task?.position;
    const next = index < 0 ? null : nextOpenPuzzle(states, index);
    const pageSize = 32;
    const page = navigationPage ?? Math.max(0, Math.floor(index / pageSize));
    const pageStart = page * pageSize;

    function open(index: number) {
        setFeedback(null);
        setText("");
        setCurrent(index);
        setNavigationPage(null);
    }

    async function answer(value: string) {
        if (!task || !value.trim() || sending.current || msLeft <= 0) return;
        sending.current = true;
        setBusy(true);
        setFeedback(null);
        try {
            const response = await submitActivityAnswer(raceId, index, task.revision, value);
            if (!response) {
                setFeedback("failed");
                return;
            }
            setLocal(previous => ({ ...previous, [index]: { ...task, ...response } }));
            if (response.solved) {
                const updated = states.map((item, i) => i === index ? { ...item, solved: true } : item);
                setCurrent(nextOpenPuzzle(updated, index));
                setNavigationPage(null);
                setText("");
                setFeedback("right");
            } else if (response.result === "wrong") {
                setFeedback("wrong");
            }
        } catch {
            setFeedback("failed");
        } finally {
            sending.current = false;
            setBusy(false);
        }
    }

    return <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-gray-800 rounded-lg shadow p-3">
            <strong className={msLeft < 60_000 ? "text-2xl text-red-600" : "text-2xl"}>{formatDuration(msLeft)}</strong>
            <div><strong className="text-green-600">{states.filter(isClean).length}</strong> {t("cleanShort")}
                <p className="text-sm">{t("solvedOf", { solved: states.filter(task => task.solved).length, total: states.length })}</p></div>
            {next !== null && next !== index && <button type="button" disabled={busy} onClick={() => open(next)}
                className="ml-auto rounded-lg bg-gray-100 dark:bg-gray-700 px-3 py-2">{t("nextTask")}</button>}
        </div>
        {states.length > pageSize && <div className="flex flex-wrap items-center gap-3 text-sm">
            <label>{t("taskPage")} <input type="number" min={1} max={Math.ceil(states.length / pageSize)} value={page + 1}
                className="w-16 rounded border px-2 py-1 dark:bg-slate-900" onChange={event => {
                    const nextPage = Number(event.target.value) - 1;
                    if (Number.isInteger(nextPage) && nextPage >= 0 && nextPage * pageSize < states.length) setNavigationPage(nextPage);
                }} /></label>
            <p>{t("taskRange", { first: pageStart + 1, last: Math.min(pageStart + pageSize, states.length), total: states.length })}</p>
        </div>}
        <div className="flex flex-wrap gap-1.5" aria-label={t("sections")}>
            {states.slice(pageStart, pageStart + pageSize).map((item, offset) => {
                const i = pageStart + offset;
                return <button type="button" key={i} onClick={() => open(i)} disabled={busy || item.solved}
                aria-current={i === index ? "step" : undefined}
                title={t(`kind_${item.kind}`) + " · " + t(item.solved ? item.mistakes ? "statusSolved" : "statusClean" : item.mistakes ? "statusMistake" : "statusOpen")}
                className={`w-9 h-9 rounded-lg font-bold ${i === index ? "ring-2 ring-blue-500" : ""} ${item.solved ? item.mistakes ? "bg-yellow-300 text-gray-900" : "bg-green-600 text-white" : item.mistakes ? "bg-red-100 text-red-700" : "bg-gray-100 dark:bg-gray-700"}`}>
                {i + 1}
            </button>;
            })}
        </div>
        {task && position ? <>
            <p className="font-bold">{t("taskNumber", { number: index + 1, total: tasks.length })} · {t(`kind_${task.kind}`)}{task.name && " · " + task.name}</p>
            {position.kind === "quiz" && <div className="grid items-start gap-5 md:grid-cols-2">
                <VisualQuizBoard question={position.question} />
                <div className="space-y-3">
                    <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">{tQuiz(`topic_${position.question.topic}`)}</p>
                    <h2 className="text-xl font-bold">{position.question.prompt[quizLanguage]}</h2>
                    <ol className="space-y-2">
                        {position.question.choices.map((choice, index) => {
                            const wrong = position.tried.includes(String(index));
                            return <li key={index}><button type="button" disabled={busy || wrong || msLeft <= 0}
                                onClick={() => void answer(String(index))}
                                className={`flex min-h-11 w-full items-baseline gap-3 rounded-xl border px-3 py-2 text-start ${wrong ? "border-red-500 bg-red-50 dark:bg-red-950" : "border-slate-300 bg-white enabled:hover:border-indigo-500 dark:border-slate-600 dark:bg-slate-900"}`}>
                                <span aria-hidden="true" className="font-semibold">{"ABCD"[index]}</span>
                                <span>{choice[quizLanguage]}</span>
                                {wrong && <span className="ms-auto text-sm">{tQuiz("incorrect")}</span>}
                            </button></li>;
                        })}
                    </ol>
                </div>
            </div>}
            {position.kind === "chess" && <>
                <p>{position.san ? t("playNotationTask", { san: position.san }) : task.kind === "endgame" ? t(task.promotion ? "promoteTask" : "mateTask") : task.kind === "opening" ? t("openingTask") : t(position.orientation === "white" ? "youPlayWhite" : "youPlayBlack")}</p>
                <div className="max-w-[560px]"><MoveBoard key={index + ":" + task.revision} fen={position.fen} orientation={position.orientation} busy={busy} answer={answer} /></div>
            </>}
            {position.kind === "coordinates" && <>
                <p className="text-2xl font-black">{tFun("findSquare", { square: position.square })}</p>
                <div className="max-w-[560px]"><Chessboard options={{
                    position: {}, boardOrientation: position.orientation, showNotation: false, allowDragging: false,
                    onSquareClick: ({ square }) => { if (!busy) void answer(square); },
                }} /></div>
            </>}
            {position.kind === "solo" && <>
                <p>{t("soloTask")}</p>
                <SoloBoard key={index + ":" + task.revision} position={position} answer={answer} busy={busy} />
            </>}
            {position.kind === "notation" && <>
                <p>{t("notationTask")}</p>
                <div className="max-w-[560px]"><Chessboard options={{
                    position: position.fen, allowDragging: false, boardOrientation: position.fen.split(" ")[1] === "w" ? "white" : "black",
                    squareStyles: Object.fromEntries(position.highlight.map(square => [square, { backgroundColor: "rgba(245,158,11,.65)" }])),
                }} /></div>
                <form onSubmit={event => { event.preventDefault(); void answer(text); }} className="flex flex-wrap gap-2">
                    <input aria-label={t("notationAnswer")} autoComplete="off" autoCapitalize="off" spellCheck={false} value={text} maxLength={40}
                        onChange={event => setText(event.target.value)} className="rounded-lg border px-3 py-2" />
                    <button disabled={busy || !text.trim()} className="rounded-lg bg-blue-600 px-4 py-2 font-bold text-white disabled:opacity-50">{t("submitAnswer")}</button>
                </form>
            </>}
            {position.kind === "mini" && <>
                <p>{tMini(position.goal === "apples" ? "goalApples" : position.goal === "star" ? "goalStar" : "goalCapture")}</p>
                <div className="max-w-[560px]"><Chessboard options={{
                    position: position.pieces, allowDragging: !busy,
                    canDragPiece: ({ square }) => square === position.at,
                    onSquareClick: ({ square }) => { if (position.targets.includes(square)) void answer(position.at + square); },
                    onPieceDrop: ({ sourceSquare, targetSquare }) => {
                        if (targetSquare && position.targets.includes(targetSquare)) void answer(sourceSquare + targetSquare);
                        return false;
                    },
                    squareStyles: Object.fromEntries(position.targets.map(square => [square, { boxShadow: "inset 0 0 0 3px #2563eb" }])),
                    squareRenderer: ({ square, children }) => (
                        <div className="relative w-full h-full">{children}
                            {(position.apples.includes(square) || position.star === square) &&
                                <span className="pointer-events-none absolute inset-0 grid place-items-center text-2xl">{position.star === square ? "⭐" : "🍎"}</span>}
                        </div>
                    ),
                }} /></div>
            </>}
        </> : <p className="rounded-lg bg-white dark:bg-gray-800 p-6 text-center text-xl font-bold">{t("allTasksSolved")}</p>}
        <p aria-live="polite" className="min-h-6">
            {feedback ? t(feedback === "wrong" ? "wrongAnswer" : feedback === "right" ? "rightAnswer" : "saveFailed") : task?.mistakes ? t("notCleanAnymore") : ""}
        </p>
    </div>;
}
