/* eslint-disable @typescript-eslint/no-require-imports -- Exercises signup and competition boundaries on isolated PostgreSQL. */
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { test } = require("node:test");
const { PrismaClient } = require("@prisma/client");
const { sourceLoader } = require("./test-support/chessnut.cjs");

const databaseUrl = process.env.ONBOARDING_TEST_DATABASE_URL;
const parents = "system-parents";

test("signup roles, Parents club restrictions, and leaderboards stay isolated", { skip: !databaseUrl }, async t => {
    const url = new URL(databaseUrl);
    assert(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname.endsWith("_test"));
    const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
    const [adult, peer, child, teacher, owner, club, puzzle] = Array.from({ length: 7 }, () => randomUUID());
    const identities = [adult, peer, child, teacher, owner];
    t.after(async () => {
        await prisma.puzzleRace.deleteMany({ where: { hostId: { in: identities } } });
        await prisma.puzzle.deleteMany({ where: { id: puzzle } });
        await prisma.user.deleteMany({ where: { id: { in: identities } } });
        await prisma.club.deleteMany({ where: { id: club } });
        await prisma.$disconnect();
    });

    await prisma.club.create({ data: { id: club, name: "School", joinCode: "TESTC7UB" } });
    await prisma.user.createMany({ data: identities.map(id => ({
        id,
        lichessId: id,
        role: id === owner ? "COACH" : "STUDENT",
    })) });
    await prisma.clubMembership.createMany({ data: [adult, child].map(userId => ({ userId, clubId: club })) });
    await prisma.user.updateMany({ where: { id: { in: [adult, child] } }, data: { clubId: club } });

    const as = id => sourceLoader({
        "@/lib/db": { prisma },
        "./db": { prisma },
        "@/auth": { auth: async () => {
            const user = await prisma.user.findUniqueOrThrow({ where: { id }, include: { memberships: { include: { club: true } } } });
            return { user: { ...user, lichessId: id === owner ? "roshavi4ak" : user.lichessId, clubs: user.memberships.map(member => member.club) } };
        } },
        "next/cache": { revalidatePath() {} },
        "@/lib/puzzleQueries": { loadPuzzleLadder: async () => Array.from({ length: 12 }, () => ({ id: puzzle })) },
    });
    const setup = id => as(id)("src/app/actions/users.ts");
    const clubs = id => as(id)("src/app/actions/clubs.ts");
    const user = id => prisma.user.findUniqueOrThrow({ where: { id } });

    await setup(child).updateUserName("Student");
    assert.equal((await user(child)).role, "STUDENT");
    await setup(child).updateUserName("Student", "PARENT");
    assert.equal((await user(child)).role, "STUDENT");
    await setup(teacher).updateUserName("Teacher", "COACH");
    assert.equal((await user(teacher)).role, "STUDENT");
    assert.equal((await user(teacher)).teacherRequested, true);
    await assert.rejects(clubs(teacher).setMembership(teacher, { role: "COACH", clubIds: [club] }), /Unauthorized/);
    await clubs(owner).setMembership(teacher, { role: "COACH", clubIds: [club] });
    assert.equal((await user(teacher)).role, "COACH");
    assert.equal((await user(teacher)).teacherRequested, false);

    await setup(adult).updateUserName("Parent", "PARENT");
    await setup(peer).updateUserName("Parent peer", "PARENT");
    assert.equal((await user(adult)).role, "PARENT");
    assert.equal((await user(adult)).clubId, parents);
    assert.deepEqual((await prisma.clubMembership.findMany({ where: { userId: adult } })).map(row => row.clubId), [parents]);
    await assert.rejects(clubs(owner).setMembership(child, { role: "STUDENT", clubIds: [parents] }), /automatically/);
    await assert.rejects(clubs(adult).switchActiveClub(club), /Unknown club/);
    assert.equal((await clubs(adult).joinClub("TESTC7UB")).ok, false);
    await assert.rejects(prisma.clubMembership.create({ data: { userId: child, clubId: parents } }), /Only parents belong/);

    assert.deepEqual((await setup(adult).getAvailableUsers()).map(row => row.id), [peer]);
    assert((await setup(child).getAvailableUsers()).every(row => ![adult, peer].includes(row.id)));
    await prisma.puzzle.create({ data: { id: puzzle, name: puzzle, fen: "", solution: "", createdBy: owner } });
    await prisma.puzzleAttempt.createMany({ data: [adult, peer, child].map((userId, index) => ({
        userId, puzzleId: puzzle, success: true, challengePoints: index + 10, points: index + 10,
    })) });
    const parentBoard = await as(adult)("src/app/actions/leaderboard.ts").getLeaderboardData();
    const studentBoard = await as(child)("src/app/actions/leaderboard.ts").getLeaderboardData();
    assert.deepEqual(new Set(parentBoard.map(row => row.id)), new Set([adult, peer]));
    assert.deepEqual(studentBoard.map(row => row.id), [child]);

    const { code } = await as(adult)("src/app/actions/race.ts").createRace({ mode: "RACE" });
    const race = await prisma.puzzleRace.findFirstOrThrow({ where: { code, hostId: adult } });
    assert.equal(race.clubId, parents);
    assert.equal((await as(peer)("src/app/actions/race.ts").joinRace(code)).ok, true);
    assert.deepEqual(await as(child)("src/app/actions/race.ts").joinRace(code), { ok: false, reason: "notFound" });

    await assert.rejects(clubs(teacher).setMembership(child, { role: "PARENT", clubIds: [] }), /Unauthorized/);
    const link = { parentId: adult, studentId: child, requestedBy: owner, approvedAt: new Date(), approvedBy: owner };
    await prisma.familyLink.create({ data: link });
    await clubs(owner).setMembership(child, { role: "PARENT", clubIds: [] });
    assert.equal((await user(child)).role, "PARENT");
    assert.deepEqual((await prisma.clubMembership.findMany({ where: { userId: child } })).map(row => row.clubId), [parents]);
    assert.equal(await prisma.familyLink.count({ where: { studentId: child } }), 0);
    const listed = await clubs(owner).getAdminOverview(child, { role: "PARENT", club: parents });
    assert.deepEqual(listed.users.map(row => row.id), [child]);
    await clubs(owner).setMembership(child, { role: "STUDENT", clubIds: [club] });
    await prisma.familyLink.create({ data: link });
    await clubs(owner).setMembership(adult, { role: "COACH", clubIds: [club] });
    assert.equal((await user(adult)).role, "COACH");
    assert.deepEqual((await prisma.clubMembership.findMany({ where: { userId: adult } })).map(row => row.clubId), [club]);
    assert.equal(await prisma.familyLink.count({ where: { parentId: adult } }), 0);
    assert.equal(await prisma.puzzleAttempt.count({ where: { userId: { in: [adult, child] } } }), 2);
});
