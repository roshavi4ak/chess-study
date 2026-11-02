/* eslint-disable @typescript-eslint/no-require-imports -- Real isolated PostgreSQL membership and isolation regressions. */
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test, before, beforeEach, after } = require('node:test');
const { PrismaClient } = require('@prisma/client');
const { sourceLoader } = require('./test-support/chessnut.cjs');
const url = process.env.CLUB_TEST_DATABASE_URL;
if (!url) throw new Error('Set CLUB_TEST_DATABASE_URL to an isolated local PostgreSQL database ending in _test.');
const target = new URL(url);
if (!['127.0.0.1', 'localhost'].includes(target.hostname) || !target.pathname.endsWith('_test')) throw new Error('Club tests require an isolated local _test database.');
const prisma = new PrismaClient({ datasources: { db: { url } } });
const prefix = `multi-club-test-${randomUUID()}`;
const ids = Object.fromEntries(['A', 'B', 'C', 'owner', 'coach', 'coachB', 'shared', 'kidA', 'kidB', 'outsider'].map(key => [key, `${prefix}-${key}`]));
let viewer;
const load = sourceLoader({
    '@/lib/db': { prisma },
    '@/auth': { auth: async () => {
        if (!viewer) return null;
        const user = await prisma.user.findUniqueOrThrow({ where: { id: ids[viewer] }, include: { memberships: { include: { club: true } } } });
        return { user: { ...user, lichessId: viewer === 'owner' ? 'roshavi4ak' : user.lichessId, clubs: user.memberships.map(member => member.club) } };
    } },
    'next/cache': { revalidatePath() {} },
    '@/lib/puzzleQueries': { loadPuzzleLadder: async () => Array.from({ length: 12 }, (_, i) => ({ id: `${prefix}-puzzle-${i}` })) },
});
const actions = load('src/app/actions/clubs.ts');
const races = load('src/app/actions/race.ts');
const raceState = load('src/lib/raceState.ts');
const { activeClubId, clubStudentsWhere } = load('src/lib/clubScope.ts');
const { requireCoachOf } = load('src/lib/clubAccess.ts');
const codes = load('src/lib/clubCodes.ts');
const initial = { owner: ['A'], coach: ['A', 'B'], coachB: ['B'], shared: ['A', 'B'], kidA: ['A'], kidB: ['B'], outsider: ['C'] };
let clubCodes;
before(async () => {
    clubCodes = Object.fromEntries(['A', 'B', 'C'].map(key => [key, codes.newJoinCode()]));
    await prisma.club.createMany({ data: ['A', 'B', 'C'].map(key => ({ id: ids[key], name: `${prefix}-${key}`, joinCode: clubCodes[key] })) });
    await prisma.user.createMany({ data: Object.keys(initial).map(key => ({ id: ids[key], name: key, role: ['owner', 'coach', 'coachB'].includes(key) ? 'COACH' : 'STUDENT', lichessId: ids[key], ratingPuzzle: 1200 })) });
    await prisma.playSession.create({ data: { userId: ids.shared, kind: 'COORDINATES', key: prefix, score: 12 } });
});
beforeEach(async () => {
    viewer = 'owner';
    await prisma.clubMembership.deleteMany({ where: { userId: { in: Object.keys(initial).map(key => ids[key]) } } });
    await prisma.clubTeam.deleteMany({ where: { createdBy: ids.owner } });
    for (const [key, memberships] of Object.entries(initial)) {
        await prisma.clubMembership.createMany({ data: memberships.map(club => ({ userId: ids[key], clubId: ids[club] })) });
        await prisma.user.update({ where: { id: ids[key] }, data: { clubId: ids[key === 'shared' ? 'B' : memberships[0]] } });
    }
    for (const club of ['A', 'B']) await prisma.clubTeam.create({ data: { clubId: ids[club], clubs: { create: { clubId: ids[club] } }, name: prefix, color: 'blue', createdBy: ids.owner, members: { create: { userId: ids.shared } } } });
});
after(async () => {
    await prisma.clubTeam.deleteMany({ where: { createdBy: ids.owner } });
    await prisma.user.deleteMany({ where: { id: { in: Object.keys(initial).map(key => ids[key]) } } });
    await prisma.club.deleteMany({ where: { id: { in: ['A', 'B', 'C'].map(key => ids[key]) } } });
    await prisma.$disconnect();
});
const memberships = userId => prisma.clubMembership.findMany({ where: { userId }, orderBy: { clubId: 'asc' } }).then(rows => rows.map(row => row.clubId));
test('active-club resolution rejects stale or forged preferences', () => {
    assert.equal(activeClubId('foreign', [{ id: 'A', name: 'A' }]), 'A');
    assert.equal(activeClubId('B', [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }]), 'B');
    assert.equal(activeClubId('A', []), null);
});
test('a coach can teach both clubs and sees shared students even when they selected the other club', async () => {
    viewer = 'coach';
    const a = await actions.getMyClub();
    assert(a.students.some(user => user.id === ids.shared));
    assert(a.students.some(user => user.id === ids.kidA));
    assert(!a.students.some(user => user.id === ids.kidB));
    await requireCoachOf(ids.shared);
    await assert.rejects(requireCoachOf(ids.kidB), /Unknown student/);
    await actions.switchActiveClub(ids.B);
    const b = await actions.getMyClub();
    assert(b.students.some(user => user.id === ids.shared));
    assert(b.students.some(user => user.id === ids.kidB));
    assert(!b.students.some(user => user.id === ids.kidA));
    assert.equal((await memberships(ids.coach)).length, 2);
});
test('joining another club adds membership idempotently and retains the original team roster', async () => {
    const team = await prisma.clubTeam.create({ data: { clubId: ids.A, clubs: { create: { clubId: ids.A } }, name: prefix, color: 'blue', createdBy: ids.owner, members: { create: { userId: ids.kidA } } } });
    viewer = 'kidA';
    for (let attempt = 0; attempt < 2; attempt++) assert.equal((await actions.joinClub(clubCodes.B)).ok, true);
    assert.deepEqual(await memberships(ids.kidA), [ids.A, ids.B]);
    assert(await prisma.clubTeamMember.findUnique({ where: { teamId_userId: { teamId: team.id, userId: ids.kidA } } }));
    viewer = 'coach';
    assert.deepEqual(await actions.joinClub(clubCodes.C), { ok: false, reason: 'coach' });
});
test('students and coaches cannot switch into an unassigned club', async () => {
    for (const key of ['coach', 'shared']) {
        viewer = key;
        await actions.switchActiveClub(ids.A);
        await assert.rejects(actions.switchActiveClub(ids.C), /Unknown club/);
        assert.equal((await prisma.user.findUnique({ where: { id: ids[key] } })).clubId, ids.A);
    }
});
test('removing a student affects only the selected club, preserving their other club and progress', async () => {
    viewer = 'coach';
    await actions.removeStudentFromClub(ids.shared);
    assert.deepEqual(await memberships(ids.shared), [ids.B]);
    assert.equal(await prisma.clubTeamMember.count({ where: { userId: ids.shared, team: { clubId: ids.A } } }), 0);
    assert.equal(await prisma.clubTeamMember.count({ where: { userId: ids.shared, team: { clubId: ids.B } } }), 1);
    assert.equal(await prisma.playSession.count({ where: { userId: ids.shared, key: prefix } }), 1);
    assert.equal((await prisma.user.findUnique({ where: { id: ids.shared } })).clubId, ids.B);
    await assert.rejects(actions.removeStudentFromClub(ids.kidB), /Unknown student/);
});
test('admin assigns several clubs, deduplicates them, and preserves the active club and retained rosters', async () => {
    await actions.setMembership(ids.shared, { role: 'STUDENT', clubIds: [ids.B, ids.A, ids.B] });
    assert.deepEqual(await memberships(ids.shared), [ids.A, ids.B]);
    assert.equal((await prisma.user.findUnique({ where: { id: ids.shared } })).clubId, ids.B);
    assert.equal(await prisma.clubTeamMember.count({ where: { userId: ids.shared } }), 2);
    await actions.setMembership(ids.coachB, { role: 'COACH', clubIds: [ids.A, ids.B] });
    assert.deepEqual(await memberships(ids.coachB), [ids.A, ids.B]);
    await assert.rejects(actions.setMembership(ids.coachB, { role: 'COACH', clubIds: [] }), /needs a club/);
    await assert.rejects(actions.setMembership(ids.shared, { role: 'STUDENT', clubIds: ['unknown'] }), /Unknown club/);
    viewer = 'coach';
    await assert.rejects(actions.setMembership(ids.kidB, { role: 'STUDENT', clubIds: [ids.A] }), /Unauthorized/);
});
test('removing the active membership selects a remaining club without granting access elsewhere', async () => {
    viewer = 'coach';
    await actions.switchActiveClub(ids.B);
    await actions.removeStudentFromClub(ids.shared);
    assert.equal((await prisma.user.findUnique({ where: { id: ids.shared } })).clubId, ids.A);
    assert.deepEqual(await memberships(ids.shared), [ids.A]);
    assert.deepEqual((await prisma.user.findMany({ where: { id: ids.shared, ...clubStudentsWhere(ids.B) } })), []);
});
test('admin overview counts memberships rather than active selections', async () => {
    const overview = await actions.getAdminOverview(prefix);
    assert.equal(overview.clubs.find(club => club.id === ids.A).studentCount, 2);
    assert.equal(overview.clubs.find(club => club.id === ids.B).studentCount, 2);
    assert.deepEqual(overview.users.find(user => user.id === ids.shared).clubIds.sort(), [ids.A, ids.B]);
});
test('admin can remove all student memberships without deleting the account or progress', async () => {
    await actions.setMembership(ids.shared, { role: 'STUDENT', clubIds: [] });
    assert.deepEqual(await memberships(ids.shared), []);
    assert.equal((await prisma.user.findUnique({ where: { id: ids.shared } })).clubId, null);
    assert.equal(await prisma.clubTeamMember.count({ where: { userId: ids.shared } }), 0);
    assert.equal(await prisma.playSession.count({ where: { userId: ids.shared, key: prefix } }), 1);
});
test('races retain their hosting club after the coach switches, and foreign members cannot view or join', async () => {
    viewer = 'coach';
    const { code } = await races.createRace({ mode: 'RACE' });
    await actions.switchActiveClub(ids.B);
    const race = await raceState.findRace(code);
    assert.equal(race.clubId, ids.A);
    viewer = 'kidA';
    assert.deepEqual(await races.joinRace(code), { ok: true });
    viewer = 'kidB';
    assert.deepEqual(await races.joinRace(code), { ok: false, reason: 'notFound' });
    assert.equal(await raceState.getRaceView(code, ids.kidB), null);
    assert(await raceState.getRaceView(code, ids.kidA));
    viewer = 'coach';
    const rematch = await races.createRematch(code);
    assert.equal((await raceState.findRace(rematch.code)).clubId, ids.A);
});
