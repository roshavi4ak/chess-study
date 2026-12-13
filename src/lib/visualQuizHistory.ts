import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { allocateQuizSections, selectCalibratedQuizRound, type QuestionHistory } from "@/lib/visualQuizBank";
import type { QuizSection, VisualQuizLevel } from "@/lib/visualQuizLevels";
import { activityTasks } from "@/lib/activityContest";

async function lockStudent(tx: Prisma.TransactionClient, userId: string) {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
}

async function writeRound(tx: Prisma.TransactionClient, userId: string, context: string, level: VisualQuizLevel | null, questionIds: string[]) {
    const round = await tx.visualQuizRound.create({ data: { userId, context, level, questionIds } });
    for (let offset = 0; offset < questionIds.length; offset += 500) {
        const values = Prisma.join(questionIds.slice(offset, offset + 500).map(questionId => Prisma.sql`(${userId}, ${questionId}, 1, ${round.createdAt}, ${round.createdAt})`));
        await tx.$executeRaw`
            INSERT INTO "VisualQuizExposure" ("userId", "questionId", "timesGiven", "firstGivenAt", "lastGivenAt")
            VALUES ${values}
            ON CONFLICT ("userId", "questionId") DO UPDATE SET
                "timesGiven" = "VisualQuizExposure"."timesGiven" + 1,
                "lastGivenAt" = EXCLUDED."lastGivenAt"
        `;
    }
    return round;
}

export async function beginQuizRound(userId: string, context: string, level: VisualQuizLevel | null, clubId?: string | null, mix?: QuizSection[]) {
    if (mix ? !mix.length : !level) return null;
    return prisma.$transaction(async tx => {
        await lockStudent(tx, userId);
        const existing = await tx.visualQuizRound.findUnique({ where: { userId_context: { userId, context } } });
        if (existing) return existing;
        const [seen, reserved] = await Promise.all([
            tx.visualQuizExposure.findMany({ where: { userId }, select: { questionId: true, timesGiven: true, lastGivenAt: true } }),
            clubId ? reservedQuizQuestions(tx, clubId) : new Set<string>(),
        ]);
        const history = new Map(seen.map(item => [item.questionId, { times: item.timesGiven, lastGivenAt: item.lastGivenAt.getTime() }]));
        if (!mix && level) {
            const questions = selectCalibratedQuizRound(level, history, reserved);
            return questions.length ? writeRound(tx, userId, context, level, questions.map(question => question.id)) : null;
        }
        const selection = allocateQuizSections(mix ?? [], history, reserved);
        if (!selection.ok) return null;
        return writeRound(tx, userId, context, level, selection.allocated.flat().map(question => question.id));
    });
}

export async function reservedQuizQuestions(tx: Prisma.TransactionClient, clubId: string) {
    const queued = await tx.puzzleRace.findMany({
        where: { clubId, mode: "CONTEST", OR: [{ endsAt: null }, { endsAt: { gte: new Date() } }] },
        select: { settings: true },
    });
    return new Set(queued.flatMap(race => (activityTasks(race.settings) ?? []).flatMap(task => task.kind === "quiz" ? [task.id] : [])));
}

export async function markContestQuizGiven(userId: string, contestId: string, ids: string[]) {
    const questionIds = [...new Set(ids)];
    if (!questionIds.length) return;
    const context = `race:${contestId}`;
    const where = { userId_context: { userId, context } };
    if (await prisma.visualQuizRound.findUnique({ where, select: { id: true } })) return;
    await prisma.$transaction(async tx => {
        await lockStudent(tx, userId);
        if (!(await tx.visualQuizRound.findUnique({ where, select: { id: true } }))) await writeRound(tx, userId, context, null, questionIds);
    });
}

export async function clubQuizHistory(tx: Prisma.TransactionClient, clubId: string): Promise<QuestionHistory> {
    const groups = await tx.visualQuizExposure.groupBy({
        by: ["questionId"],
        where: { user: { role: "STUDENT", memberships: { some: { clubId } } } },
        _sum: { timesGiven: true }, _max: { lastGivenAt: true },
    });
    return new Map(groups.map(item => [item.questionId, { times: item._sum.timesGiven ?? 0, lastGivenAt: item._max.lastGivenAt?.getTime() ?? 0 }]));
}
