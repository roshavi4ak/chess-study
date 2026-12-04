"use server";

import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getAssignmentProgress, isHomeworkActivity, type AssignmentProgress, type AssignmentRecord } from "@/lib/assignments";
import { isSkillTag } from "@/lib/dailyMission";
import { loadProgressHistory, puzzleHistoryStart, toAssignmentRecord } from "@/lib/progressHistory";
import { addDays, sofiaDay } from "@/lib/reviewSchedule";
import { summarizeStudent, type StudentSummary } from "@/lib/studentSummary";
import { findCurriculumLevel } from "@/lib/curriculum";
import { clubStudentsWhere, isStudentOfClub, requireCoach } from "@/lib/clubAccess";
import { isQuizSection, isVisualQuizTag, MAX_QUIZ_SECTIONS, MIXED_QUIZ_TAG, readQuizMix, type QuizSection } from "@/lib/visualQuizLevels";

// Coaches keep seeing homework for two weeks after it was due.
const COACH_HISTORY_DAYS = 14;
const MAX_TARGET = 50;

export interface AssignmentInput {
    studentId: string | null;
    kind: "PRACTICE" | "PUZZLE_THEME" | "LEVEL" | "ACTIVITY";
    practiceId?: string;
    tag?: string;
    target: number;
    dueOn: string;
    note?: string;
    quizSections?: QuizSection[];
}

async function prepareQuizMix(input: AssignmentInput) {
    if (input.kind !== "ACTIVITY" || input.tag !== MIXED_QUIZ_TAG) return {};
    if (!Array.isArray(input.quizSections) || !input.quizSections.length || input.quizSections.length > MAX_QUIZ_SECTIONS ||
        !input.quizSections.every(isQuizSection)) throw new Error("Invalid quiz sections");
    const sections = input.quizSections.map(({ level, topic, count }) => ({ level, topic, count }));
    const { allocateQuizSections, quizMixRevision } = await import("@/lib/visualQuizBank");
    const capacity = allocateQuizSections(sections);
    if (!capacity.ok) return { shortage: { section: capacity.index + 1, available: capacity.available } };
    return { quizMix: { revision: quizMixRevision(sections), sections } };
}

export async function createAssignment(input: AssignmentInput) {
    const { coachId, clubId } = await requireCoach();
    const data = await assignmentData(input, clubId);
    const { shortage, quizMix } = await prepareQuizMix(input);
    if (shortage) return { shortage };
    await prisma.assignment.create({ data: { clubId, coachId, ...data, ...(quizMix ? { quizMix } : {}) } });
    revalidateHomework();
}

