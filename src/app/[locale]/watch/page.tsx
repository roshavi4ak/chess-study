import { getTranslations } from "next-intl/server";
import GameViewer from "@/components/GameViewer";
import { Link } from "@/i18n/navigation";

export default async function WatchGamePage() {
    const [t, lessons] = await Promise.all([getTranslations("WatchGame"), getTranslations("LogicalChess")]);
    return (
        <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
            <header>
                <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl dark:text-white">{t("title")}</h1>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("intro")}</p>
            </header>
            <section id="logical-chess" className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800/60">
                <div>
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">{lessons("title")}</h2>
                    <p className="text-sm text-gray-600 dark:text-gray-300">{lessons("author")}</p>
                </div>
                <Link href="/fun/logical-chess" className="inline-flex rounded-lg bg-blue-50 px-4 py-2 font-medium text-blue-800 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-950">
                    {lessons("openCatalog")}
                </Link>
            </section>
            <GameViewer />
        </main>
    );
}
