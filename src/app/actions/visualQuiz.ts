"use server";

import { createHash } from "node:crypto";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { scoreQuizQuestions, VISUAL_QUIZ_QUESTIONS } from "@/lib/visualQuiz";
import { quizAnswerDetails } from "@/lib/visualQuizReview";
import { isVisualQuizLevel, MIXED_QUIZ_TAG, readQuizMix } from "@/lib/visualQuizLevels";
import { sofiaDay } from "@/lib/reviewSchedule";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

async function findQuizAssignment(id: string, userId: string) {
    if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) return null;
    return prisma.assignment.findFirst({
        where: { id, club: { memberships: { some: { userId } } }, kind: "ACTIVITY", OR: [{ studentId: userId }, { studentId: null }],
            dueOn: { gte: new Date(`${sofiaDay(new Date())}T00:00:00Z`) } },
        select: { clubId: true, tag: true, quizMix: true },
    });
}

export async function startVisualQuiz(level: string, requestId: string, assignmentId?: string) {
    const user = (await auth())?.user;
    if (!user?.id) return { status: "signed-out" } as const;
    if (!isVisualQuizLevel(level) || typeof requestId !== "string" || !UUID.test(requestId)) throw new Error("Invalid quiz round");
    const assignment = assignmentId ? await findQuizAssignment(assignmentId, user.id) : null;
    const mix = assignment?.tag === MIXED_QUIZ_TAG ? readQuizMix(assignment.quizMix) : undefined;
    if (assignmentId && !mix && assignment?.tag !== `quiz:${level}`) {
        return { status: "unavailable" } as const;
    }
    const [{ beginQuizRound }, { quizBankQuestion }] = await Promise.all([import("@/lib/visualQuizHistory"), import("@/lib/visualQuizBank")]);
    const context = assignmentId ? `homework:${assignmentId}:${mix?.revision ?? level}` : `practice:${requestId}`;
    const roundLevel = mix ? null : level;
    const round = await beginQuizRound(user.id, context, roundLevel, assignment?.clubId ?? user.clubId, mix?.sections);
    if (!round) return { status: "reserved" } as const;
    const questions = round.questionIds.map(id => quizBankQuestion(id));
    if (round.level !== roundLevel || questions.some(question => !question)) throw new Error("Quiz round is unavailable");
    return { status: "ready", roundId: round.id, questions: questions.map(question => question!) } as const;
}

export async function finishVisualQuiz(roundId: string, answers: number[]) {
    const user = (await auth())?.user;
    if (!user?.id) return { status: "signed-out" } as const;
    if (typeof roundId !== "string" || roundId.length > 100) throw new Error("Invalid quiz round");
    const round = await prisma.visualQuizRound.findFirst({ where: { id: roundId, userId: user.id } });
    if (!round || round.context.startsWith("race:")) throw new Error("Invalid quiz round");
    const [context, assignmentId, revision] = round.context.split(":");
    let key: string;
    if (context === "homework") {
        const assignment = await findQuizAssignment(assignmentId, user.id);
        const mix = assignment?.tag === MIXED_QUIZ_TAG ? readQuizMix(assignment.quizMix) : undefined;
        if (mix && round.level === null && mix.revision === revision) key = `${MIXED_QUIZ_TAG}:${assignmentId}:${revision}`;
        else if (isVisualQuizLevel(round.level) && assignment?.tag === `quiz:${round.level}`) key = `quiz:${round.level}:${assignmentId}`;
        else return { status: "unavailable" } as const;
    } else {
        if (context !== "practice" || !isVisualQuizLevel(round.level)) throw new Error("Invalid quiz round");
        key = `quiz:${round.level}:practice`;
    }
    const { quizBankQuestion } = await import("@/lib/visualQuizBank");
    const questions = round.questionIds.map(id => {
        const question = quizBankQuestion(id);
        if (!question) throw new Error("Quiz round is unavailable");
        return question;
    });
    const score = scoreQuizQuestions(questions, answers);
    if (score === null) throw new Error("Invalid quiz answers");
    await prisma.playSession.createMany({
        data: [{ id: `visual-quiz:${round.id}`, userId: user.id, kind: "VISUAL_QUIZ", key, score, details: quizAnswerDetails(questions, answers) }],
        skipDuplicates: true,
    });
    return { status: "saved" } as const;
}

export async function saveVisualQuiz(level: string, attemptId: string, answers: number[]) {
    const userId = (await auth())?.user?.id;
    if (!userId) return { status: "signed-out" } as const;
    if (!isVisualQuizLevel(level) || typeof attemptId !== "string" ||
        !UUID.test(attemptId)) throw new Error("Invalid quiz attempt");

    const questions = VISUAL_QUIZ_QUESTIONS[level];
    const score = scoreQuizQuestions(questions, answers);
    if (score === null) throw new Error("Invalid quiz answers");

    // The same submission may be retried if the first response is lost.
    const id = createHash("sha256").update(`${userId}:${attemptId}`).digest("hex");
    await prisma.playSession.createMany({
        data: [{ id, userId, kind: "VISUAL_QUIZ", key: `quiz:${level}:sample`, score, details: quizAnswerDetails(questions, answers) }],
        skipDuplicates: true,
    });
    return { status: "saved" } as const;
}
