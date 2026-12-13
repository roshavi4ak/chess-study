import { prisma } from "@/lib/db";
import { getExcludedLichessIds } from "@/lib/leaderboardExclusions";
import { loadProgressHistory } from "@/lib/progressHistory";
import { addDays, sofiaDay } from "@/lib/reviewSchedule";
import { FIRST_LEAGUE_MONTH, formGroups, leagueMonthStart, nextLeagueMonth, nextTier, rankGroup, type LeagueTierName } from "@/lib/leagues";
import { monthlyLeagueEffort } from "@/lib/leagueEffort";
import { clubStudentsWhere } from "@/lib/clubScope";

export interface LeagueRow {
    id: string;
    name: string | null;
    tier: LeagueTierName;
    points: number;
    practiceDays: number;
    practiceWeeks: number;
    rank: number;
    promotes: boolean;
}

export interface LeagueGroup {
    tier: LeagueTierName;
    mixed: boolean;
    rows: LeagueRow[];
}

async function monthGroups(monthStart: string, clubId: string, through: Date): Promise<LeagueGroup[]> {
    const excluded = await getExcludedLichessIds();
    const students = await prisma.user.findMany({
        where: { ...clubStudentsWhere(clubId), lichessId: { notIn: excluded } },
        select: { id: true, name: true, league: { select: { monthlyTier: true } } },
    });
    if (!students.length) return [];

    // Sofia midnight is on the previous UTC date. The scorer clips precisely to the local month.
    const history = await loadProgressHistory(students.map(student => student.id), new Date(`${addDays(monthStart, -1)}T00:00:00Z`));
    const members = students.map(({ id, name, league }) => ({
        id, name, tier: league?.monthlyTier ?? "WOOD" as const,
        ...monthlyLeagueEffort({
            monthStart, through, practices: history.practices,
            practiceAttempts: history.practiceAttempts.get(id)!,
            puzzleAttempts: history.puzzleAttempts.get(id)!,
            playSessions: history.playSessions.get(id)!,
        }),
    })).filter(member => member.points > 0);

    return formGroups(members).map(({ tier, members }) => ({
        tier,
        mixed: members.some(member => member.tier !== tier),
        rows: rankGroup(members, tier),
    }));
}

async function finishLeagueMonths(currentMonth: string, now: Date) {
    if (currentMonth <= FIRST_LEAGUE_MONTH) return;
    const last = await prisma.leagueMonth.findFirst({ orderBy: { monthStart: "desc" } });
    for (let monthStart = last ? nextLeagueMonth(last.monthStart) : FIRST_LEAGUE_MONTH;
        monthStart < currentMonth; monthStart = nextLeagueMonth(monthStart)) {
        const clubs = await prisma.club.findMany({ select: { id: true } });
        const groups = (await Promise.all(clubs.map(club => monthGroups(monthStart, club.id, now)))).flat();
        const promoted = new Map(groups.flatMap(group => group.rows.filter(row => row.promotes)
            .map(row => [row.id, nextTier(row.tier)] as const)));

        // Claim and award in one transaction. A failure retries the whole month; multi-club students move once.
        await prisma.$transaction(async tx => {
            const claim = await tx.leagueMonth.createMany({ data: { monthStart, promoted: promoted.size }, skipDuplicates: true });
            if (!claim.count) return;
            for (const [userId, monthlyTier] of promoted) {
                await tx.leagueMembership.upsert({ where: { userId }, update: { monthlyTier }, create: { userId, monthlyTier } });
            }
        }, { timeout: 15_000 });
    }
}

export async function currentLeagueGroups(clubId: string | null, now = new Date()) {
    const monthStart = leagueMonthStart(sofiaDay(now));
    const monthEnd = addDays(nextLeagueMonth(monthStart), -1);
    if (!clubId || monthStart < FIRST_LEAGUE_MONTH) return { monthStart, monthEnd, groups: [] };
    await finishLeagueMonths(monthStart, now);
    return { monthStart, monthEnd, groups: await monthGroups(monthStart, clubId, now) };
}
