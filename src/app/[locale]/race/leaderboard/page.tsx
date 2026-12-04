import { activityTasks, contestKind } from "@/lib/activityContest";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getViewer } from "@/lib/clubAccess";
import { prisma } from "@/lib/db";
import { compareContestants, rankContestants } from "@/lib/puzzleContest";
import { LATE_GRACE_MS, rankRacers } from "@/lib/puzzleRace";

async function loadFinishedRaces(clubId: string) {
    return prisma.puzzleRace.findMany({
        where: { clubId, startsAt: { not: null }, endsAt: { lte: new Date(Date.now() - LATE_GRACE_MS) } },
        orderBy: { endsAt: "desc" },
        include: { entries: { include: { user: { select: { name: true } } } } },
    });
}

export default async function RaceLeaderboardPage() {
    const viewer = await getViewer();
    if (!viewer) redirect("/");
    const [t, tContest, locale] = await Promise.all([getTranslations("Race"), getTranslations("Contest"), getLocale()]);
    const races = viewer.clubId && viewer.clubIds.includes(viewer.clubId) ? await loadFinishedRaces(viewer.clubId) : [];
    const participants = new Set<string>();
    const wins = new Map<string, { name: string; count: number }>();
    const history = races.flatMap(race => {
        for (const entry of race.entries) participants.add(entry.userId);
        const entries = race.entries.map(entry => ({ ...entry, name: entry.user.name, clean: entry.score,
            lastCleanMs: entry.lastCleanAt && race.startsAt ? entry.lastCleanAt.getTime() - race.startsAt.getTime() : null }));
        const ranked = race.mode === "CONTEST" ? rankContestants(entries, race.tiebreak ?? "TIME") : rankRacers(entries);
        const top = ranked[0];
        if (!top || top.solved === 0) return [];
        const winners = ranked.filter(entry => race.mode === "CONTEST"
            ? compareContestants(top, entry, race.tiebreak ?? "TIME") === 0
            : top.score === entry.score && top.solved === entry.solved);
        for (const winner of winners) {
            const previous = wins.get(winner.userId);
            wins.set(winner.userId, { name: winner.name ?? "?", count: (previous?.count ?? 0) + 1 });
        }
        return [{ id: race.id, mode: race.mode, kind: contestKind(activityTasks(race.settings)), date: race.endsAt!, winners, shared: winners.length > 1 }];
    });
    const champions = [...wins.entries()].sort((a, b) => b[1].count - a[1].count || a[1].name.localeCompare(b[1].name));
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Europe/Sofia" });
    const type = (race: typeof history[number]) => race.mode === "CONTEST" ? tContest(`kind_${race.kind}`) : race.mode === "DUEL" ? t("raceTypeDuel") : t("raceTypeRace");

    return <main className="max-w-4xl mx-auto py-8 px-4 space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-2"><h1 className="text-3xl font-bold">🏆 {t("leaderboardTitle")}</h1><Link href="/fun" className="text-blue-600 dark:text-blue-400 hover:underline">← {t("backToFun")}</Link></div>
        <nav aria-label={t("raceNavigation")} className="flex gap-2 border-b border-gray-200 dark:border-gray-700"><Link href="/race" className="px-4 py-2 text-blue-600 dark:text-blue-400 hover:underline">{t("playTab")}</Link><span aria-current="page" className="px-4 py-2 border-b-2 border-blue-600 font-bold">{t("leaderboardTab")}</span></nav>
        {!viewer.clubId || !viewer.clubIds.includes(viewer.clubId) ? <p>{t("noClub")}</p> : <>
            <p className="text-gray-600 dark:text-gray-300">{t("leaderboardIntro")}</p>
            <div className="grid grid-cols-3 gap-3">{[["🏁", races.length, t("racesHeld")], ["👥", participants.size, t("participants")], ["🏆", wins.size, t("champions")]].map(([icon, value, label]) => <div key={label} className="rounded-xl bg-white dark:bg-gray-800 shadow p-4 text-center"><div className="text-2xl">{icon}</div><div className="text-2xl font-black">{value}</div><div className="text-sm text-gray-600 dark:text-gray-300">{label}</div></div>)}</div>
            {champions.length > 0 && <section className="rounded-xl bg-amber-50 dark:bg-amber-900/20 p-5"><h2 className="text-xl font-bold mb-3">🏅 {t("wins")}</h2><ol className="space-y-2">{champions.map(([id, champion], index) => <li key={id} className="flex justify-between gap-3"><span>{index + 1}. {champion.name}</span><strong>{t("winCount", { count: champion.count })}</strong></li>)}</ol></section>}
            <section className="bg-white dark:bg-gray-800 rounded-xl shadow p-5 space-y-3"><h2 className="text-xl font-bold">{t("recentWinners")}</h2>{history.length === 0 ? <p className="text-gray-500">{t("noWinners")}</p> : <ul className="divide-y divide-gray-200 dark:divide-gray-700">{history.map(race => <li key={race.id} className="py-3 flex flex-wrap justify-between gap-2"><div><p className="font-bold">{race.winners.map(winner => winner.name ?? "?").join(", ")} {race.shared && <span className="text-sm font-normal">({t("sharedWin")})</span>}</p><p className="text-sm text-gray-600 dark:text-gray-300">{type(race)} · {date.format(race.date)}</p></div><span className="font-semibold">{t("score")}: {race.winners[0].score}</span></li>)}</ul>}</section>
        </>}
    </main>;
}
