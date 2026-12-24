import { getLocale, getTranslations } from "next-intl/server";
import SignInButton from "@/components/SignInButton";
import Character from "@/components/Character";
import TowerGame, { type TowerStart } from "@/components/tower/TowerGame";
import { getViewer } from "@/lib/clubAccess";
import { prisma } from "@/lib/db";
import { readSave, suitableLevel, TOWER_LEVELS, towerKey } from "@/lib/tower";

async function loadStart(userId: string): Promise<TowerStart> {
    const keys = TOWER_LEVELS.map((_, level) => towerKey(level));
    const [user, climb, won] = await Promise.all([
        prisma.user.findUnique({ where: { id: userId }, select: { ratingPuzzle: true } }),
        prisma.towerClimb.findUnique({ where: { userId }, select: { state: true } }),
        prisma.playSession.findMany({ where: { userId, kind: "TOWER", key: { in: keys } }, distinct: ["key"], select: { key: true } }),
    ]);
    return { saved: readSave(climb?.state), passed: won.map(({ key }) => keys.indexOf(key)), suits: suitableLevel(user?.ratingPuzzle) };
}

export default async function TowerPage() {
    const [t, tCommon, locale, viewer] = await Promise.all([getTranslations("Tower"), getTranslations("Common"), getLocale(), getViewer()]);
    if (viewer) return <main><TowerGame start={await loadStart(viewer.id)} /></main>;
    // The climb is kept for each child, so the tower needs to know who is climbing.
    return (
        <main className="min-h-[calc(100dvh-4rem)] bg-[#2a1d45] px-4 py-10">
            <section className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-3xl border-4 border-[#2b1b3d] bg-white px-6 py-8 text-center text-[#2b1b3d]">
                <Character who="pawn" mood="wave" className="h-32 w-32" />
                <h1 className="text-3xl font-bold">{t("title")}</h1>
                <p className="text-lg font-medium">{t("signIn")}</p>
                <SignInButton callbackUrl={`/${locale}/fun/tower`} label={tCommon("signInWithLichess")} />
            </section>
        </main>
    );
}
