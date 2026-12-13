import { getTranslations } from "next-intl/server";
import VisualQuizBoard from "@/components/VisualQuizBoard";
import type { readQuizAnswers } from "@/lib/visualQuizReview";
import { isVisualQuizLevel } from "@/lib/visualQuizLevels";

export default async function VisualQuizReview({ level, score, answers, locale, total }: {
    level: string;
    score: number;
    answers: ReturnType<typeof readQuizAnswers>;
    locale: string;
    total: number;
}) {
    const [t, review] = await Promise.all([getTranslations("VisualQuiz"), getTranslations("AttemptReview")]);
    const language = locale === "bg" ? 1 : 0;
    return <>
        <p>{total ? t("result", { score, total }) : review("score", { score })}</p>
        {isVisualQuizLevel(level) && <p>{t(`level_${level}`)}</p>}
        {answers.length === 0 ? <p className="text-gray-500">{review("legacyQuiz")}</p> : (
            <ol className="space-y-4">
                {answers.map((answer, index) => (
                    <li key={index}>
                        <details className="rounded-lg border border-gray-200 dark:border-gray-700">
                            <summary className="cursor-pointer space-y-1 px-4 py-3">
                                <span className="font-semibold">{index + 1}. <span>{answer.prompt[language]}</span></span>
                                {" · "}
                                <span className={answer.success ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}>
                                    {t(answer.success ? "correct" : "incorrect")}
                                </span>
                            </summary>
                            <div className="grid items-start gap-4 border-t border-gray-200 p-4 md:grid-cols-2 dark:border-gray-700">
                                <VisualQuizBoard question={{ fen: answer.fen, moves: answer.moves ?? undefined }} />
                                <div className="space-y-2">
                                    <p>{review("quizSelected", { answer: answer.selected[language] })}</p>
                                    {!answer.success && <p>{review("quizCorrect", { answer: answer.correct[language] })}</p>}
                                    <p className="text-sm text-gray-600 dark:text-gray-300">{answer.explanation[language]}</p>
                                </div>
                            </div>
                        </details>
                    </li>
                ))}
            </ol>
        )}
    </>;
}
