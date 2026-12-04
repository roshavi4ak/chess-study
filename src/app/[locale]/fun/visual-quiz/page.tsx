import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import VisualQuiz from "@/components/VisualQuiz";
import { isVisualQuizLevel } from "@/lib/visualQuizLevels";
import { auth } from "@/auth";

export default async function VisualQuizPage({ searchParams }: { searchParams: Promise<{ level?: string | string[]; assignment?: string | string[] }> }) {
    const [{ level, assignment }, t, session] = await Promise.all([searchParams, getTranslations("VisualQuiz"), auth()]);
    const assignedLevel = isVisualQuizLevel(level) ? level : undefined;
    const assignmentId = typeof assignment === "string" ? assignment : undefined;
    return (
        <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
            <header className="flex flex-wrap items-baseline justify-between gap-3">
                <h1 className="text-3xl font-bold">{t("title")}</h1>
                <Link href="/fun" className="text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-300">{t("back")}</Link>
            </header>
            <VisualQuiz key={`${assignedLevel}:${assignmentId}`} assignedLevel={assignedLevel} assignmentId={assignmentId} tracked={!!(session?.user?.id || assignmentId)} />
        </main>
    );
}
