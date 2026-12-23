/* eslint-disable @typescript-eslint/no-require-imports -- Exercises family actions against isolated PostgreSQL. */
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { test } = require("node:test");
const { PrismaClient } = require("@prisma/client");
const { sourceLoader } = require("./test-support/chessnut.cjs");

const databaseUrl = process.env.FAMILY_TEST_DATABASE_URL;

test("family links require consent, restrict progress and support owner management", { skip: !databaseUrl }, async t => {
    const url = new URL(databaseUrl);
    assert(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname.endsWith("_test"));
    const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
    const ids = Object.fromEntries(["parent", "other", "student", "sibling", "coach", "owner", "club"].map(key => [key, randomUUID()]));
    const userIds = Object.entries(ids).filter(([key]) => key !== "club").map(([, id]) => id);
    t.after(async () => {
        await prisma.assignment.deleteMany({ where: { clubId: ids.club } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
        await prisma.club.deleteMany({ where: { id: ids.club } });
        await prisma.$disconnect();
    });

    await prisma.user.createMany({ data: [
        { id: ids.parent, role: "PARENT" }, { id: ids.other, role: "PARENT" },
        { id: ids.student }, { id: ids.sibling },
        { id: ids.coach, role: "COACH" }, { id: ids.owner, role: "COACH", lichessId: "roshavi4ak" },
    ] });
    await prisma.club.create({ data: { id: ids.club, name: "Family test club", joinCode: ids.club } });
    await prisma.clubMembership.createMany({ data: [ids.student, ids.sibling].map(userId => ({ userId, clubId: ids.club })) });
    const due = new Date(Date.now() + 86_400_000);
    await prisma.assignment.createMany({ data: [ids.student, ids.sibling].map(studentId => ({
        coachId: ids.coach, clubId: ids.club, kind: "ACTIVITY", tag: "COORDINATES", studentId, target: 2,
        dueOn: due, createdAt: new Date(Date.now() - 3_600_000),
    })) });
    await prisma.playSession.create({ data: { userId: ids.student, kind: "COORDINATES", score: 9 } });
    await prisma.studentActivityEvent.create({ data: {
        userId: ids.student, id: randomUUID(), kind: "site", status: "viewed", page: "/homework", subject: "",
    } });
    await prisma.playSession.create({ data: { userId: ids.sibling, kind: "NOTATION", score: 9 } });

    const as = id => sourceLoader({
        "@/lib/db": { prisma },
        "./db": { prisma },
        "@/auth": {
            auth: async () => ({ user: await prisma.user.findUnique({ where: { id } }) }),
        },
        "next/cache": { revalidatePath() {} },
    });
    const send = (id, fields, action = "updateFamily") => {
        const form = new FormData();
        for (const [field, value] of Object.entries(fields)) form.set(field, value);
        return as(id)("src/app/actions/family.ts")[action]({}, form);
    };
    const { loadFamilyProgress } = as(ids.parent)("src/lib/familyProgress.ts");

    const first = await send(ids.student, { intent: "createCode" });
    const current = await send(ids.student, { intent: "createCode" });
    assert.notEqual(current.code, first.code);
    assert.equal((await send(ids.parent, { intent: "redeem", code: first.code })).message, "invalidCode");
    assert.equal((await send(ids.sibling, { intent: "redeem", code: current.code })).message, "invalidCode");
    const claims = await Promise.all([
        send(ids.parent, { intent: "redeem", code: current.code.toLowerCase() }),
        send(ids.other, { intent: "redeem", code: current.code }),
    ]);
    assert.deepEqual(claims.map(result => result.message).sort(), ["invalidCode", "requestSent"]);
    const pending = await prisma.familyLink.findFirstOrThrow({ where: { studentId: ids.student } });
    const outsider = pending.parentId === ids.parent ? ids.other : ids.parent;
    assert.equal(await loadFamilyProgress(pending.parentId, pending.id), null);
    assert.equal((await send(pending.parentId, { intent: "approve", linkId: pending.id })).message, "unavailable");
    assert.equal((await send(outsider, { intent: "remove", linkId: pending.id })).message, "unavailable");
    assert.equal((await send(ids.student, { intent: "approve", linkId: pending.id })).message, "connected");
    assert.equal(await loadFamilyProgress(outsider, pending.id), null);

    const progress = await loadFamilyProgress(pending.parentId, pending.id);
    assert.equal(progress.student.id, ids.student);
    assert.deepEqual(progress.homework.map(item => [item.studentId, item.done, item.target]), [[ids.student, 1, 2]]);
    assert.deepEqual(progress.activity.map(item => item.kind), ["site", "coordinates"]);
    assert.equal((await send(ids.student, { intent: "remove", linkId: pending.id })).message, "removed");
    assert.equal(await loadFamilyProgress(pending.parentId, pending.id), null);

    const expired = await send(ids.parent, { intent: "createCode" });
    await prisma.familyInvite.update({ where: { userId: ids.parent }, data: { expiresAt: new Date(0) } });
    assert.equal((await send(ids.student, { intent: "redeem", code: expired.code })).message, "invalidCode");
    const parentCode = await send(ids.parent, { intent: "createCode" });
    assert.equal((await send(ids.student, { intent: "redeem", code: parentCode.code })).message, "requestSent");
    const reverse = await prisma.familyLink.findFirstOrThrow({ where: { studentId: ids.student } });
    assert.equal((await send(ids.parent, { intent: "approve", linkId: reverse.id })).message, "connected");
    assert(await loadFamilyProgress(ids.parent, reverse.id));

    const ownerForm = { intent: "connect", parentId: ids.parent, studentId: ids.sibling };
    await assert.rejects(send(ids.coach, ownerForm, "updateFamilyAsOwner"), /Unauthorized/);
    assert.equal((await send(ids.owner, { ...ownerForm, parentId: ids.coach }, "updateFamilyAsOwner")).message, "unavailable");
    assert.equal((await send(ids.owner, ownerForm, "updateFamilyAsOwner")).message, "connected");
    const ownerLink = await prisma.familyLink.findFirstOrThrow({ where: { studentId: ids.sibling } });
    assert.equal(ownerLink.approvedBy, ids.owner);
    assert.equal((await loadFamilyProgress(ids.parent, ownerLink.id)).student.id, ids.sibling);
    assert.equal((await send(ids.owner, { intent: "remove", linkId: ownerLink.id }, "updateFamilyAsOwner")).message, "removed");
    assert.equal(await loadFamilyProgress(ids.parent, ownerLink.id), null);
});
