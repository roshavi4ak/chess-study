"use client";

import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { HistoryQuizQuestion } from "@/lib/chessHistory";

function sample(bank: HistoryQuizQuestion[], size: number) {
    const copy = bank.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, size);
}

export default function ChessHistoryQuiz({ questions: bank, draw }: {
    questions: HistoryQuizQuestion[];
    draw?: { size: number; start: string };
}) {
    const [selection, setSelection] = useState<HistoryQuizQuestion[] | null>(null);
    const questions = selection ?? bank;
    const t = useTranslations("ChessHistory");
    const id = useId();
    const heading = useRef<HTMLHeadingElement>(null);
    const [answers, setAnswers] = useState<Partial<Record<number, number>>>({});
    const [submitted, setSubmitted] = useState(false);
    const ready = Object.keys(answers).length === questions.length;
    const score = questions.filter((question, index) => answers[index] === question.correctOption).length;

    return (
        <section id="history-quiz" aria-labelledby={`${id}-title`} className="max-w-3xl scroll-mt-5 space-y-4 border-t border-stone-200 pt-7 dark:border-stone-700">
            <h2 id={`${id}-title`} ref={heading} tabIndex={-1}
                className="font-serif text-3xl font-semibold text-stone-950 dark:text-stone-50">{t("quiz")}</h2>
            <p className="text-stone-700 dark:text-stone-300">{t("quizHint")}</p>
            {draw && !selection ? (
                <button className="rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white"
                    onClick={() => setSelection(sample(bank, draw.size))}>{draw.start}</button>
            ) : <form className="space-y-5" onSubmit={event => {
                event.preventDefault();
                if (ready) setSubmitted(true);
            }}>
                {questions.map(({ prompt, options, correctOption, explanation }, index) => (
                    <fieldset key={prompt} disabled={submitted} className="min-w-0 space-y-2 rounded-xl border border-stone-200 px-4 pb-4 dark:border-stone-700">
                        <legend className="px-1 font-semibold text-stone-900 dark:text-stone-100">{index + 1}. {prompt}</legend>
                        {options.map((option, choice) => (
                            <label key={option} className="flex min-h-11 items-center gap-3 rounded-lg border border-transparent px-3 py-2 text-sm text-stone-900 has-checked:border-blue-300 has-checked:bg-blue-50 has-[:enabled]:cursor-pointer dark:text-stone-100 dark:has-checked:border-blue-700 dark:has-checked:bg-blue-950/60">
                                <input type="radio" name={`${id}-question-${index}`} value={choice}
                                    checked={answers[index] === choice}
                                    onChange={() => setAnswers(current => ({ ...current, [index]: choice }))}
                                    className="size-4 shrink-0 accent-blue-700" />
                                {option}
                            </label>
                        ))}
                        {submitted && (
                            <p className="rounded-lg bg-stone-100 px-3 py-2 text-sm text-stone-800 dark:bg-stone-800 dark:text-stone-100">
                                <strong>{answers[index] === correctOption ? t("correct") : t("correctAnswer", { answer: options[correctOption] })}</strong>
                                <span className="mt-1 block">{explanation}</span>
                            </p>
                        )}
                    </fieldset>
                ))}
                <div className="flex flex-wrap items-center gap-4">
                    {submitted ? (
                        <button type="button"
                            onClick={() => {
                                if (draw) setSelection(sample(bank, draw.size));
                                setAnswers({});
                                setSubmitted(false);
                                heading.current?.focus();
                            }}
                            className="min-h-11 rounded-lg border border-blue-600 px-4 text-sm font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-400 dark:text-blue-200 dark:hover:bg-blue-950">
                            {t("tryAgain")}
                        </button>
                    ) : (
                        <button type="submit" disabled={!ready}
                            className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
                            {t("checkAnswers")}
                        </button>
                    )}
                    <p role="status" className="font-semibold text-stone-900 dark:text-stone-100">
                        {submitted && t("score", { correct: score, total: questions.length })}
                    </p>
                </div>
            </form>}
        </section>
    );
}
