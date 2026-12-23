import { activityTasks, contestKind, taskPosition, type ActivityKind, type ActivityTask, type TaskPosition } from "@/lib/activityContest";
import { prisma } from "@/lib/db";
import { PARENTS_CLUB_ID } from "@/lib/accountRoles";
import { loadPuzzlesInOrder } from "@/lib/puzzleQueries";
import { racePhase, rankRacers, type RacePhase } from "@/lib/puzzleRace";
import type { LadderPuzzle } from "@/lib/puzzleLadder";
import { rankContestants, type ContestPuzzleState, type ContestTiebreak } from "@/lib/puzzleContest";

export interface ActivityTaskView extends ContestPuzzleState {
    kind: ActivityKind;
    name?: string;
    promotion?: boolean;
    revision: number;
    position: TaskPosition | null;
}

export interface RaceView {
    id: string;
    code: string;
    mode: "RACE" | "DUEL" | "CONTEST";
    phase: RacePhase;
    durationSec: number;
    startsAt: string | null;
    endsAt: string | null;
    serverNow: string;
    hostName: string | null;
    isHost: boolean;
    joined: boolean;
    nextCode: string | null;
    racers: { userId: string; name: string | null; image: string | null; score: number; solved: number; combo: number; nextIndex: number; skipped: boolean; tries: number; lastCleanMs: number | null }[];
    puzzles: LadderPuzzle[] | null;
    // Contests only.
    contest: {
        tiebreak: ContestTiebreak;
        puzzleCount: number;
        kind: ReturnType<typeof contestKind>;
        activities: ActivityTaskView[] | null;
        activityUpdates?: { index: number; view: ActivityTaskView }[];
        // The viewer's own result on every puzzle (empty for the host).
        mine: ContestPuzzleState[];
    } | null;
}

const raceRelations = {
    host: { select: { name: true } },
    entries: { include: { user: { select: { name: true, image: true } } } },
} as const;

const contestDecks = new Map<string, ActivityTask[] | undefined>();

// Settings are immutable after the contest is created. Keep the deck out of every clock poll and answer query.
export async function getRaceActivityTasks(id: string) {
    if (contestDecks.has(id)) return contestDecks.get(id);
    const row = await prisma.puzzleRace.findUnique({ where: { id }, select: { settings: true } });
    const tasks = activityTasks(row?.settings);
    if (contestDecks.size >= 8) contestDecks.delete(contestDecks.keys().next().value!);
    contestDecks.set(id, tasks);
    return tasks;
}

// The newest race with this code (codes are reused once a race is over).
export async function findRace(code: string) {
    return prisma.puzzleRace.findFirst({
        where: { code },
        orderBy: { createdAt: "desc" },
        include: raceRelations,
    });
}

// Writes a play session for every racer once, after the race ends.
export async function recordFinishedRace(raceId: string) {
    const race = await prisma.puzzleRace.findUnique({ where: { id: raceId }, include: { entries: true } });
    if (!race || race.recorded || racePhase(race, new Date()) !== "finished") return;
    const claimed = await prisma.puzzleRace.updateMany({ where: { id: raceId, recorded: false }, data: { recorded: true } });
    if (claimed.count !== 1) return;
    // Contest results stay in their own tables (see /race/[code]/results).
    if (race.mode === "CONTEST") return;
    const ranked = rankRacers(race.entries.map(entry => ({ ...entry, name: entry.userId })));
    const top = ranked[0]?.score ?? 0;
    const tie = ranked.filter(entry => entry.score === top).length > 1;
    await prisma.playSession.createMany({
        data: race.entries.map(entry => ({
            userId: entry.userId,
            kind: race.mode as "RACE" | "DUEL",
            key: `race:${race.id}`,
            score: entry.score,
            won: tie && entry.score === top ? null : entry.score === top && top > 0,
            details: { solved: entry.solved, racers: race.entries.length },
        })),
    });
}

