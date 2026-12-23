import type { Prisma } from "@prisma/client";
import { getAssignmentProgress, type AssignmentProgress, type AssignmentRecord } from "./assignments";
import { prisma } from "./db";
import { sofiaMidnight } from "./leaderboardWeeks";
import { loadHomeworkActivity, toAssignmentRecord } from "./progressHistory";
import { addDays, sofiaDay } from "./reviewSchedule";
import { PARENTS_CLUB_ID } from "./accountRoles";

export const HOMEWORK_COMPARISON_DAYS = 84;
const MIN_OTHER_STUDENTS = 5;

export type StudentHomework = AssignmentProgress & { onTime: boolean };
export type ClubHomework = StudentHomework & { clubName: string };
export type HomeworkTotals = ReturnType<typeof homeworkTotals>;
type Membership = { clubId: string; userId: string; createdAt: Date };
type ClubNames = Map<string, string>;

const calendarDate = (day: string) => new Date(`${day}T00:00:00Z`);

function homeworkProgress<T extends AssignmentRecord>(assignments: T[], history: Awaited<ReturnType<typeof loadHomeworkActivity>>, userId: string, today: string): (T & StudentHomework)[] {
    const practice = history.practiceAttempts.get(userId) ?? [];
    const puzzles = history.puzzleAttempts.get(userId) ?? [];
    const play = history.playSessions.get(userId) ?? [];
    return assignments.map(assignment => {
        const progress = getAssignmentProgress(assignment, practice, puzzles, today, play);
        const onTime = progress.complete && (assignment.dueOn >= today ||
            getAssignmentProgress(assignment, practice, puzzles, today, play, sofiaMidnight(calendarDate(addDays(assignment.dueOn, 1)))).complete);
        return { ...assignment, ...progress, onTime };
    });
}

export function homeworkTotals(assignments: StudentHomework[]) {
    return assignments.reduce((totals, assignment) => ({
        assigned: totals.assigned + 1,
        complete: totals.complete + Number(assignment.complete),
        onTime: totals.onTime + Number(assignment.onTime),
    }), { assigned: 0, complete: 0, onTime: 0 });
}

export async function loadStudentHomework(studentId: string, today: string, database: Prisma.TransactionClient = prisma): Promise<{ items: ClubHomework[]; clubs: ClubNames }> {
    const memberships = await database.clubMembership.findMany({
        where: { userId: studentId },
        select: { clubId: true, createdAt: true, club: { select: { name: true } } },
    });
    const membershipByClub = new Map(memberships.map(({ clubId, club, createdAt }) => [
        clubId, { name: club.name, joined: sofiaDay(createdAt) },
    ]));
    const clubs = new Map(memberships.map(({ clubId, club }) => [clubId, club.name]));
    if (!clubs.size) return { items: [], clubs };
    const rows = await database.assignment.findMany({
        where: { clubId: { in: [...clubs.keys()] }, OR: [{ studentId: null }, { studentId }] },
        include: { practice: { select: { name: true } } },
        orderBy: [{ dueOn: "desc" }, { createdAt: "desc" }],
    });
    const assignments = rows.flatMap(row => {
        const membership = row.clubId ? membershipByClub.get(row.clubId) : undefined;
        if (!membership) return [];
        const assignment = toAssignmentRecord(row);
        if (assignment.studentId === null && assignment.dueOn < membership.joined) return [];
        return [{ ...assignment, clubName: membership.name }];
    });
    const history = await loadHomeworkActivity([studentId], assignments, database);
    return { items: homeworkProgress(assignments, history, studentId, today), clubs };
}

