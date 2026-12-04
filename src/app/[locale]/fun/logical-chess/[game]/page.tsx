import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getViewer } from "@/lib/clubAccess";
import { visibleLogicalChessLessons } from "@/lib/logicalChessAccess";
import GameViewer from "@/components/GameViewer";
import SignInButton from "@/components/SignInButton";
import { Link } from "@/i18n/navigation";
import { buildAnnotatedGame } from "@/lib/annotatedGame";
import { logicalChessLessons } from "@/lib/logicalChess";

export default async function LogicalChessGamePage({ params }: {
    params: Promise<{ locale: string; game: string }>;
}) {
    const { locale, game: id } = await params;
    const lesson = logicalChessLessons.find(entry => entry.id === id);
    if (!lesson) notFound();

    const [t, viewer] = await Promise.all([getTranslations("LogicalChess"), getViewer()]);
    const visibleLessons = await visibleLogicalChessLessons(viewer);
    if (viewer && !visibleLessons.some(entry => entry.id === id)) notFound();
    const study = viewer
        ? buildAnnotatedGame((await lesson.load()).default, locale === "bg" ? "bg" : "en")
        : null;

    return (
        <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
            <header className="space-y-1">
                <Link href="/fun/logical-chess" className="text-sm font-medium text-blue-700 hover:underline dark:text-blue-300">← {t("title")}</Link>
                <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl dark:text-white">
                    {t("gameNumber", { number: lesson.number })} · {t(lesson.id)}
                </h1>
                <p className="text-sm text-gray-600 dark:text-gray-300">{t("author")}</p>
            </header>
            {study ? (
                <>
                    <p className="text-sm text-gray-600 dark:text-gray-300">{t("arrowGuide")}</p>
                    <GameViewer key={`${id}-${locale}`} initialGame={study.game} study={study.study} />
                </>
            ) : (
                <SignInButton callbackUrl={`/${locale}/fun/logical-chess/${id}`} label={t("signIn")} />
            )}
            <nav aria-label={t("title")} className="flex flex-wrap gap-4 text-sm">
                {visibleLessons.filter(entry => entry.id !== id).map(({ id, number }) => (
                    <Link key={id} prefetch={false} href={`/fun/logical-chess/${id}`} className="font-medium text-blue-700 hover:underline dark:text-blue-300">
                        {t("gameNumber", { number })} · {t(id)}
                    </Link>
                ))}
            </nav>
        </main>
    );
}
