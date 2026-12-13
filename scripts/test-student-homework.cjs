/* eslint-disable @typescript-eslint/no-require-imports -- Exercise the server-side homework read model with a fixture database. */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { sourceLoader } = require("./test-support/chessnut.cjs");

const date = value => new Date(value);
const assignment = (id, fields = {}) => ({
    id, clubId: "main", studentId: null, kind: "ACTIVITY", tag: "BOT_GAME",
    target: 1, practiceId: null, quizMix: null, note: null,
    createdAt: date("2026-03-15T10:00:00Z"), dueOn: date("2026-03-29"),
    ...fields,
});
const play = (userId, createdAt, fields = {}) => ({
    userId, kind: "BOT_GAME", key: "", score: 0, won: false, createdAt: date(createdAt), ...fields,
});
const clubs = new Map([["main", "First club"], ["also-mine", "Second club"]]);
const membership = (userId, clubId = "main", fields = {}) => ({ userId, clubId, createdAt: date("2026-02-01"), ...fields });
const setup = prisma => sourceLoader({ "./db": { prisma }, "@/lib/db": { prisma } })("src/lib/studentHomework.ts");

test("personal history keeps private homework, excludes old group homework from before joining, and counts the full Sofia deadline", async () => {
    const records = [
        assignment("before-joining", { dueOn: date("2026-02-28") }),
        assignment("saved-note", { studentId: "self", note: "Keep this note", target: 2 }),
        assignment("on-time"),
        assignment("due-today", { dueOn: date("2026-03-30") }),
        assignment("from-second-club", { clubId: "also-mine", dueOn: date("2026-03-31") }),
    ];
    const { loadStudentHomework, homeworkTotals } = setup({
        clubMembership: { findMany: async ({ where }) => {
            assert.deepEqual(where, { userId: "self" });
            return [...clubs].map(([clubId, name]) => ({ clubId, club: { name }, createdAt: date("2026-03-02") }));
        } },
        assignment: { findMany: async ({ where }) => {
            assert.deepEqual(where, { clubId: { in: ["main", "also-mine"] }, OR: [{ studentId: null }, { studentId: "self" }] });
            return records;
        } },
        playSession: { findMany: async ({ where }) => {
            assert.deepEqual(where.kind, { in: ["BOT_GAME"] });
            return [
                play("self", "2026-03-14T20:59:59Z"), // Before assignment.
                play("self", "2026-03-29T20:59:59Z"), // 23:59:59 in Sofia after the DST switch.
                play("self", "2026-03-29T21:00:00Z"), // Midnight in Sofia.
            ];
        } },
    });
    const { items: result, clubs: memberships } = await loadStudentHomework("self", "2026-03-30");
    assert.deepEqual(memberships, clubs);
    assert.deepEqual(result.map(({ id, complete, onTime }) => [id, complete, onTime]), [
        ["saved-note", true, false], ["on-time", true, true], ["due-today", true, true], ["from-second-club", true, true],
    ]);
    assert.equal(result[0].note, "Keep this note");
    assert.equal(result[3].clubName, "Second club");
    assert.deepEqual(homeworkTotals(result.slice(0, 2)), { assigned: 2, complete: 2, onTime: 1 });
});

