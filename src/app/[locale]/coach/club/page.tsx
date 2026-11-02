import Image from "next/image";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getMyClub } from "@/app/actions/clubs";
import { getCoachContext } from "@/lib/clubAccess";
import ClubInviteCard from "@/components/ClubInviteCard";
import RemoveStudentButton from "@/components/RemoveStudentButton";

export default async function CoachClubPage() {
    if (!(await getCoachContext())) redirect("/dashboard");
    const [t, locale, club] = await Promise.all([getTranslations("Clubs"), getLocale(), getMyClub()]);
    // The public address of the site, so the link works when pasted into a chat or email.
    const site = (process.env.NEXTAUTH_URL ?? "").replace(/\/+$/, "");

    return (
        <main className="max-w-3xl mx-auto py-6 px-4 sm:px-6 space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">{t("myClub")}</p>
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{club.name}</h1>
                </div>
                <Link href="/coach/dashboard" className="text-blue-600 dark:text-blue-400 hover:underline">← {t("backToDashboard")}</Link>
            </div>

            <ClubInviteCard joinCode={club.joinCode} link={`${site}/${locale}/join/${club.joinCode}`} />

            <section className="bg-white dark:bg-gray-800 shadow rounded-lg p-4 sm:p-6 space-y-2">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t("coachesTitle")}</h2>
                <p className="text-sm text-gray-600 dark:text-gray-300">{club.coaches.map(coach => coach.name ?? coach.lichessId).join(", ")}</p>
            </section>

            <section className="bg-white dark:bg-gray-800 shadow rounded-lg p-4 sm:p-6 space-y-3">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t("studentsTitle", { count: club.students.length })}</h2>
                {club.students.length === 0 ? <p className="text-sm text-gray-500 dark:text-gray-400">{t("noStudents")}</p> : (
                    <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                        {club.students.map(student => (
                            <li key={student.id} className="flex items-center justify-between gap-3 py-2">
                                <Link href={`/coach/students/${student.id}`} prefetch={false} className="flex min-w-0 items-center gap-3 hover:underline">
                                    {student.image && <Image src={student.image} alt="" width={32} height={32} className="h-8 w-8 rounded-full" />}
                                    <span className="min-w-0">
                                        <span className="block truncate font-medium text-gray-900 dark:text-white">{student.name ?? "?"}</span>
                                        {student.lichessId && <span className="block text-xs text-gray-500 dark:text-gray-400">lichess.org/@/{student.lichessId}</span>}
                                    </span>
                                </Link>
                                <RemoveStudentButton id={student.id} name={student.name ?? student.lichessId ?? "?"} />
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </main>
    );
}
