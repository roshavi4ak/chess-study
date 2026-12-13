import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { historyLessons } from "@/lib/chessHistory";

export default async function ChessHistoryPage() {
    const [activeLocale, t] = await Promise.all([getLocale(), getTranslations("ChessHistory")]);
    const locale = activeLocale === "bg" ? "bg" : "en";

    return (
        <main className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6">
            <header className="space-y-4">
                <Link href="/fun" className="text-sm font-medium text-blue-700 hover:underline dark:text-blue-300">
                    ← {t("backToLearnPlay")}
                </Link>
                <h1 className="font-serif text-4xl font-semibold tracking-tight text-stone-950 sm:text-5xl dark:text-stone-50">{t("lessons")}</h1>
                <p className="max-w-2xl text-stone-700 dark:text-stone-300">{t("intro")}</p>
            </header>
            <ul className="space-y-4">
                {historyLessons.map(lesson => (
                    <li key={lesson.id}>
                        <Link href={`/fun/history/${lesson.id}`}
                            className="block space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 hover:border-amber-500 sm:p-7 dark:border-amber-900 dark:bg-stone-900 dark:hover:border-amber-700">
                            <p className="text-sm font-medium text-stone-700 dark:text-stone-300">{lesson.subtitle[locale]}</p>
                            <h2 className="font-serif text-2xl font-semibold text-stone-950 dark:text-stone-50">{lesson.title[locale]}</h2>
                            <p className="max-w-xl text-sm leading-relaxed text-stone-700 dark:text-stone-300">{lesson.intro[locale]}</p>
                        </Link>
                    </li>
                ))}
            </ul>
        </main>
    );
}
