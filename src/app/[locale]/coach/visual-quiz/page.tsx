import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { Link } from "@/i18n/navigation";
import { getCoachContext, clubStudentsWhere } from "@/lib/clubAccess";
import { prisma } from "@/lib/db";
import { quizBankPool, quizBankQuestion } from "@/lib/visualQuizBank";
import { isVisualQuizLevel, isVisualQuizTopic, VISUAL_QUIZ_LEVELS, VISUAL_QUIZ_TOPICS } from "@/lib/visualQuizLevels";
import VisualQuizBoard from "@/components/VisualQuizBoard";

const PAGE_SIZE = 30;

export default async function QuizHistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
    const [coach, query, t, tContest, locale] = await Promise.all([getCoachContext(), searchParams, getTranslations("VisualQuiz"), getTranslations("Contest"), getLocale()]);
    if (!coach) redirect(`/${locale}/dashboard`);

    const studentsWhere = clubStudentsWhere(coach.clubId);
    const students = await prisma.user.findMany({ where: studentsWhere, select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] });
    const student = students.find(item => item.id === query.student)?.id;
    const level = isVisualQuizLevel(query.level) ? query.level : undefined;
    const topic = isVisualQuizTopic(query.topic) ? query.topic : undefined;
    const pool = (level ? [level] : VISUAL_QUIZ_LEVELS).flatMap(value => quizBankPool(value, topic));
    const where: Prisma.VisualQuizExposureWhereInput = {
        ...(student ? { userId: student } : { user: studentsWhere }),
        ...(level || topic ? { questionId: { in: pool.map(question => question.id) } } : {}),
    };
    const history = await prisma.visualQuizExposure.groupBy({
        by: ["questionId"], where, _sum: { timesGiven: true }, _max: { lastGivenAt: true },
        orderBy: [{ _max: { lastGivenAt: "desc" } }, { questionId: "asc" }],
    });
    const entries = history.flatMap(item => {
        const question = quizBankQuestion(item.questionId);
        return question ? [{ ...item, question }] : [];
    });
    const requested = typeof query.page === "string" && /^\d{1,5}$/.test(query.page) ? Number(query.page) : 1;
    const lastPage = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
    const page = Math.max(1, Math.min(lastPage, requested));
    const current = entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const selected = current.find(item => item.question.id === query.question)?.question;
    const language = locale === "bg" ? 1 : 0;
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Sofia" });
    const href = (next: number, question?: string) => `/coach/visual-quiz?${new URLSearchParams({ student: student ?? "", level: level ?? "", topic: topic ?? "", page: String(next), ...(question ? { question } : {}) })}`;

    return <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h1 className="text-3xl font-bold">{t("historyTitle")}</h1>
            <Link href="/race/contest" className="text-indigo-700 hover:underline dark:text-indigo-300">{tContest("hostTitle")}</Link>
        </div>
        <form className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1">{t("historyStudent")}<select name="student" defaultValue={student ?? ""} className="rounded border p-2 dark:bg-slate-900">
                <option value="">{t("historyAllStudents")}</option>
                {students.map(item => <option key={item.id} value={item.id}>{item.name ?? "—"}</option>)}
            </select></label>
            <label className="grid gap-1">{t("difficulty")}<select name="level" defaultValue={level ?? ""} className="rounded border p-2 dark:bg-slate-900">
                <option value="">{t("anyDifficulty")}</option>
                {VISUAL_QUIZ_LEVELS.map(value => <option key={value} value={value}>{t(`level_${value}`)}</option>)}
            </select></label>
            <label className="grid gap-1">{tContest("topic")}<select name="topic" defaultValue={topic ?? ""} className="rounded border p-2 dark:bg-slate-900">
                <option value="">{tContest("anyTopic")}</option>
                {VISUAL_QUIZ_TOPICS.map(value => <option key={value} value={value}>{t(`topic_${value}`)}</option>)}
            </select></label>
            <button type="submit" className="rounded bg-indigo-700 px-4 py-2 font-semibold text-white">{t("historyApply")}</button>
        </form>
        <p>{t("historyCount", { seen: entries.length, total: pool.length })}</p>
        {selected && <section id="quiz-position" className="grid items-start gap-4 rounded-lg border border-slate-200 p-4 dark:border-slate-700 sm:grid-cols-2">
            <VisualQuizBoard question={{ fen: selected.fen, moves: selected.moves }} />
            <div className="space-y-2"><h2 className="font-bold">{selected.prompt[language]}</h2>
                <ol className="list-[upper-alpha] ps-6">
                    {selected.choices.map((choice, index) => <li key={index} className={index === selected.correct ? "font-bold text-emerald-700 dark:text-emerald-300" : ""}>{choice[language]}</li>)}
                </ol>
                <p>{selected.explanation[language]}</p>
            </div>
        </section>}
        {!current.length ? <p>{t("historyEmpty")}</p> : <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
                <thead><tr className="border-b text-start"><th className="p-2 text-start">{t("historyQuestion")}</th><th className="p-2 text-start">{t("historyTimes")}</th><th className="p-2 text-start">{t("historyLast")}</th></tr></thead>
                <tbody>{current.map(({ question, _sum, _max }) => <tr key={question.id} className="border-b border-slate-200 dark:border-slate-700">
                    <td className="space-y-1 p-2"><p>{question.prompt[language]}</p>
                        <p className="text-slate-600 dark:text-slate-300">{t(`topic_${question.topic}`)} · {t(`level_${question.level}`)} · <code>{question.id}</code></p>
                        <Link href={`${href(page, question.id)}#quiz-position`} className="text-indigo-700 hover:underline dark:text-indigo-300">{t("position")}</Link>
                    </td>
                    <td className="p-2 tabular-nums">{_sum.timesGiven}</td>
                    <td className="p-2">{_max.lastGivenAt ? date.format(_max.lastGivenAt) : "—"}</td>
                </tr>)}</tbody>
            </table>
        </div>}
        {lastPage > 1 && <div className="flex items-center gap-4">
            {page > 1 && <Link href={href(page - 1)} className="text-indigo-700 hover:underline dark:text-indigo-300">{t("historyPrev")}</Link>}
            <span>{t("historyPage", { page })}</span>
            {page < lastPage && <Link href={href(page + 1)} className="text-indigo-700 hover:underline dark:text-indigo-300">{t("historyNext")}</Link>}
        </div>}
    </main>;
}
