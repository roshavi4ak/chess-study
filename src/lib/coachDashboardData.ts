import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { DASHBOARD_PAGE_SIZE, dashboardPagination, type DashboardFilters, type DashboardTeam } from "./coachDashboard";
import type { ActivityKind, ActivityPage, ActivityResult } from "./studentActivity";

export interface DashboardActivity {
    id: string;
    kind: ActivityKind;
    userId: string;
    studentName: string | null;
    subject: string | null;
    activityName: string | null;
    rating: number | null;
    score: number | null;
    status: ActivityResult;
    createdAt: Date;
    source: "puzzle" | "practice" | "play" | "game" | "race" | "event";
    page: ActivityPage | null;
    reviewId: string | null;
}

export async function loadDashboardTeams(clubId: string): Promise<DashboardTeam[]> {
    const [saved, challenges] = await Promise.all([
        prisma.clubTeam.findMany({ where: { clubs: { some: { clubId } } }, select: { id: true, name: true, members: { select: { userId: true } } }, orderBy: { name: "asc" } }).catch((error: unknown) => {
            // Older installations may have challenge teams before reusable rosters are installed.
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021") return [];
            throw error;
        }),
        prisma.challengeTeam.findMany({
            where: { challenge: { clubs: { some: { clubId } } } },
            select: { id: true, name: true, members: { select: { userId: true } }, challenge: { select: { name: true } } },
            orderBy: [{ challenge: { createdAt: "desc" } }, { order: "asc" }],
        }),
    ]);
    return [
        ...saved.map(team => ({ id: `club:${team.id}`, name: team.name, memberIds: team.members.map(member => member.userId) })),
        ...challenges.map(team => ({ id: `challenge:${team.id}`, name: `${team.name} · ${team.challenge.name}`, memberIds: team.members.map(member => member.userId) })),
    ];
}

export function dashboardActivityQuery(filters: DashboardFilters, studentIds: string[], clubId: string, labels: Partial<Record<ActivityKind, string>> = {}, now = new Date()) {
    const since = filters.period === "all" ? null : new Date(now.getTime() - Number(filters.period) * 86_400_000);
    const date = since ? Prisma.sql`AND activity."createdAt" >= ${since}` : Prisma.empty;
    const kinds = Object.entries(labels).filter(([, label]) => label.toLocaleLowerCase().includes(filters.q.toLocaleLowerCase())).map(([kind]) => kind);
    const search = filters.q ? Prisma.sql`AND (
        strpos(lower(concat_ws(' ', "activityName", subject, u.name, kind, page)), lower(${filters.q})) > 0
        ${kinds.length ? Prisma.sql`OR kind IN (${Prisma.join(kinds)})` : Prisma.empty}
    )` : Prisma.empty;
    return Prisma.sql`
        SELECT activity.*, u.name AS "studentName"
        FROM (${studentActivityRows(studentIds, clubId, now)}) activity JOIN "User" u ON u.id = activity."userId"
        WHERE u.role = 'STUDENT' AND EXISTS (
            SELECT 1 FROM "ClubMembership" m WHERE m."userId" = u.id AND m."clubId" = ${clubId}
        ) ${date} ${search}
            ${filters.activity === "all" ? Prisma.empty : Prisma.sql`AND kind = ${filters.activity}`}
            ${filters.result === "all" ? Prisma.empty : Prisma.sql`AND status = ${filters.result}`}
    `;
}

