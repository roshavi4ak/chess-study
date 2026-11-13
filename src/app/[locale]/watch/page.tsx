import { getTranslations } from "next-intl/server";
import GameViewer from "@/components/GameViewer";

export default async function WatchGamePage() {
    const t = await getTranslations("WatchGame");
    return (
        <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
            <header>
                <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl dark:text-white">{t("title")}</h1>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("intro")}</p>
            </header>
            <GameViewer />
        </main>
    );
}
