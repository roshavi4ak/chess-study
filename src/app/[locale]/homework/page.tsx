import { Suspense } from "react";
import { ArrowRight, BookOpenCheck, ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { getViewer } from "@/lib/clubAccess";
import { sofiaDay } from "@/lib/reviewSchedule";
import { HOMEWORK_COMPARISON_DAYS, homeworkTotals, loadHomeworkComparison, loadStudentHomework, type ClubHomework, type HomeworkTotals, type StudentHomework } from "@/lib/studentHomework";
import { useHomeworkAssignment } from "@/components/useHomeworkAssignment";

const panel = "rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900";
const muted = "text-sm text-slate-600 dark:text-slate-400";
const heading = "text-xl font-bold tracking-tight sm:text-2xl";
const assignmentKinds = ["PRACTICE", "PUZZLE_THEME", "LEVEL", "ACTIVITY"] as const;
const percentFormat = (locale: string) => new Intl.NumberFormat(locale, { style: "percent" });
const monthFormat = (locale: string) => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });

export default async function HomeworkPage() {
    const [viewer, locale, t] = await Promise.all([getViewer(), getLocale(), getTranslations("StudentHomework")]);
    if (!viewer) return redirect({ href: "/", locale });
    if (viewer.role !== "STUDENT") return redirect({ href: "/coach/assignments", locale });

    const today = sofiaDay(new Date());
    const { items, clubs } = await loadStudentHomework(viewer.id, today);
    const current = items.filter(item => item.dueOn >= today)
        .sort((a, b) => Number(a.complete) - Number(b.complete) || a.dueOn.localeCompare(b.dueOn));
    const past = items.filter(item => item.dueOn < today);

    return (
        <main className="mx-auto max-w-6xl space-y-8 px-4 py-6 text-slate-950 sm:px-6 sm:py-8 dark:text-slate-100">
            <header className="flex items-center gap-4 rounded-2xl border border-indigo-100 bg-indigo-50 px-5 py-5 sm:px-7 dark:border-indigo-900 dark:bg-indigo-950">
                <BookOpenCheck aria-hidden="true" className="size-10 shrink-0 rounded-xl bg-indigo-100 p-2 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-100" />
                <div>
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
                    {clubs.size > 1 && <p className={muted}>{t("allClubs")}</p>}
                </div>
            </header>

            <section aria-labelledby="current-homework" className="space-y-3">
                <h2 id="current-homework" className={heading}>{t("current")}</h2>
                {current.length ? (
                    <ul className="grid gap-3 md:grid-cols-2">
                        {current.map(item => <HomeworkCard key={item.id} item={item} today={today} />)}
                    </ul>
                ) : (
                    <p className={`${panel} ${muted} p-5`}>{t(clubs.size ? "noCurrent" : "noClub")}</p>
                )}
            </section>

            {clubs.size > 0 && (
                <>
                    <HomeworkProgress past={past} />
                    <HomeworkHistory past={past} today={today} />
                    <section aria-labelledby="homework-comparison" className="space-y-3">
                        <h2 id="homework-comparison" className={heading}>{t("comparison")}</h2>
                        <p className={muted}>{t("comparisonPeriod", { weeks: HOMEWORK_COMPARISON_DAYS / 7 })}</p>
                        <Suspense fallback={<p role="status" className={muted}>{t("loadingComparison")}</p>}>
                            <HomeworkComparison studentId={viewer.id} clubs={clubs} today={today} past={past} />
                        </Suspense>
                    </section>
                </>
            )}
        </main>
    );
}