export async function getRaceView(code: string, userId: string, cursor?: { id: string; since: Date }): Promise<RaceView | null> {
    const race = await prisma.puzzleRace.findFirst({ where: { code }, orderBy: { createdAt: "desc" }, include: raceRelations, omit: { settings: true } });
    if (!race) return null;
    if (!race.clubId || !(await prisma.clubMembership.findUnique({
        where: {
            userId_clubId: { userId, clubId: race.clubId },
            user: { role: race.clubId === PARENTS_CLUB_ID ? "PARENT" : { not: "PARENT" } },
        },
        select: { userId: true },
    }))) return null;
    const now = new Date();
    const phase = racePhase(race, now);
    if (phase === "finished" && !race.recorded) await recordFinishedRace(race.id);
    const joined = race.entries.some(entry => entry.userId === userId);
    const isHost = race.hostId === userId;
    const racers = race.entries.map(entry => ({
        userId: entry.userId,
        name: entry.user.name,
        image: entry.user.image,
        score: entry.score,
        solved: entry.solved,
        combo: entry.combo,
        nextIndex: entry.nextIndex,
        skipped: entry.skipped,
        tries: entry.tries,
        lastCleanMs: entry.lastCleanAt && race.startsAt ? entry.lastCleanAt.getTime() - race.startsAt.getTime() : null,
    }));
    const tasks = race.mode === "CONTEST" ? await getRaceActivityTasks(race.id) : undefined;
    const activityAccess = tasks && joined && phase === "running";
    const resume = activityAccess && cursor?.id === race.id && cursor.since <= now;
    if (activityAccess && !resume && tasks.some(task => task.kind === "quiz")) {
        const { markContestQuizGiven } = await import("@/lib/visualQuizHistory");
        await markContestQuizGiven(userId, race.id, tasks.filter(task => task.kind === "quiz").map(task => task.id));
    }
    const next = race.nextRaceId ? await prisma.puzzleRace.findUnique({ where: { id: race.nextRaceId }, select: { code: true } }) : null;
    return {
        id: race.id,
        code: race.code,
        mode: race.mode,
        phase,
        durationSec: race.durationSec,
        startsAt: race.startsAt?.toISOString() ?? null,
        endsAt: race.endsAt?.toISOString() ?? null,
        serverNow: now.toISOString(),
        hostName: race.host.name,
        isHost,
        joined,
        nextCode: next?.code ?? null,
        racers: race.mode === "CONTEST" ? rankContestants(racers.map(racer => ({ ...racer, clean: racer.score })), race.tiebreak ?? "TIME") : rankRacers(racers),
        // Puzzles are only handed out once the race is under way, and only to its racers and host.
        puzzles: !tasks && phase !== "waiting" && (joined || isHost) ? await loadPuzzlesInOrder(race.puzzleIds) : null,
        contest: race.mode === "CONTEST" ? {
            tiebreak: race.tiebreak ?? "TIME",
            puzzleCount: tasks?.length ?? race.puzzleIds.length,
            kind: contestKind(tasks),
            activities: activityAccess && !resume ? await loadActivityStates(race.id, userId, tasks) : null,
            ...(resume ? { activityUpdates: await loadActivityUpdates(race.id, userId, tasks, cursor.since) } : {}),
            mine: !tasks && joined ? await loadContestStates(race.id, userId, race.puzzleIds.length) : [],
        } : null,
    };
}

// One contestant's result on every puzzle of a contest, in contest order.
export async function loadContestStates(raceId: string, userId: string, count: number): Promise<ContestPuzzleState[]> {
    const rows = await prisma.contestPuzzleResult.findMany({ where: { raceId, userId }, select: { index: true, mistakes: true, solvedAt: true } });
    const states: ContestPuzzleState[] = Array.from({ length: count }, () => ({ mistakes: 0, solved: false }));
    for (const row of rows) if (states[row.index]) states[row.index] = { mistakes: row.mistakes, solved: row.solvedAt !== null };
    return states;
}


async function loadActivityStates(raceId: string, userId: string, tasks: NonNullable<ReturnType<typeof activityTasks>>): Promise<ActivityTaskView[]> {
    const rows = await prisma.contestPuzzleResult.findMany({
        where: { raceId, userId },
        select: { index: true, mistakes: true, solvedAt: true, progress: true, revision: true },
    });
    const byIndex = new Map(rows.map(row => [row.index, row]));
    return tasks.map((task, index) => activityTaskView(task, byIndex.get(index)));
}

async function loadActivityUpdates(raceId: string, userId: string, tasks: ActivityTask[], since: Date) {
    // Include writes that acquired their timestamp before the last poll but committed after it.
    const earliest = new Date(since.getTime() - 10_000);
    const rows = await prisma.contestPuzzleResult.findMany({ where: { raceId, userId, updatedAt: { gte: earliest } },
        select: { index: true, mistakes: true, solvedAt: true, progress: true, revision: true } });
    return rows.flatMap(row => tasks[row.index] ? [{ index: row.index, view: activityTaskView(tasks[row.index], row) }] : []);
}

function activityTaskView(task: ActivityTask, row?: { mistakes: number; solvedAt: Date | null; progress: string[]; revision: number }): ActivityTaskView {
    return {
        kind: task.kind,
        name: task.kind === "opening" ? task.name : undefined,
        promotion: task.kind === "endgame" && task.id.endsWith(":promote"),
        mistakes: row?.mistakes ?? 0,
        solved: !!row?.solvedAt,
        revision: row?.revision ?? 0,
        position: row?.solvedAt ? null : taskPosition(task, row?.progress ?? []),
    };
}