export async function loadHomeworkComparison(studentId: string, clubs: ClubNames, today: string, past: StudentHomework[]) {
    const since = addDays(today, -HOMEWORK_COMPARISON_DAYS);
    const ownClubs = [...clubs.keys()];
    const dueOn = { gte: calendarDate(since), lt: calendarDate(today) };
    const parents = clubs.has(PARENTS_CLUB_ID);
    const student = { id: { not: studentId }, role: parents ? "PARENT" : "STUDENT" } as const;
    const membershipSelect = { clubId: true, userId: true, createdAt: true } as const;
    const [clubMembers, otherMembers] = await Promise.all([
        prisma.clubMembership.findMany({
            where: { clubId: { in: ownClubs }, user: student },
            select: { ...membershipSelect, user: { select: { name: true } } },
        }),
        parents ? [] : prisma.clubMembership.findMany({
            where: {
                clubId: { notIn: ownClubs },
                club: { assignments: { some: { dueOn } } },
                user: { ...student, memberships: { none: { clubId: { in: ownClubs } } } },
            },
            select: membershipSelect,
        }),
    ]);

    const peerIds = [...new Set([...clubMembers, ...otherMembers].map(member => member.userId))];
    const byClub = new Map<string, AssignmentRecord[]>();
    if (peerIds.length) {
        const where: Prisma.AssignmentWhereInput = {
            clubId: { in: [...new Set([...clubMembers, ...otherMembers].map(member => member.clubId))] },
            dueOn,
            OR: [{ studentId: null }, { studentId: { in: peerIds } }],
        };
        const rows = await prisma.assignment.findMany({
            where,
            select: { clubId: true, id: true, studentId: true, kind: true, practiceId: true, tag: true, quizMix: true, target: true, dueOn: true, createdAt: true },
        });
        for (const row of rows) {
            if (!row.clubId) continue;
            const assignments = byClub.get(row.clubId) ?? [];
            assignments.push(toAssignmentRecord(row));
            byClub.set(row.clubId, assignments);
        }
    }

    const assignmentsByStudent = (members: Membership[]) => {
        const students = new Map<string, AssignmentRecord[]>();
        for (const { userId, clubId, createdAt } of members) {
            const joined = sofiaDay(createdAt);
            const assignments = (byClub.get(clubId) ?? [])
                .filter(item => item.studentId === userId || (item.studentId === null && item.dueOn >= joined));
            if (assignments.length) students.set(userId, [...(students.get(userId) ?? []), ...assignments]);
        }
        return students;
    };

    const clubAssignments = assignmentsByStudent(clubMembers);
    const otherAssignments = assignmentsByStudent(otherMembers);
    const showOther = otherAssignments.size >= MIN_OTHER_STUDENTS;
    const students = new Map([...clubAssignments, ...(showOther ? otherAssignments : [])]);
    const uniqueAssignments = new Map<string, AssignmentRecord>();
    for (const assignments of students.values()) {
        for (const assignment of assignments) uniqueAssignments.set(assignment.id, assignment);
    }
    const history = await loadHomeworkActivity([...students.keys()], [...uniqueAssignments.values()]);
    const stats = (id: string, assignments: AssignmentRecord[]) => homeworkTotals(homeworkProgress(assignments, history, id, today));
    const namedPeers = Map.groupBy(clubMembers, member => member.userId);
    const classmates = [...clubAssignments].map(([id, assignments]) => {
        const memberships = namedPeers.get(id)!;
        return {
            name: memberships[0].user.name,
            clubs: memberships.map(({ clubId }) => clubs.get(clubId)!),
            ...stats(id, assignments),
        };
    });
    const overall = { complete: 0, onTime: 0 };
    if (showOther) {
        for (const [id, assignments] of otherAssignments) {
            const totals = stats(id, assignments);
            overall.complete += totals.complete / totals.assigned;
            overall.onTime += totals.onTime / totals.assigned;
        }
    }
    return {
        self: homeworkTotals(past.filter(item => item.dueOn >= since && item.dueOn < today)),
        classmates,
        other: showOther ? { complete: overall.complete / otherAssignments.size, onTime: overall.onTime / otherAssignments.size } : null,
    };
}
