"use client";

import { useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { finishVisualQuiz, saveVisualQuiz, startVisualQuiz } from "@/app/actions/visualQuiz";
import { Link } from "@/i18n/navigation";
import { scoreQuizQuestions, VISUAL_QUIZ_QUESTIONS, type QuizQuestion } from "@/lib/visualQuiz";
import { isVisualQuizLevel, VISUAL_QUIZ_LEVELS, type VisualQuizLevel } from "@/lib/visualQuizLevels";
import VisualQuizBoard from "@/components/VisualQuizBoard";

export default function VisualQuiz({ assignedLevel, assignmentId, tracked = false, guestRounds, homeworkHref = "/homework" }: {
    assignedLevel?: VisualQuizLevel;
    assignmentId?: string;
    homeworkHref?: string;
    tracked?: boolean;
    guestRounds?: Record<VisualQuizLevel, QuizQuestion[][]>;
}) {
    const t = useTranslations("VisualQuiz");
    const language = useLocale() === "bg" ? 1 : 0;
    const [level, setLevel] = useState<VisualQuizLevel>(assignedLevel ?? "easy");
    const [index, setIndex] = useState(0);
    const [answers, setAnswers] = useState<number[]>([]);
    const [finished, setFinished] = useState(false);
    const [saveStatus, setSaveStatus] = useState<"saved" | "signed-out" | "failed" | "unavailable" | "reserved" | null>(null);
    const [round, setRound] = useState<{ roundId: string; questions: readonly (QuizQuestion & { level: VisualQuizLevel })[] } | null>(null);
    // Keep an active guest round stable if the server refreshes the page payload.
    const [guestRoundSet] = useState(guestRounds);
    const [guestRoundIndex, setGuestRoundIndex] = useState<Partial<Record<VisualQuizLevel, number>>>({});
    const [pending, startTransition] = useTransition();
    const attemptId = useRef<string | null>(null);
    const questionHeading = useRef<HTMLHeadingElement>(null);
    const nextButton = useRef<HTMLButtonElement>(null);
    const resultHeading = useRef<HTMLHeadingElement>(null);

    const guestSamples = guestRoundSet?.[level];
    const guestIndex = guestRoundIndex[level] ?? 0;
    const questions = round?.questions ?? guestSamples?.[guestIndex] ?? VISUAL_QUIZ_QUESTIONS[level];
    const question = questions[index];
    const answer = answers[index];
    const answered = answer !== undefined;

    function reset(next: VisualQuizLevel) {
        setLevel(next);
        setIndex(0);
        setAnswers([]);
        setFinished(false);
        setSaveStatus(null);
        setRound(null);
        attemptId.current = null;
    }

    function begin() {
        attemptId.current ??= crypto.randomUUID();
        const id = attemptId.current;
        startTransition(async () => {
            setSaveStatus(null);
            try {
                const result = await startVisualQuiz(level, id, assignmentId);
                if (result.status !== "ready") {
                    setSaveStatus(result.status);
                    return;
                }
                setRound(result);
                if (assignmentId) {
                    const saved = readDraft(result.roundId, result.questions.length);
                    setAnswers(saved);
                    setIndex(Math.min(saved.length, result.questions.length - 1));
                }
            } catch {
                setSaveStatus("failed");
            }
        });
    }

    function save() {
        if (guestRoundSet) {
            setSaveStatus("signed-out");
            return;
        }
        attemptId.current ??= crypto.randomUUID();
        const id = attemptId.current;
        startTransition(async () => {
            setSaveStatus(null);
            try {
                const result = round ? await finishVisualQuiz(round.roundId, answers) : await saveVisualQuiz(level, id, answers);
                setSaveStatus(result.status);
                if (round && assignmentId && result.status === "saved") writeDraft(round.roundId, null);
            } catch {
                setSaveStatus("failed");
            }
        });
    }

    function advance() {
        if (index + 1 < questions.length) {
            setIndex(index + 1);
            requestAnimationFrame(() => questionHeading.current?.focus());
            return;
        }
        setFinished(true);
        save();
        requestAnimationFrame(() => resultHeading.current?.focus());
    }

    function replay() {
        if (guestSamples?.length) setGuestRoundIndex({ ...guestRoundIndex, [level]: (guestIndex + 1) % guestSamples.length });
        reset(level);
    }

    const buttonClass = "min-h-11 rounded-lg bg-indigo-700 px-4 py-2 font-semibold text-white hover:bg-indigo-800 disabled:opacity-60";
    const needsStart = tracked && !round;

    return (
        <section className="space-y-4 sm:space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-700">
                {assignedLevel ? <p className="font-medium text-indigo-700 dark:text-indigo-300">{t("assigned", { level: t(`level_${level}`) })}</p> : assignmentId ? (
                    <p className="font-medium text-indigo-700 dark:text-indigo-300">{t("assignedMix")}</p>
                ) : (
                    <label className="flex items-center gap-3 font-medium">
                        {t("difficulty")}
                        <select value={level} disabled={pending} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 dark:border-slate-600 dark:bg-slate-900" onChange={event => {
                            if (isVisualQuizLevel(event.target.value)) reset(event.target.value);
                        }}>
                            {VISUAL_QUIZ_LEVELS.map(value => <option key={value} value={value}>{t(`level_${value}`)}</option>)}
                        </select>
                    </label>
                )}
                {!finished && !needsStart && <p className="text-sm tabular-nums text-slate-600 dark:text-slate-300">{t("questionNumber", { current: index + 1, total: questions.length })}</p>}
            </div>
            {needsStart ? <div className="space-y-3">
                <button type="button" className={buttonClass} disabled={pending} onClick={begin}>{t(pending ? "starting" : "start")}</button>
                {saveStatus && <p role="status">{t(saveStatus === "failed" ? "startFailed" : saveStatus)}</p>}
            </div> : finished ? (
                <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
                    <h2 ref={resultHeading} tabIndex={-1} className="text-2xl font-bold">{t("result", { score: scoreQuizQuestions(questions, answers) ?? 0, total: questions.length })}</h2>
                    <p role="status">{pending ? t("saving") : saveStatus ? t(saveStatus) : ""}</p>
                    <div className="flex flex-wrap items-center gap-4">
                        {saveStatus === "failed" && <button type="button" className={buttonClass} onClick={save}>{t("retrySave")}</button>}
                        {assignmentId ? <Link href={homeworkHref} prefetch={false} className="font-medium text-indigo-700 hover:underline dark:text-indigo-300">{t("homework")}</Link> : <button type="button" className={buttonClass} disabled={pending} onClick={replay}>{t(tracked || guestRoundSet ? "anotherRound" : "playAgain")}</button>}
                    </div>
                </div>
            ) : (
                <div className="grid items-start gap-3 md:grid-cols-2 md:grid-rows-[auto_1fr] md:gap-x-8 md:gap-y-4">
                    <div className="space-y-1 md:col-start-2 md:row-start-1 md:space-y-2">
                        <p className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">{t(`topic_${question.topic}`)}{round && assignmentId && ` · ${t(`level_${round.questions[index].level}`)}`}</p>
                        <h2 ref={questionHeading} tabIndex={-1} className="text-xl font-bold sm:text-2xl">{question.prompt[language]}</h2>
                    </div>
                    <div className="mx-auto w-full max-w-[clamp(14rem,36svh,20rem)] md:col-start-1 md:row-span-2 md:row-start-1 md:max-w-none">
                        <VisualQuizBoard question={question} />
                    </div>
                    <div className="space-y-4 md:col-start-2 md:row-start-2">
                        <ol className="space-y-2">
                            {question.choices.map((choice, choiceIndex) => {
                                const correct = answered && choiceIndex === question.correct;
                                const wrong = answered && answer === choiceIndex && !correct;
                                const style = correct ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950" : wrong ? "border-red-500 bg-red-50 dark:bg-red-950" : "border-slate-300 bg-white enabled:hover:border-indigo-500 dark:border-slate-600 dark:bg-slate-900";
                                return (
                                    <li key={choiceIndex}>
                                        <button type="button" disabled={answered} className={`flex min-h-11 w-full items-baseline gap-3 rounded-xl border px-3 py-2 text-start ${style}`} onClick={() => {
                                            if (answers.length !== index) return;
                                            const next = [...answers, choiceIndex];
                                            setAnswers(next);
                                            if (round && assignmentId) writeDraft(round.roundId, next);
                                            requestAnimationFrame(() => nextButton.current?.focus());
                                        }}>
                                            <span aria-hidden="true" className="font-semibold text-indigo-700 dark:text-indigo-300">{"ABCD"[choiceIndex]}</span>
                                            <span>{choice[language]}</span>
                                            {(correct || wrong) && <span className="ms-auto text-sm font-medium">{t(correct ? "correct" : "incorrect")}</span>}
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>
                        <div role="status">{answered && <p className="rounded-lg bg-slate-100 p-3 text-sm dark:bg-slate-800">{question.explanation[language]}</p>}</div>
                        {answered && <button type="button" ref={nextButton} onClick={advance} className={buttonClass}>{t(index + 1 === questions.length ? "finish" : "next")}</button>}
                    </div>
                </div>
            )}
        </section>
    );
}

function readDraft(id: string, count: number): number[] {
    try {
        const draft: unknown = JSON.parse(localStorage.getItem(`visual-quiz-draft:${id}`) ?? "null");
        if (Array.isArray(draft) && draft.length <= count && draft.every(answer => Number.isInteger(answer) && answer >= 0 && answer <= 3)) return draft;
    } catch { /* The browser may disable local storage. */ }
    return [];
}

function writeDraft(id: string, answers: number[] | null) {
    try {
        const key = `visual-quiz-draft:${id}`;
        if (answers) localStorage.setItem(key, JSON.stringify(answers));
        else localStorage.removeItem(key);
    } catch { /* The quiz can continue without local storage. */ }
}
