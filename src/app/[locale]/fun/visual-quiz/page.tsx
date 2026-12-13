import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import VisualQuiz from "@/components/VisualQuiz";
import { guestQuizRounds } from "@/lib/visualQuizBank";
import { isVisualQuizLevel } from "@/lib/visualQuizLevels";
import { auth } from "@/auth";

export default async function VisualQuizPage({ searchParams }: { searchParams: Promise<{ level?: string | string[]; assignment?: string | string[] }> }) {
    const [{ level, assignment }, t, session] = await Promise.all([searchParams, getTranslations("VisualQuiz"), auth()]);
    const assignedLevel = isVisualQuizLevel(level) ? level : undefined;
    const assignmentId = typeof assignment === "string" ? assignment : undefined;
    const tracked = !!(session?.user?.id || assignmentId);
    return (
        <main className="mx-auto max-w-5xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6">
            <header className="flex flex-wrap items-baseline justify-between gap-3">
                <h1 className="text-2xl font-bold sm:text-3xl">{t("title")}</h1>
                <Link href="/fun" className="text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-300">{t("back")}</Link>
            </header>
            <VisualQuiz key={`${assignedLevel}:${assignmentId}:${tracked}`} assignedLevel={assignedLevel} assignmentId={assignmentId}
                tracked={tracked} guestRounds={tracked ? undefined : guestQuizRounds()} homeworkHref={session?.user?.role === "COACH" ? "/dashboard" : "/homework"} />
        </main>
    );
}
