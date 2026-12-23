import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { familyMuted, familyPage, familyPanel } from "@/components/familyStyles";
import { useHomeworkAssignment } from "@/components/useHomeworkAssignment";
import { Link } from "@/i18n/navigation";
import { getFamilyViewer } from "@/lib/familyLinks";
import { loadFamilyProgress } from "@/lib/familyProgress";
import { sofiaDay } from "@/lib/reviewSchedule";
import type { ClubHomework } from "@/lib/studentHomework";

export default async function FamilyStudentPage({ params }: { params: Promise<{ id: string }> }) {
    const [viewer, { id }, locale, t, activityLabels] = await Promise.all([
        getFamilyViewer(), params, getLocale(), getTranslations("Family"), getTranslations("CoachDashboard"),
    ]);
    if (viewer?.role !== "PARENT" || id.length > 200) notFound();

    const progress = await loadFamilyProgress(viewer.id, id);
    if (!progress) notFound();

    const { student, activity, homework } = progress;
    const today = sofiaDay(new Date());
    const current = homework.filter(item => item.dueOn >= today)
        .sort((a, b) => Number(a.complete) - Number(b.complete) || a.dueOn.localeCompare(b.dueOn));
    const past = homework.filter(item => item.dueOn < today);
    const format = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Sofia" });
    const lastActive = activity[0]?.createdAt;

    return (
        <main className={familyPage}>
            <header className="space-y-2">
                <Link href="/family" className="text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-300">{t("backToFamily")}</Link>
                <h1 className="text-3xl font-bold">{student.name || student.lichessId || t("unnamedAccount")}</h1>
                <p className={familyMuted}>{t("lastActive", { date: lastActive ? format.format(lastActive) : t("noActivity") })}</p>
            </header>
            <div className="grid items-start gap-5 md:grid-cols-2">
                <section aria-labelledby="family-homework" className={familyPanel}>
                    <h2 id="family-homework" className="text-xl font-semibold">{t("homework")}</h2>
                    <h3 className="text-sm font-semibold">{t("currentHomework")}</h3>
                    {current.length ? <HomeworkList items={current} /> : <p className={familyMuted}>{t("noCurrentHomework")}</p>}
                    {past.length > 0 && (
                        <details className="border-t border-slate-200 pt-3 dark:border-slate-700">
                            <summary className="mb-2 cursor-pointer text-sm font-semibold">{t("pastHomework")}</summary>
                            <HomeworkList items={past} />
                        </details>
                    )}
                </section>
                <section aria-labelledby="family-activity" className={familyPanel}>
                    <h2 id="family-activity" className="text-xl font-semibold">{t("recentActivity")}</h2>
                    <p className={familyMuted}>{t("activityTimeZone")}</p>
                    {activity.length === 0 && <p className={familyMuted}>{t("noActivity")}</p>}
                    <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                        {activity.map(event => (
                            <li key={`${event.source}:${event.id}`} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2 text-sm">
                                <span>
                                    <span className="font-semibold">{activityLabels.has(`activityTypes.${event.kind}`) ? activityLabels(`activityTypes.${event.kind}`) : t("otherActivity")}</span>
                                    {activityLabels.has(`activityResults.${event.status}`) && <span className={`ms-2 ${familyMuted}`}>{activityLabels(`activityResults.${event.status}`)}</span>}
                                </span>
                                <time dateTime={event.createdAt.toISOString()} className={familyMuted}>{format.format(event.createdAt)}</time>
                            </li>
                        ))}
                    </ul>
                </section>
            </div>
        </main>
    );
}

function HomeworkList({ items }: { items: ClubHomework[] }) {
    const t = useTranslations("Family");
    const tHomework = useTranslations("StudentHomework");
    const describe = useHomeworkAssignment();
    const locale = useLocale();
    const format = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });

    return (
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map(item => {
                const title = describe(item).title;
                const status = item.complete ? (item.onTime ? "homeworkComplete" : "homeworkLate")
                    : item.overdue ? "homeworkOverdue" : item.done > 0 ? "homeworkInProgress" : "homeworkNotStarted";
                return (
                    <li key={item.id} className="space-y-1 py-3">
                        <p className="font-semibold">{title}</p>
                        <p className={familyMuted}>{item.clubName} · {t("due", { date: format.format(new Date(`${item.dueOn}T00:00:00Z`)) })}</p>
                        <p className="text-sm">{t(status)} · {tHomework("assignmentProgress", { done: item.done, target: item.target })}</p>
                    </li>
                );
            })}
        </ul>
    );
}
