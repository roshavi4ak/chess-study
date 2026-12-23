/* eslint-disable @typescript-eslint/no-require-imports -- Exercise club isolation in the server actions without a live database. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { test } = require('node:test');
const ts = require('typescript');

// Loads a source file, resolving "@/..." imports from src (recursively) unless the test replaces them.
function loader(overrides) {
    const cache = new Map();
    function load(file) {
        if (cache.has(file)) return cache.get(file).exports;
        const mod = new Module(file, module);
        cache.set(file, mod);
        mod.paths = Module._nodeModulePaths(path.dirname(file));
        const original = mod.require.bind(mod);
        mod.require = name => {
            if (Object.hasOwn(overrides, name)) return overrides[name];
            if (name.startsWith('@/')) return load(path.resolve(__dirname, '../src', `${name.slice(2)}.ts`));
            if (name.startsWith('./') || name.startsWith('../')) {
                const source = ['.ts', '.tsx'].map(ext => path.resolve(path.dirname(file), name + ext)).find(candidate => fs.existsSync(candidate));
                if (source) return load(source);
            }
            return original(name);
        };
        mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, file);
        return mod.exports;
    }
    return relative => load(path.resolve(__dirname, relative));
}

const codes = loader({})('../src/lib/clubCodes.ts');
const { clubStudentsWhere } = loader({})('../src/lib/clubScope.ts');

// Two clubs: a coach and a child in each, plus a child in no club.
const users = {
    coachA: { id: 'coachA', role: 'COACH', clubId: 'A', lichessId: 'coach-a' },
    coachB: { id: 'coachB', role: 'COACH', clubId: 'B', lichessId: 'coach-b' },
    kidA: { id: 'kidA', role: 'STUDENT', clubId: 'A', lichessId: 'kid-a' },
    kidB: { id: 'kidB', role: 'STUDENT', clubId: 'B', lichessId: 'kid-b' },
    loner: { id: 'loner', role: 'STUDENT', clubId: null, lichessId: 'loner' },
    owner: { id: 'owner', role: 'COACH', clubId: 'A', lichessId: 'roshavi4ak' },
};
const clubs = { A: { id: 'A', name: 'Club A', joinCode: 'AAAAAAAA' }, B: { id: 'B', name: 'Club B', joinCode: 'BBBBBBBB' } };
const matches = (row, where) => Object.entries(where).every(([key, value]) => {
    if (key === 'memberships') return (row.clubIds ?? [row.clubId]).includes(value.some.clubId);
    if (key === 'id' && value && typeof value === 'object') return value.in.includes(row.id);
    return row[key] === value;
});

function actions(viewer) {
    const writes = [];
    const prisma = {
        user: {
            findFirst: async ({ where }) => Object.values(users).find(user => matches(user, where)) ?? null,
            findUnique: async ({ where }) => users[where.id] ?? null,
            findUniqueOrThrow: async ({ where }) => users[where.id] ?? { id: where.id, clubId: null, role: 'STUDENT' },
            update: async input => { writes.push(['user.update', input]); return {}; },
        },
        club: {
            count: async ({ where }) => where.id.in.filter(id => clubs[id]).length,
            findUnique: async ({ where }) => Object.values(clubs).find(club => club.joinCode === where.joinCode || club.id === where.id) ?? null,
            update: async input => { writes.push(['club.update', input]); return {}; },
            create: async input => { writes.push(['club.create', input]); return {}; },
        },
        clubMembership: {
            findMany: async () => [],
            upsert: async input => { writes.push(['clubMembership.upsert', input]); return {}; },
            createMany: async input => { writes.push(['clubMembership.createMany', input]); return { count: input.data.length }; },
            deleteMany: async input => { writes.push(['clubMembership.deleteMany', input]); return { count: 1 }; },
            findFirst: async () => null,
            findUnique: async ({ where }) => (users[where.userId_clubId.userId]?.clubIds ?? [users[where.userId_clubId.userId]?.clubId]).includes(where.userId_clubId.clubId) ? {} : null,
        },
        $queryRaw: async () => [],
        familyInvite: { deleteMany: async input => { writes.push(['familyInvite.deleteMany', input]); return { count: 0 }; } },
        familyLink: { deleteMany: async input => { writes.push(['familyLink.deleteMany', input]); return { count: 0 }; } },
        clubTeamMember: { deleteMany: async input => { writes.push(['clubTeamMember.deleteMany', input]); return { count: 0 }; } },
        assignment: { create: async input => { writes.push(['assignment.create', input]); return {}; } },
        teamChallenge: { deleteMany: async input => { writes.push(['teamChallenge.deleteMany', input]); return { count: 0 }; } },
        challengeTeam: { updateMany: async ({ where }) => ({ count: where.challenge.clubs.every.clubId.in.includes('A') && where.id === 'teamA' ? 1 : 0 }) },
        clubGoal: { updateMany: async ({ where }) => ({ count: where.clubs.every.clubId.in.includes('A') && where.id === 'goalA' ? 1 : 0 }) },
        $transaction: async operations => typeof operations === 'function' ? operations(prisma) : Promise.all(operations),
    };
    const load = loader({
        '@/auth': { auth: async () => viewer ? { user: { ...users[viewer], clubs: (users[viewer].clubIds ?? (users[viewer].clubId ? [users[viewer].clubId] : [])).map(id => clubs[id]) } } : null },
        '@/lib/db': { prisma },
        'next/cache': { revalidatePath() {} },
    });
    return {
        writes,
        clubs: load('../src/app/actions/clubs.ts'),
        assignments: load('../src/app/actions/assignments.ts'),
        goals: load('../src/app/actions/clubGoals.ts'),
    };
}

test('join codes survive links, spaces, dashes and case, and reject anything else', () => {
    for (const input of ['k7m2xq9p', ' K7M2-XQ9P ', 'https://shah.example/bg/join/K7M2XQ9P', 'https://shah.example/en/join/k7m2xq9p/']) {
        assert.equal(codes.normalizeJoinCode(input), 'K7M2XQ9P');
    }
    for (const input of ['', 'K7M2XQ9', 'K7M2XQ9PP', 'O0I1L000', null, 42, 'x'.repeat(400)]) assert.equal(codes.normalizeJoinCode(input), null);
    for (let i = 0; i < 50; i++) {
        const code = codes.newJoinCode();
        assert.equal(codes.normalizeJoinCode(code), code);
    }
});

test('a child without a club is compared with nobody', () => {
    assert.deepEqual(clubStudentsWhere(null), { id: { in: [] } });
    assert.deepEqual(clubStudentsWhere('A'), { role: 'STUDENT', memberships: { some: { clubId: 'A' } } });
});

test('children join with a code, coaches cannot, and unknown codes are rejected', async () => {
    const kid = actions('loner');
    assert.deepEqual(await kid.clubs.joinClub('https://x/bg/join/bbbbbbbb'), { ok: true, clubName: 'Club B' });
    assert.deepEqual(kid.writes.find(([kind]) => kind === 'user.update')[1], { where: { id: 'loner' }, data: { clubId: 'B' } });
    assert.deepEqual((await kid.clubs.joinClub('ZZZZZZZZ')), { ok: false, reason: 'notFound' });
    const coach = actions('coachA');
    assert.deepEqual(await coach.clubs.joinClub('BBBBBBBB'), { ok: false, reason: 'coach' });
    assert.equal(coach.writes.length, 0);
    assert.deepEqual(await actions(null).clubs.joinClub('AAAAAAAA'), { ok: false, reason: 'signIn' });
});

test('coaches can only manage children of their own club', async () => {
    const coach = actions('coachA');
    await assert.rejects(coach.clubs.removeStudentFromClub('kidB'), /Unknown student/);
    await assert.rejects(coach.clubs.removeStudentFromClub('loner'), /Unknown student/);
    await assert.rejects(coach.clubs.removeStudentFromClub('coachA'), /Unknown student/);
    assert.equal(coach.writes.length, 0);
    await coach.clubs.removeStudentFromClub('kidA');
    assert.deepEqual(coach.writes.find(([kind]) => kind === 'user.update')[1], { where: { id: 'kidA' }, data: { clubId: null } });
    await assert.rejects(actions('kidA').clubs.removeStudentFromClub('kidA'), /Unauthorized/);
});

test('homework goes only to the coach\'s own club', async () => {
    const coach = actions('coachA');
    const homework = { kind: 'PUZZLE_THEME', tag: 'fork', target: 5, dueOn: '2999-01-01' };
    await assert.rejects(coach.assignments.createAssignment({ ...homework, studentId: 'kidB' }), /Unknown student/);
    await coach.assignments.createAssignment({ ...homework, studentId: null });
    const [, created] = coach.writes.find(([kind]) => kind === 'assignment.create');
    assert.equal(created.data.clubId, 'A');
    assert.equal(created.data.studentId, null);
});

test('another club\'s challenges, teams and goals cannot be changed by id', async () => {
    const coach = actions('coachA');
    await coach.goals.deleteChallenge('challengeB');
    assert.deepEqual(coach.writes.find(([kind]) => kind === 'teamChallenge.deleteMany')[1], { where: { id: 'challengeB', clubs: { some: { clubId: { in: ['A'] } }, every: { clubId: { in: ['A'] } } } } });
    await assert.rejects(coach.goals.addTeamBonus('teamB', 5), /Unknown team/);
    await coach.goals.addTeamBonus('teamA', 5);
    await assert.rejects(coach.goals.addClubGoalBonus('goalB', 5), /Unknown goal/);
    await assert.rejects(actions('coachB').goals.addClubGoalBonus('goalA', 5), /Unknown goal/);
});

test('only the site admin creates clubs and appoints coaches, and every coach needs a club', async () => {
    await assert.rejects(actions('coachA').clubs.createClub('New club'), /Unauthorized/);
    await assert.rejects(actions('coachA').clubs.setMembership('loner', { role: 'COACH', clubIds: ['A'] }), /Unauthorized/);
    const admin = actions('owner');
    await assert.rejects(admin.clubs.setMembership('loner', { role: 'COACH', clubIds: [] }), /needs a club/);
    await assert.rejects(admin.clubs.setMembership('loner', { role: 'ADMIN', clubIds: ['A'] }), /Invalid role/);
    await admin.clubs.setMembership('loner', { role: 'COACH', clubIds: ['B'] });
    assert.deepEqual(admin.writes.find(([kind]) => kind === 'user.update')[1], { where: { id: 'loner' }, data: { role: 'COACH', clubId: 'B' } });
    await admin.clubs.createClub('  New   club ');
    assert.equal(admin.writes.find(([kind]) => kind === 'club.create')[1].data.name, 'New club');
});