function HomeworkCard({ item, today }: { item: ClubHomework; today: string }) {
    const locale = useLocale();
    const t = useTranslations("StudentHomework");
    const tMission = useTranslations("Mission");
    const describe = useHomeworkAssignment();
    const { title, href } = describe(item);
    const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
        .format(new Date(`${item.dueOn}T00:00:00Z`));
    const status = item.complete ? (item.onTime ? "assignmentCompleted" : "late")
        : item.overdue ? "assignmentUnfinished" : item.dueOn === today ? "dueToday" : null;
    const statusStyle = item.complete ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
        : item.overdue ? "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200"
            : "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-200";

    return (
        <li className={`${panel} flex flex-col gap-3 p-4 sm:p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">{title}</h3>
                    <div className={`${muted} flex flex-wrap gap-x-2`}>
                        <time dateTime={item.dueOn}>{tMission("homeworkDue", { date })}</time>
                        <span className="font-medium break-words">{item.clubName}</span>
                    </div>
                </div>
                {status && <span className={`${statusStyle} rounded-full px-2.5 py-1 text-xs font-semibold`}>{t(status)}</span>}
            </div>
            {item.note && <p className="border-s-2 border-indigo-200 ps-3 text-sm break-words whitespace-pre-wrap text-slate-700 dark:border-indigo-800 dark:text-slate-300">{item.note}</p>}
            <div className="mt-auto flex items-center gap-3">
                <div className="min-w-0 flex-1">
                    <p className={`${muted} mb-1 tabular-nums`}>{t("assignmentProgress", { done: item.done, target: item.target })}</p>
                    <Bar value={item.done / item.target} />
                </div>
                {!item.complete && !item.overdue && href && (
                    <Link href={href} aria-label={t(item.done ? "continueAssignment" : "startAssignment", { title })}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-700 px-3 text-sm font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500">
                        {t(item.done ? "continue" : "start")} <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                )}
            </div>
        </li>
    );
}

function Bar({ value }: { value: number }) {
    return (
        <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400" style={{ width: `${value * 100}%` }} />
        </div>
    );
}

function HomeworkProgress({ past }: { past: StudentHomework[] }) {
    const t = useTranslations("StudentHomework");
    const locale = useLocale();
    const totals = homeworkTotals(past);
    const percent = percentFormat(locale);
    const number = new Intl.NumberFormat(locale);
    return (
        <section aria-labelledby="homework-progress" className="space-y-3">
            <h2 id="homework-progress" className={heading}>{t("progress")}</h2>
            {!past.length ? <p className={`${panel} ${muted} p-5`}>{t("noHistory")}</p> : (
                <>
                    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {([
                            ["pastTotal", totals.assigned],
                            ["completed", totals.complete],
                            ["onTime", totals.onTime],
                            ["unfinished", totals.assigned - totals.complete],
                        ] as const).map(([label, count]) => (
                            <div key={label} className={`${panel} p-4`}>
                                <dt className={muted}>{t(label)}</dt>
                                <dd className="mt-1 text-2xl font-bold tabular-nums">{number.format(count)}</dd>
                            </div>
                        ))}
                    </dl>
                    <div className="grid gap-3 md:grid-cols-2">
                        <div className={`${panel} p-4 sm:p-5`}>
                            <h3 className="mb-3 font-semibold">{t("byType")}</h3>
                            <ul className="space-y-3">
                                {assignmentKinds.map(kind => {
                                    const group = homeworkTotals(past.filter(item => item.kind === kind));
                                    return group.assigned ? <BreakdownRow key={kind} label={t(`kind_${kind}`)} totals={group} /> : null;
                                })}
                            </ul>
                        </div>
                        <div className={`${panel} p-4 sm:p-5`}>
                            <h3 className="mb-3 font-semibold">{t("byMonth")}</h3>
                            <ul className="space-y-3">
                                {[...new Set(past.map(item => item.dueOn.slice(0, 7)))].slice(0, 6).map(month => (
                                    <BreakdownRow key={month} label={monthFormat(locale).format(new Date(`${month}-01T00:00:00Z`))}
                                        totals={homeworkTotals(past.filter(item => item.dueOn.startsWith(month)))} />
                                ))}
                            </ul>
                        </div>
                    </div>
                    <p className={muted}>{t("completionSummary", { complete: percent.format(totals.complete / totals.assigned), onTime: percent.format(totals.onTime / totals.assigned) })}</p>
                </>
            )}
        </section>
    );
}

function BreakdownRow({ label, totals }: { label: string; totals: HomeworkTotals }) {
    const t = useTranslations("StudentHomework");
    return (
        <li className="space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                <span>{label}</span>
                <span className={`${muted} tabular-nums`}>{t("breakdownCount", { done: totals.complete, total: totals.assigned })}</span>
            </div>
            <Bar value={totals.complete / totals.assigned} />
        </li>
    );
}

function HomeworkHistory({ past, today }: { past: ClubHomework[]; today: string }) {
    const t = useTranslations("StudentHomework");
    const format = monthFormat(useLocale());
    const months = Map.groupBy(past, item => item.dueOn.slice(0, 7));
    if (!past.length) return null;
    return (
        <section aria-labelledby="homework-history" className="space-y-3">
            <h2 id="homework-history" className={heading}>{t("history")}</h2>
            {[...months].map(([month, items], index) => (
                <details key={month} open={index === 0} className={`${panel} group`}>
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-4 py-3 [&::-webkit-details-marker]:hidden">
                        <ChevronDown aria-hidden="true" className="size-4 -rotate-90 text-indigo-700 group-open:rotate-0 dark:text-indigo-300" />
                        <span className="flex-1 font-semibold">{format.format(new Date(`${month}-01T00:00:00Z`))}</span>
                        <span className={muted}>{t("assignmentCount", { count: items.length })}</span>
                    </summary>
                    <ul className="grid gap-3 px-3 pb-3 md:grid-cols-2">
                        {items.map(item => <HomeworkCard key={item.id} item={item} today={today} />)}
                    </ul>
                </details>
            ))}
        </section>
    );
}

async function HomeworkComparison({ studentId, clubs, today, past }: { studentId: string; clubs: Map<string, string>; today: string; past: StudentHomework[] }) {
    const [t, locale, { self, classmates, other }] = await Promise.all([
        getTranslations("StudentHomework"), getLocale(), loadHomeworkComparison(studentId, clubs, today, past),
    ]);
    const percent = percentFormat(locale);
    const rates = (totals: HomeworkTotals) => totals.assigned ? {
        complete: totals.complete / totals.assigned, onTime: totals.onTime / totals.assigned,
    } : null;
    const list = new Intl.ListFormat(locale);
    classmates.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", locale));
    const rows = [
        { name: t("you"), clubs: "", rates: rates(self), highlight: true },
        { name: t("otherClubs"), clubs: "", rates: other, highlight: false },
        ...classmates.map(item => ({ name: item.name ?? t("unnamedStudent"), clubs: list.format(item.clubs.sort((a, b) => a.localeCompare(b, locale))), rates: rates(item), highlight: false })),
    ];
    return (
        <div className={`${panel} overflow-hidden`}>
            <table aria-labelledby="homework-comparison" className="w-full border-collapse text-start text-sm">
                <thead className="bg-slate-50 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <tr>
                        <th scope="col" className="p-3 text-start sm:px-5">{t("student")}</th>
                        <th scope="col" className="p-3 text-end sm:px-5">{t("completed")}</th>
                        <th scope="col" className="p-3 text-end sm:px-5">{t("onTime")}</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rows.map((row, index) => (
                        <tr key={index} className={row.highlight ? "bg-indigo-50 dark:bg-indigo-950" : undefined}>
                            <th scope="row" className="p-3 text-start font-semibold break-words sm:px-5">
                                {row.name}
                                {row.clubs && <span className={`${muted} block font-normal`}>{row.clubs}</span>}
                            </th>
                            <td className="p-3 text-end tabular-nums sm:px-5">{row.rates ? percent.format(row.rates.complete) : "—"}</td>
                            <td className="p-3 text-end tabular-nums sm:px-5">{row.rates ? percent.format(row.rates.onTime) : "—"}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {(!other || !classmates.length || !self.assigned) && (
                <ul className={`${muted} space-y-1 border-t border-slate-100 p-3 sm:px-5 dark:border-slate-800`}>
                    {!self.assigned && <li>{t("noRecentHomework")}</li>}
                    {!classmates.length && <li>{t("noClubPeers")}</li>}
                    {!other && <li>{t("noOtherClubs")}</li>}
                </ul>
            )}
        </div>
    );
}
