import { prisma } from "@/lib/db";
import type { PlaySessionRecord, PracticeAttemptRecord, PracticeInfo, PuzzleAttemptRecord } from "@/lib/dailyMission";
import type { AssignmentRecord } from "@/lib/assignments";
import type { Assignment, PlayKind, Practice, Prisma } from "@prisma/client";
import { isHomeworkActivity } from "./assignments";
import { isVisualQuizTag, readQuizMix } from "./visualQuizLevels";

// Enough puzzle history for the weak-theme window plus the current week.
export const PUZZLE_HISTORY_DAYS = 38;

interface ActivityHistory {
    practiceAttempts: Map<string, PracticeAttemptRecord[]>;
    puzzleAttempts: Map<string, PuzzleAttemptRecord[]>;
    playSessions: Map<string, PlaySessionRecord[]>;
}

export interface ProgressHistory extends ActivityHistory {
    practices: Map<string, PracticeInfo>;
}

async function loadActivityHistory(userIds: string[], filters: {
    practice: Prisma.PracticeAttemptWhereInput | false;
    puzzle: Prisma.PuzzleAttemptWhereInput | false;
    play: Prisma.PlaySessionWhereInput | false;
}, allowMissingPlaySessions = false, database: Prisma.TransactionClient = prisma): Promise<ActivityHistory> {
    const userId = { in: userIds };
    const [practiceRows, puzzleRows, playRows] = await Promise.all([
        filters.practice === false ? [] : database.practiceAttempt.findMany({
            where: { ...filters.practice, userId },
            select: { userId: true, practiceId: true, nodeId: true, status: true, createdAt: true },
        }),
        filters.puzzle === false ? [] : database.puzzleAttempt.findMany({
            where: { ...filters.puzzle, userId },
            select: { userId: true, success: true, points: true, createdAt: true, puzzle: { select: { tags: true } } },
        }),
        filters.play === false ? [] : database.playSession.findMany({
            where: { ...filters.play, userId },
            select: { userId: true, kind: true, key: true, score: true, won: true, createdAt: true },
        }).catch(error => {
            if (!allowMissingPlaySessions) throw error;
            // Usually the PlaySession table does not exist yet; everything else still works.
            console.error("[ProgressHistory] Could not load play sessions:", error);
            return [];
        }),
    ]);

    const practiceAttempts = new Map<string, PracticeAttemptRecord[]>(userIds.map(id => [id, []]));
    for (const { userId, ...attempt } of practiceRows) practiceAttempts.get(userId)!.push(attempt);
    const puzzleAttempts = new Map<string, PuzzleAttemptRecord[]>(userIds.map(id => [id, []]));
    for (const row of puzzleRows) {
        puzzleAttempts.get(row.userId)!.push({ success: row.success, points: row.points, createdAt: row.createdAt, tags: row.puzzle.tags });
    }

    const playSessions = new Map<string, PlaySessionRecord[]>(userIds.map(id => [id, []]));
    for (const { userId, ...session } of playRows) playSessions.get(userId)!.push(session);

    return { practiceAttempts, puzzleAttempts, playSessions };
}

// All practice history and recent puzzle history for the given students, keyed by user id.
export async function loadProgressHistory(userIds: string[], puzzlesSince: Date, extraPracticeIds: string[] = []): Promise<ProgressHistory> {
    const history = await loadActivityHistory(userIds, { practice: {}, puzzle: { createdAt: { gte: puzzlesSince } }, play: {} }, true);
    const practiceIds = new Set(extraPracticeIds);
    for (const attempts of history.practiceAttempts.values()) {
        for (const attempt of attempts) practiceIds.add(attempt.practiceId);
    }
    const practiceTrees = await prisma.practice.findMany({
        where: { id: { in: [...practiceIds] } },
        select: { id: true, name: true, nodes: { select: { id: true, parentId: true } } },
    });
    const practices = new Map<string, PracticeInfo>(practiceTrees.map(practice => {
        const parents = new Set(practice.nodes.map(node => node.parentId));
        return [practice.id, { name: practice.name, leafIds: practice.nodes.filter(node => !parents.has(node.id)).map(node => node.id) }];
    }));
    return { ...history, practices };
}

export function loadHomeworkActivity(userIds: string[], assignments: AssignmentRecord[], database: Prisma.TransactionClient = prisma) {
    const practiceIds = new Set<string>();
    const puzzleTags = new Set<string>();
    const playKinds = new Set<PlayKind>();
    let earliest = Infinity;
    for (const assignment of assignments) {
        earliest = Math.min(earliest, assignment.createdAt.getTime());
        if (assignment.kind === "PRACTICE" && assignment.practiceId) practiceIds.add(assignment.practiceId);
        if (assignment.kind === "PUZZLE_THEME" && assignment.tag) puzzleTags.add(assignment.tag);
        if (assignment.kind === "LEVEL") playKinds.add("LEVEL_TEST");
        if (assignment.kind === "ACTIVITY" && isHomeworkActivity(assignment.tag)) {
            if (isVisualQuizTag(assignment.tag)) playKinds.add("VISUAL_QUIZ");
            else playKinds.add(assignment.tag);
        }
    }
    const createdAt = { gte: new Date(earliest) };
    return loadActivityHistory(userIds, {
        practice: practiceIds.size > 0 && { createdAt, practiceId: { in: [...practiceIds] }, status: { in: ["COMPLETED", "PERFECT"] } },
        puzzle: puzzleTags.size > 0 && { createdAt, puzzle: { tags: { hasSome: [...puzzleTags] } } },
        play: playKinds.size > 0 && { createdAt, kind: { in: [...playKinds] } },
    }, false, database);
}

export function puzzleHistoryStart(now: Date, assignments: { createdAt: Date }[] = []) {
    const window = now.getTime() - PUZZLE_HISTORY_DAYS * 24 * 60 * 60 * 1000;
    return new Date(Math.min(window, ...assignments.map(assignment => assignment.createdAt.getTime())));
}

// @db.Date values arrive as UTC midnight of the stored calendar day.
export function toAssignmentRecord(assignment: Omit<Assignment, "clubId" | "coachId" | "note"> & {
    note?: string | null;
    practice?: Pick<Practice, "name"> | null;
}): AssignmentRecord {
    return {
        id: assignment.id,
        kind: assignment.kind,
        studentId: assignment.studentId,
        practiceId: assignment.practiceId,
        practiceName: assignment.practice?.name ?? null,
        tag: assignment.tag,
        quizMix: readQuizMix(assignment.quizMix),
        target: assignment.target,
        note: assignment.note ?? null,
        dueOn: assignment.dueOn.toISOString().slice(0, 10),
        createdAt: assignment.createdAt,
    };
}
