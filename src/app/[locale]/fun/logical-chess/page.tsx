import { getLocale, getTranslations } from "next-intl/server";
import LogicalChessUnlockButton from "@/components/LogicalChessUnlockButton";
import SignInButton from "@/components/SignInButton";
import { Link } from "@/i18n/navigation";
import { coachContextOf, getViewer } from "@/lib/clubAccess";
import { prisma } from "@/lib/db";
import { visibleLogicalChessLessons } from "@/lib/logicalChessAccess";

export default async function LogicalChessCatalog() {
    const [t, locale, viewer] = await Promise.all([getTranslations("LogicalChess"), getLocale(), getViewer()]);
    const coach = coachContextOf(viewer);
    const [lessons, club] = await Promise.all([
        visibleLogicalChessLessons(viewer),
        coach && prisma.club.findUnique({
            where: { id: coach.clubId },
            select: { id: true, name: true, logicalChessUnlocks: { select: { gameId: true } } },
        }),
    ]);
    const unlockedIds = new Set(club?.logicalChessUnlocks.map(unlock => unlock.gameId));

    return (
        <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
            <header className="space-y-1">
                <Link href="/fun" className="text-sm font-medium text-blue-700 hover:underline dark:text-blue-300">← {t("backToLearnPlay")}</Link>
                <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl dark:text-white">{t("title")}</h1>
                <p className="text-sm text-gray-600 dark:text-gray-300">{t("author")}</p>
            </header>
            {club && <p className="text-sm text-gray-600 dark:text-gray-300">{t("clubAccess", { club: club.name })}</p>}
            {!viewer && <SignInButton callbackUrl={`/${locale}/fun/logical-chess`} label={t("signInCatalog")} />}
            {viewer && lessons.length === 0 && <p className="rounded-xl border border-gray-200 bg-white p-4 text-gray-600 dark:border-gray-700 dark:bg-gray-800/60 dark:text-gray-300">{t("noUnlockedGames")}</p>}
            {lessons.length > 0 && (
                <ul className="grid gap-3 sm:grid-cols-2">
                    {lessons.map(({ id, number }) => {
                        const unlocked = unlockedIds.has(id);
                        const gameTitle = t(id);
                        return (
                            <li key={id} className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800/60">
                                <Link href={`/fun/logical-chess/${id}`} prefetch={false} className="block text-base font-bold text-blue-800 hover:underline dark:text-blue-200">
                                    {t("gameNumber", { number })} · {gameTitle}
                                </Link>
                                {club && <div className="space-y-2">
                                    <p className="text-sm text-gray-600 dark:text-gray-300">{unlocked ? t("visibleToStudents") : t("hiddenFromStudents")}</p>
                                    <LogicalChessUnlockButton key={club.id} clubId={club.id} gameId={id} unlocked={unlocked} gameTitle={gameTitle} />
                                </div>}
                            </li>
                        );
                    })}
                </ul>
            )}
        </main>
    );
}