async function assignmentData(input: AssignmentInput, clubId: string, originalDueOn?: string) {
    if (!["PRACTICE", "PUZZLE_THEME", "LEVEL", "ACTIVITY"].includes(input.kind)) throw new Error("Invalid homework type");
    const target = input.kind === "LEVEL" || (input.kind === "ACTIVITY" && isVisualQuizTag(input.tag)) ? 1 : Math.round(input.target);
    if (!Number.isFinite(target) || target < 1 || target > MAX_TARGET) throw new Error("Invalid target");
    const dueOn = new Date(`${input.dueOn}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dueOn) || !Number.isFinite(dueOn.getTime()) || dueOn.toISOString().slice(0, 10) !== input.dueOn || (input.dueOn !== originalDueOn && input.dueOn < sofiaDay(new Date()))) throw new Error("Invalid due date");
    if (input.kind === "PRACTICE" && !input.practiceId) throw new Error("Choose a practice");
    if (input.kind === "PRACTICE" && !(await prisma.practice.findUnique({ where: { id: input.practiceId }, select: { id: true } }))) throw new Error("Unknown practice");
    if (input.kind === "PUZZLE_THEME" && !input.tag) throw new Error("Choose a puzzle theme");
    if (input.kind === "ACTIVITY" && !isHomeworkActivity(input.tag)) throw new Error("Choose an activity");
    if (input.kind === "LEVEL" && !(input.tag && findCurriculumLevel(input.tag))) throw new Error("Choose a level");
    if (input.studentId && !(await isStudentOfClub(clubId, input.studentId))) throw new Error("Unknown student");

    return {
        studentId: input.studentId,
        kind: input.kind,
        practiceId: input.kind === "PRACTICE" ? input.practiceId : null,
        tag: input.kind === "PRACTICE" ? null : input.tag,
        target,
        dueOn,
        note: input.note?.trim().slice(0, 300) || null,
    };
}

function revalidateHomework() {
    revalidatePath("/[locale]/coach/assignments", "page");
    revalidatePath("/[locale]/coach/students/[id]", "page");
    revalidatePath("/[locale]/coach/dashboard", "page");
    revalidatePath("/[locale]/dashboard", "page");
}

export async function getAssignmentForEdit(id: string) {
    const { coachId, clubId } = await requireCoach();
    const assignment = await prisma.assignment.findFirst({ where: { id, coachId, clubId } });
    if (!assignment) return null;
    return { id: assignment.id, studentId: assignment.studentId, kind: assignment.kind, practiceId: assignment.practiceId ?? undefined, tag: assignment.tag ?? undefined, target: assignment.target, note: assignment.note ?? "", dueOn: assignment.dueOn.toISOString().slice(0, 10), quizSections: readQuizMix(assignment.quizMix)?.sections };
}

export async function updateAssignment(id: string, input: AssignmentInput) {
    const { coachId, clubId } = await requireCoach();
    const assignment = await prisma.assignment.findFirst({ where: { id, coachId, clubId } });
    if (!assignment) throw new Error("Unauthorized or not found");
    const data = await assignmentData(input, clubId, assignment.dueOn.toISOString().slice(0, 10));
    const { shortage, quizMix } = await prepareQuizMix(input);
    if (shortage) return { shortage };
    const result = await prisma.assignment.updateMany({ where: { id, coachId, clubId },
        data: { ...data, ...(quizMix ? { quizMix } : assignment.quizMix ? { quizMix: Prisma.DbNull } : {}) } });
    if (!result.count) throw new Error("Unauthorized or not found");
    revalidateHomework();
}

export async function deleteAssignment(id: string) {
    const { coachId, clubId } = await requireCoach();
    const assignment = await prisma.assignment.findUnique({ where: { id } });
    if (!assignment || assignment.coachId !== coachId || assignment.clubId !== clubId) throw new Error("Unauthorized or not found");
    await prisma.assignment.delete({ where: { id } });
    revalidatePath("/[locale]/coach/assignments", "page");
    revalidatePath("/[locale]/coach/students/[id]", "page");
}

export interface StudentOverview {
    id: string;
    name: string | null;
    image: string | null;
    startLevel: string | null;
    summary: StudentSummary;
    homework: AssignmentProgress[];
}

export interface CoachOverview {
    today: string;
    students: StudentOverview[];
    assignments: (AssignmentRecord & { coachName: string | null; ownedByMe: boolean; progress: { studentId: string; done: number; complete: boolean }[] })[];
}

export async function getCoachOverview(): Promise<CoachOverview> {
    const { coachId, clubId } = await requireCoach();
    const now = new Date();
    const today = sofiaDay(now);

    const [students, assignmentRows] = await Promise.all([
        prisma.user.findMany({ where: clubStudentsWhere(clubId), select: { id: true, name: true, image: true, startLevel: true }, orderBy: { name: "asc" } }),
        prisma.assignment.findMany({
            where: { clubId, dueOn: { gte: new Date(`${addDays(today, -COACH_HISTORY_DAYS)}T00:00:00Z`) } },
            include: { practice: { select: { name: true } }, coach: { select: { name: true } } },
            orderBy: [{ dueOn: "asc" }, { createdAt: "asc" }],
        }),
    ]);
    const assignments = assignmentRows.map(row => ({ ...toAssignmentRecord(row), coachId: row.coachId, coachName: row.coach.name }));

    const history = await loadProgressHistory(students.map(student => student.id), puzzleHistoryStart(now, assignments));

    const overview = students.map(student => {
        const practiceAttempts = history.practiceAttempts.get(student.id)!;
        const puzzleAttempts = history.puzzleAttempts.get(student.id)!;
        return {
            ...student,
            summary: summarizeStudent({ now, practiceAttempts, puzzleAttempts, practices: history.practices, playSessions: history.playSessions.get(student.id)! }),
            homework: assignments
                .filter(assignment => assignment.studentId === null || assignment.studentId === student.id)
                .map(assignment => getAssignmentProgress(assignment, practiceAttempts, puzzleAttempts, today, history.playSessions.get(student.id)!)),
        };
    });

    return {
        today,
        students: overview,
        assignments: assignments.map(({ coachId: ownerId, coachName, ...assignment }) => ({
            ...assignment,
            coachName,
            ownedByMe: ownerId === coachId,
            progress: overview
                .map(student => ({ studentId: student.id, progress: student.homework.find(item => item.id === assignment.id) }))
                .filter(entry => entry.progress)
                .map(({ studentId, progress }) => ({ studentId, done: progress!.done, complete: progress!.complete })),
        })),
    };
}

// Choices for the homework form.
export async function getAssignmentOptions() {
    await requireCoach();
    const [practices, tags] = await Promise.all([
        prisma.practice.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
        prisma.$queryRaw<{ tag: string; count: number }[]>`
            SELECT t.tag, COUNT(*)::int as count
            FROM "Puzzle", unnest(tags) as t(tag)
            GROUP BY t.tag
            ORDER BY count DESC
        `,
    ]);
    return { practices, tags: tags.filter(row => isSkillTag(row.tag)).map(row => row.tag) };
}