// Callers authorize studentIds before requesting details from any source.
export function studentActivityRows(studentIds: string[], clubId: string | null, now: Date) {
    const scope = studentIds.length ? Prisma.sql`a."userId" IN (${Prisma.join(studentIds)})` : Prisma.sql`FALSE`;
    // Apply the authorized roster to each source before merging and paginating.
    return Prisma.sql`
            SELECT a.id, CASE WHEN a."isReview" THEN 'puzzleReview' ELSE 'puzzle' END AS kind,
                a."userId", p.name AS subject, p.name AS "activityName",
                p.rating, NULL::integer AS score, CASE WHEN a.success THEN 'solved' ELSE 'failed' END AS status,
                a."createdAt", 'puzzle' AS source, NULL::text AS page, a.id AS "reviewId"
            FROM "PuzzleAttempt" a JOIN "Puzzle" p ON p.id = a."puzzleId" WHERE ${scope}
            UNION ALL
            SELECT a.id, 'practice', a."userId", p.id, p.name, NULL, NULL, a.status::text, a."createdAt", 'practice', NULL, a.id
            FROM "PracticeAttempt" a JOIN "Practice" p ON p.id = a."practiceId" WHERE ${scope} AND a.status <> 'NEVER_SEEN'
            UNION ALL
            SELECT a.id, CASE a.kind
                WHEN 'MINIGAME' THEN CASE split_part(a.key, ':', 1)
                    WHEN 'defense' THEN 'defense' WHEN 'endgame' THEN 'endgame' WHEN 'freeplay' THEN 'freeplay' ELSE 'minigame' END
                WHEN 'SOLO_CHESS' THEN 'solo' WHEN 'BOT_GAME' THEN 'bot'
                WHEN 'LEVEL_PRACTICE' THEN 'levelPractice' WHEN 'LEVEL_TEST' THEN 'levelTest'
                WHEN 'VISUAL_QUIZ' THEN 'visualQuiz' ELSE lower(a.kind::text) END,
                a."userId", CASE WHEN a.key LIKE 'freeplay:%' THEN NULL ELSE NULLIF(a.key, '') END,
                CASE WHEN t."clubId" = ${clubId} THEN t.name END, NULL, a.score,
                CASE
                    WHEN a.kind = 'LEVEL_TEST' THEN CASE WHEN a.won THEN 'passed' ELSE 'failed' END
                    WHEN a.kind = 'SOLO_CHESS' THEN CASE WHEN a.score > 0 THEN 'solved' ELSE 'assisted' END
                    WHEN a.kind = 'MINIGAME' AND a.key LIKE 'endgame:%' THEN
                        CASE WHEN a.won IS NOT TRUE THEN 'failed' WHEN a.score < 3 THEN 'assisted' ELSE 'solved' END
                    WHEN a.kind = 'MINIGAME' AND a.key LIKE 'mini:%' AND a.score = 0 THEN 'failed'
                    WHEN a.kind = 'BOT_GAME' THEN CASE a.won WHEN TRUE THEN 'win' WHEN FALSE THEN 'loss' ELSE 'draw' END
                    WHEN a.kind IN ('RACE', 'DUEL') AND a.won IS FALSE THEN 'loss'
                    WHEN a.kind IN ('RACE', 'DUEL', 'TOURNAMENT') AND a.won THEN 'win'
                    ELSE 'COMPLETED'
                END, a."createdAt", 'play', NULL, a.id
            FROM "PlaySession" a
            LEFT JOIN "ClubTournament" t ON a.kind = 'TOURNAMENT' AND a.key = 'tournament:' || t.id
            WHERE ${scope} AND NOT EXISTS (
                SELECT 1 FROM "GameRecord" g WHERE a.kind = 'BOT_GAME' AND g."userId" = a."userId"
                    AND g.id = a.details->>'gameRecordId' AND g.result IS NOT NULL
            )
            UNION ALL
            SELECT a.id, CASE a.source WHEN 'animal' THEN 'bot' ELSE 'lichess' END, a."userId",
                a."opponentId", a."opponentName", NULL, NULL,
                CASE WHEN a.result IN ('win', 'loss', 'draw') THEN a.result
                    WHEN a.status IN ('aborted', 'noStart') THEN 'aborted'
                    WHEN a.status = 'playing' THEN 'started' ELSE 'COMPLETED' END,
                a."playedAt", 'game', NULL, CASE WHEN a.source IN ('animal', 'lichess-ai') AND a."startFen" IS NOT NULL THEN a.id END
            FROM "GameRecord" a WHERE ${scope}
            UNION ALL
            SELECT r.id, lower(r.mode::text), a."userId", NULL, NULL, NULL, a.score,
                CASE WHEN r."endsAt" <= ${now} THEN 'COMPLETED'
                    WHEN r."startsAt" <= ${now} THEN 'started' ELSE 'joined' END,
                GREATEST(a."joinedAt", a."updatedAt", CASE WHEN r."endsAt" <= ${now} THEN r."endsAt" END), 'race', NULL,
                CASE WHEN r.mode = 'CONTEST' AND r."clubId" = ${clubId} THEN r.id END
            FROM "PuzzleRaceEntry" a JOIN "PuzzleRace" r ON r.id = a."raceId"
            WHERE ${scope} AND NOT EXISTS (
                SELECT 1 FROM "PlaySession" p WHERE r.mode IN ('RACE', 'DUEL') AND p."userId" = a."userId"
                    AND p.kind::text = r.mode::text AND p.key = 'race:' || r.id
            )
            UNION ALL
            SELECT a.id::text, a.kind, a."userId", NULLIF(a.subject, ''), COALESCE(o.name, p.name, z.name),
                NULL, NULL, a.status, a."createdAt", 'event', a.page, NULL
            FROM "StudentActivityEvent" a
            LEFT JOIN "Opening" o ON a.page = '/openings' AND a.subject = o.id
            LEFT JOIN "Practice" p ON a.page = '/practices' AND a.subject = p.id
            LEFT JOIN "Puzzle" z ON a.page = '/puzzles' AND a.subject = z.name
            WHERE ${scope}
    `;
}

export async function loadDashboardActivity(filters: DashboardFilters, studentIds: string[], clubId: string, labels: Record<ActivityKind, string>) {
    if (!studentIds.length) return { rows: [], total: 0, pagination: dashboardPagination(0, filters.page) };
    const query = dashboardActivityQuery(filters, studentIds, clubId, labels);
    return prisma.$transaction(async tx => {
        const [{ total }] = await tx.$queryRaw<{ total: number }[]>(Prisma.sql`SELECT COUNT(*)::int AS total FROM (${query}) activity`);
        const pagination = dashboardPagination(total, filters.page);
        const rows = total ? await tx.$queryRaw<DashboardActivity[]>(Prisma.sql`
            SELECT * FROM (${query}) activity ORDER BY "createdAt" DESC, kind ASC, source ASC, id DESC, "userId" ASC
            LIMIT ${DASHBOARD_PAGE_SIZE} OFFSET ${pagination.skip}
        `) : [];
        return { rows, total, pagination };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