for (const size of [4, 5]) {
    test(`comparison names students from shared clubs and requires five distinct other students (${size} in fixture)`, async () => {
        const anonymous = Array.from({ length: size }, (_, i) => membership(`other-${i}`, "other-club"));
        // A student with two memberships counts once towards the privacy threshold.
        anonymous.push(membership("other-0", "third-club"));
        const { loadHomeworkComparison } = setup({
            clubMembership: { findMany: async ({ where, select }) => {
                if (where.clubId.in) {
                    assert.deepEqual(where.clubId, { in: ["main", "also-mine"] });
                    return [
                        membership("classmate", "main", { user: { name: "Anna" } }),
                        membership("classmate", "also-mine", { user: { name: "Anna" } }),
                        membership("second-classmate", "also-mine", { user: { name: "Ben" } }),
                        membership("newcomer", "main", { user: { name: "Newcomer" }, createdAt: date("2026-03-30") }),
                    ];
                }
                assert.deepEqual(where.clubId, { notIn: ["main", "also-mine"] });
                assert.deepEqual(where.user.memberships, { none: { clubId: { in: ["main", "also-mine"] } } });
                assert.equal(where.user.role, "STUDENT");
                assert.equal(select.user, undefined);
                return anonymous;
            } },
            assignment: { findMany: async ({ where, select }) => {
                assert.deepEqual(where.dueOn, { gte: date("2026-01-05"), lt: date("2026-03-30") });
                assert.equal(select.note, undefined);
                return [assignment("class-homework"),
                    assignment("second-club-homework", { clubId: "also-mine", tag: "NOTATION" }),
                    assignment("other-homework", { clubId: "other-club" }),
                    assignment("private", { clubId: "third-club", studentId: "other-0", tag: "NOTATION" }),
                ];
            } },
            playSession: { findMany: async ({ where }) => {
                const classmates = ["classmate", "second-classmate"];
                assert.deepEqual(where.userId.in, size === 4 ? classmates : [...classmates, ...anonymous.slice(0, size).map(item => item.userId)]);
                return [play("classmate", "2026-03-21"), ...(size === 5 ? [play("other-0", "2026-03-21"), play("other-1", "2026-03-21")] : [])];
            } },
        });
        const comparison = await loadHomeworkComparison("self", clubs, "2026-03-30", []);
        assert.deepEqual(comparison.classmates, [
            { name: "Anna", clubs: ["First club", "Second club"], assigned: 2, complete: 1, onTime: 1 },
            { name: "Ben", clubs: ["Second club"], assigned: 1, complete: 0, onTime: 0 },
        ]);
        assert.deepEqual(comparison.other, size === 5 ? { complete: 0.3, onTime: 0.3 } : null);
        assert.doesNotMatch(JSON.stringify(comparison), /other-[0-9]|other-club|third-club|private|"classmate"|"newcomer"/i);
    });
}

test("a student can start and save quiz homework from another club they belong to", async () => {
    const round = { id: "round", level: "easy", context: "homework:second-quiz:easy", questionIds: ["question"] };
    const saved = [];
    const load = sourceLoader({
        "@/auth": { auth: async () => ({ user: { id: "self", clubId: "main" } }) },
        "@/lib/visualQuizHistory": { beginQuizRound: async (id, context, level, clubId) => {
            assert.deepEqual([id, context, level, clubId], ["self", round.context, "easy", "also-mine"]);
            return round;
        } },
        "@/lib/visualQuizBank": { quizBankQuestion: () => question },
        "@/lib/db": { prisma: {
            assignment: { findFirst: async ({ where, select }) => {
                assert.deepEqual(where.club, { memberships: { some: { userId: "self" } } });
                assert.deepEqual(where.OR, [{ studentId: "self" }, { studentId: null }]);
                assert.equal(select.clubId, true);
                return where.id === "second-quiz" ? { clubId: "also-mine", tag: "quiz:easy" } : null;
            } },
            visualQuizRound: { findFirst: async () => round },
            playSession: { createMany: async ({ data }) => saved.push(...data) },
        } },
    });
    const question = load("src/lib/visualQuiz.ts").VISUAL_QUIZ_QUESTIONS.easy[0];
    const { startVisualQuiz, finishVisualQuiz } = load("src/app/actions/visualQuiz.ts");
    const requestId = "109c2272-7318-4927-b746-ce3a6a87c9f8";
    assert.equal((await startVisualQuiz("easy", requestId, "second-quiz")).status, "ready");
    assert.equal((await startVisualQuiz("easy", requestId, "foreign-quiz")).status, "unavailable");
    assert.deepEqual(await finishVisualQuiz(round.id, [question.correct]), { status: "saved" });
    assert.equal(saved[0].key, "quiz:easy:second-quiz");
});
