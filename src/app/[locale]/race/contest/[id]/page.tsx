import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { loadContestResults } from "@/lib/contestResults";
import { formatDuration } from "@/lib/puzzleContest";
import ContestPuzzleReviews from "@/components/ContestPuzzleReviews";
import VisualQuizBoard from "@/components/VisualQuizBoard";

export default async function ContestResultsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
    const [{ id }, { page: pageParam }] = await Promise.all([params, searchParams]);
    const results = await loadContestResults(id);
    if (!results) notFound();
    const t = await getTranslations("Contest");
    const tCategories = await getTranslations("PuzzleCategories");
    const tQuiz = await getTranslations("VisualQuiz");
    const locale = await getLocale();
    const language = locale === "bg" ? 1 : 0;
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Sofia" });
    const { settings } = results;
    const tags = (settings.tags ?? []).map(tag => tCategories.has(tag) ? tCategories(tag) : tag);
    const csv = (type: string) => `/api/contest/${results.id}/csv?type=${type}&locale=${locale}`;
    const medal = (place: number) => place <= 3 ? ["🥇", "🥈", "🥉"][place - 1] : `${place}.`;
    const pageSize = 40;
    const pageCount = Math.max(1, Math.ceil(results.tasks.length / pageSize));
    const requested = Number(pageParam);
    const page = Number.isSafeInteger(requested) ? Math.min(pageCount, Math.max(1, requested)) : 1;
    const first = (page - 1) * pageSize;
    const end = Math.min(results.tasks.length, first + pageSize);
    const visibleTasks = results.tasks.slice(first, end);
    const visibleQuizzes = results.quiz.filter(item => item.index >= first && item.index < end);

    return (
        <main className="max-w-6xl mx-auto py-8 px-4 space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-2">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white">🏆 {t("resultsTitle")}</h1>
                <Link href="/race/contest" className="text-blue-600 dark:text-blue-400 hover:underline">← {t("back")}</Link>
            </div>

            <section className="bg-white dark:bg-gray-800 rounded-lg shadow p-4 space-y-2 text-gray-700 dark:text-gray-200">
                <p className="font-medium">{date.format(new Date(results.startsAt ?? results.createdAt))} · {t("codeLabel", { code: results.code })}</p>
                <p>{t(`kind_${results.kind}`)} · {t("taskSummary", { count: results.tasks.length, minutes: Math.round(results.durationSec / 60) })}</p>
                {results.tasks.some(task => task.kind === "puzzle") && <p>{t("rating")}: {settings.minRating ?? "?"}–{settings.maxRating ?? "?"}</p>}
                {tags.length > 0 && <p>{t("categories")}: {tags.join(", ")}</p>}
                <p>{t("tiebreak")}: {results.tiebreak === "TRIES" ? t("tiebreakTries") : t("tiebreakTime")}</p>
                {!results.finished && <p className="text-orange-600 font-medium">{t("stillRunning")}</p>}
                <div className="flex flex-wrap gap-2 pt-2">
                    <a href={csv("results")} className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-gray-700 font-medium hover:bg-gray-200 dark:hover:bg-gray-600">⬇ {t("downloadResults")}</a>
                    <a href={csv("mistakes")} className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-gray-700 font-medium hover:bg-gray-200 dark:hover:bg-gray-600">⬇ {t("downloadMistakes")}</a>
                </div>
            </section>

            <section className="bg-white dark:bg-gray-800 rounded-lg shadow p-4 space-y-3">
                <h2 className="text-xl font-bold">{t("standings")}</h2>
                {results.rows.length === 0 ? <p className="text-gray-500">{t("nobody")}</p> : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left tabular-nums">
                            <thead className="text-sm text-gray-500 border-b border-gray-200 dark:border-gray-700">
                                <tr><th className="py-2 pr-3">#</th><th className="pr-3">{t("colName")}</th><th className="pr-3">{t("colClean")}</th><th className="pr-3">{t("colSolved")}</th><th className="pr-3">{t("colTries")}</th><th>{t("colTime")}</th></tr>
                            </thead>
                            <tbody>
                                {results.rows.map(row => (
                                    <tr key={row.userId} className="border-b border-gray-100 dark:border-gray-700/50">
                                        <td className="py-2 pr-3">{medal(row.place)}</td>
                                        <td className="pr-3 font-medium">{row.name}</td>
                                        <td className="pr-3 font-black text-green-600">{row.clean}</td>
                                        <td className="pr-3">{row.solved}</td>
                                        <td className="pr-3">{row.tries}</td>
                                        <td>{formatDuration(row.lastCleanMs)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <p className="text-sm text-gray-500 dark:text-gray-400">{t("standingsHelp")}</p>
            </section>

            {pageCount > 1 && <nav aria-label={t("taskPage")} className="flex flex-wrap items-center gap-4">
                {page > 1 && <Link href={`/race/contest/${id}?page=${page - 1}`} className="text-indigo-700 hover:underline dark:text-indigo-300">{tQuiz("historyPrev")}</Link>}
                <p>{t("taskRange", { first: first + 1, last: end, total: results.tasks.length })}</p>
                {page < pageCount && <Link href={`/race/contest/${id}?page=${page + 1}`} className="text-indigo-700 hover:underline dark:text-indigo-300">{tQuiz("historyNext")}</Link>}
            </nav>}
            {results.rows.length > 0 && (
                <section className="bg-white dark:bg-gray-800 rounded-lg shadow p-4 space-y-3">
                    <h2 className="text-xl font-bold">{t("grid")}</h2>
                    <div className="overflow-x-auto">
                        <table className="text-center text-sm tabular-nums">
                            <thead>
                                <tr>
                                    <th className="sticky left-0 bg-white dark:bg-gray-800 text-left pr-3 py-1">{t("colName")}</th>
                                    {visibleTasks.map(task => <th key={task.index} className="px-1 min-w-9" title={t(`kind_${task.kind}`)}>{task.index + 1}</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {results.rows.map(row => (
                                    <tr key={row.userId}>
                                        <td className="sticky left-0 bg-white dark:bg-gray-800 text-left pr-3 py-1 whitespace-nowrap font-medium">{row.name}</td>
                                        {row.cells.slice(first, end).map((cell, index) => {
                                            const tone = !cell || cell.tries === 0 ? "bg-gray-50 dark:bg-gray-900 text-gray-400"
                                                : cell.solved ? cell.mistakes === 0 ? "bg-green-600 text-white" : "bg-yellow-300 text-gray-900"
                                                : "bg-red-200 text-red-900 dark:bg-red-900/60 dark:text-red-100";
                                            const text = !cell || cell.tries === 0 ? "·" : cell.solved ? cell.mistakes === 0 ? "✓" : `✓${cell.tries}` : `✗${cell.mistakes}`;
                                            return <td key={index} className="p-0.5"><span className={`block rounded px-1.5 py-1 font-bold ${tone}`}>{text}</span></td>;
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t("gridLegend")}</p>
                </section>
            )}

            {results.puzzles.length > 0 && <section className="space-y-3">
                <h2 className="text-xl font-bold">{t("byPuzzle")}</h2>
                <ContestPuzzleReviews results={results} />
            </section>}
            {visibleQuizzes.length > 0 && <section className="space-y-3">
                <h2 className="text-xl font-bold">{tQuiz("contestReview")}</h2>
                {visibleQuizzes.map(({ index, question }) => <details key={index} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                    <summary className="cursor-pointer font-medium">{index + 1}. {question.prompt[language]}</summary>
                    <div className="mt-3 grid items-start gap-4 sm:grid-cols-2">
                        <VisualQuizBoard question={{ fen: question.fen, moves: question.moves }} />
                        <div className="space-y-2"><p className="font-bold">{question.choices[question.correct][language]}</p><p>{question.explanation[language]}</p></div>
                    </div>
                </details>)}
            </section>}
        </main>
    );
}
