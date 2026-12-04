/* eslint-disable @typescript-eslint/no-require-imports -- Exercise query building and the real filter component without a Next server. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { test, afterEach } = require('node:test');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { sourceLoader } = require('./test-support/chessnut.cjs');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/bg/coach/dashboard' });
for (const key of ['window', 'self', 'document', 'navigator', 'HTMLElement', 'HTMLSelectElement', 'Node', 'Event', 'FormData']) {
    Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { render, screen, fireEvent, cleanup, waitFor, within } = require('@testing-library/react');
const { NextIntlClientProvider } = require('next-intl');
const navigation = [];
const dbMock = {};
const cache = new Map();
function loadSource(relative) {
    const file = path.resolve(__dirname, relative);
    if (cache.has(file)) return cache.get(file).exports;
    const mod = new Module(file, module);
    cache.set(file, mod);
    mod.paths = Module._nodeModulePaths(path.dirname(file));
    const original = mod.require.bind(mod);
    mod.require = name => {
        if (name === '@/lib/db') return { prisma: dbMock };
        if (name === '@/i18n/navigation') return {
            Link: ({ href, children, ...props }) => { delete props.scroll; return React.createElement('a', { href, ...props }, children); },
            useRouter: () => ({ push: (url, options) => navigation.push({ url, options }) }),
        };
        if (name.startsWith('@/')) return loadSource(`../src/${name.slice(2)}.ts`);
        if (name.startsWith('./')) return loadSource(path.relative(__dirname, path.resolve(path.dirname(file), `${name}.ts`)));
        return original(name);
    };
    mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, file);
    return mod.exports;
}
const dashboard = loadSource('../src/lib/coachDashboard.ts');
const { dashboardActivityQuery, loadDashboardTeams } = loadSource('../src/lib/coachDashboardData.ts');
const Filters = loadSource('../src/components/CoachDashboardFilters.tsx').default;
const students = [{ id: 'one', name: 'Мелиса' }, { id: 'two', name: 'Martin' }, { id: 'three', name: 'Никола' }];
const teams = [{ id: 'club:1', name: 'Сини', memberIds: ['one', 'two'] }, { id: 'challenge:2', name: 'Червени · Октомври', memberIds: ['three'] }];
afterEach(() => { cleanup(); navigation.length = 0; });

test('untrusted URL values are normalized and page numbers are bounded', () => {
    const defaults = dashboard.parseDashboardFilters({ view: ['activity'], activity: 'bad', result: 'bad', period: 'never', student: ['one'], page: 'Infinity' });
    assert.deepEqual(defaults, { view: 'students', activity: 'all', result: 'all', period: 'all', student: '', team: '', q: '', page: 1 });
    for (const page of ['-3', '1.2', '0', '9007199254740993']) assert.equal(dashboard.parseDashboardFilters({ page }).page, 1);
    assert.equal(dashboard.parseDashboardFilters({ q: `  ${'x'.repeat(200)} ` }).q.length, 100);
    assert.deepEqual(dashboard.dashboardPagination(26, 999), { page: 3, pages: 3, skip: 20, from: 21, to: 26 });
    assert.deepEqual(dashboard.dashboardPagination(0, 10), { page: 1, pages: 1, skip: 0, from: 0, to: 0 });
});

test('student, saved team, challenge team and name filters intersect before pagination', () => {
    const filter = params => dashboard.filterDashboardStudents(students, teams, dashboard.parseDashboardFilters(params)).map(s => s.id);
    assert.deepEqual(filter({ team: 'club:1', q: 'мЕЛ' }), ['one']);
    assert.deepEqual(filter({ team: 'challenge:2' }), ['three']);
    assert.deepEqual(filter({ team: 'club:1', student: 'three' }), []);
    assert.deepEqual(filter({ team: 'deleted' }), []);
    assert.deepEqual(filter({ student: 'missing' }), []);
    assert.deepEqual(filter({ view: 'activity', team: 'club:1', q: 'Vienna Gambit' }), ['one', 'two'], 'activity search belongs in the full-history database query');
});

test('view, pagination and drill-down URLs preserve filters and encode values safely', () => {
    const filters = dashboard.parseDashboardFilters({ view: 'activity', team: 'club:1', student: 'one', q: 'пъзел & мат', activity: 'puzzle', result: 'failed', period: '7', page: '3' });
    const url = new URL(dashboard.dashboardHref(filters, { page: 2 }), 'http://localhost');
    for (const key of ['team', 'student', 'q', 'activity', 'result', 'period']) assert.equal(url.searchParams.get(key), filters[key]);
    assert.equal(url.searchParams.get('page'), '2');
    assert.equal(dashboard.dashboardHref(dashboard.parseDashboardFilters({})), '/coach/dashboard');
});

test('attention includes overdue homework even when activity and backlog are healthy', () => {
    assert.equal(dashboard.needsAttention({ summary: { flags: [] }, homework: [{ overdue: true }] }), true);
    assert.equal(dashboard.needsAttention({ summary: { flags: ['inactive'] }, homework: [] }), true);
    assert.equal(dashboard.needsAttention({ summary: { flags: [] }, homework: [] }), false);
});

test('full-history SQL binds names, membership and dates rather than interpolating search input', () => {
    const q = "%' OR 1=1; --";
    const query = dashboardActivityQuery(dashboard.parseDashboardFilters({ view: 'activity', q, activity: 'puzzle', result: 'failed', period: '7' }), ['one'], 'club', {}, new Date('2026-10-22T12:00:00Z'));
    assert(!query.text.includes(q));
    assert(query.values.includes(q));
    assert(query.values.some(v => v instanceof Date && v.toISOString() === '2026-10-15T12:00:00.000Z'));
    assert(query.text.includes('UNION ALL'));
    assert(query.values.includes('failed'));
    assert(!query.text.includes('LIMIT 100'));
    const empty = dashboardActivityQuery(dashboard.parseDashboardFilters({}), [], 'club');
    assert.equal((empty.text.match(/WHERE FALSE/g) ?? []).length, 6);
});

test('every activity and compatible result is selectable in both locales', () => {
    const { activityKinds, activityPages, activityResults, activityAction, activityPage } = loadSource('../src/lib/studentActivity.ts');
    for (const locale of ['en', 'bg']) {
        const copy = require(`../messages/${locale}.json`).CoachDashboard;
        for (const page of activityPages) assert(copy.pageNames[page], page);
        for (const kind of activityKinds) {
            assert(copy.activityTypes[kind], kind);
            for (const status of activityResults[kind]) {
                assert(copy.activityResults[status], status);
                assert.equal(dashboard.parseDashboardFilters({ activity: kind, result: status }).result, status);
            }
        }
    }
    assert.equal(dashboard.parseDashboardFilters({ activity: 'lichess', result: 'solved' }).result, 'all');
    assert.equal(activityAction('notation', 'notation:write-4').status, 'started');
    assert.equal(activityAction('defense', '10').status, 'started');
    assert.equal(activityPage('/puzzles/%D0%9C%D0%B0%D1%82%201').subject, 'Мат 1');
    assert.deepEqual(activityPage('/race/5734'), { kind: 'race', page: '/race', subject: '' });
});

const activityTestUrl = process.env.STUDENT_ACTIVITY_TEST_DATABASE_URL;
test('the recorder and dashboard combine historical results and new events within the roster', { skip: !activityTestUrl }, async t => {
    const url = new URL(activityTestUrl);
    assert(['localhost', '127.0.0.1'].includes(url.hostname) && url.pathname.endsWith('_test'));
    const prisma = new PrismaClient({ datasources: { db: { url: activityTestUrl } } });
    const [student, outsider, coach] = [randomUUID(), randomUUID(), randomUUID()];
    const [openingId, puzzleId, contest, club] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    t.after(async () => {
        await prisma.puzzle.deleteMany({ where: { id: puzzleId } });
        await prisma.opening.deleteMany({ where: { id: openingId } });
        await prisma.user.deleteMany({ where: { id: { in: [student, outsider, coach] } } });
        await prisma.club.deleteMany({ where: { id: club } });
        await prisma.$disconnect();
    });
    await prisma.user.createMany({ data: [{ id: student, name: 'Melissa' }, { id: outsider }, { id: coach, role: 'COACH' }] });
    await prisma.club.create({ data: { id: club, name: club, joinCode: club } });
    await prisma.clubMembership.create({ data: { userId: student, clubId: club } });
    await prisma.opening.create({ data: { id: openingId, name: 'Vienna Gambit', pgn: '', createdBy: coach } });
    await prisma.puzzle.create({ data: { id: puzzleId, name: puzzleId, fen: '', solution: '', createdBy: coach } });
    await prisma.puzzleAttempt.create({ data: { userId: student, puzzleId, success: true, createdAt: new Date('2020-01-01Z') } });
    await prisma.puzzleAttempt.create({ data: { userId: student, puzzleId, success: false, isReview: true } });
    await prisma.puzzleRace.create({ data: {
        id: contest, code: '1234', mode: 'CONTEST', clubId: club, hostId: coach,
        durationSec: 60, puzzleIds: [], entries: { create: { userId: student } },
    } });
    await prisma.gameRecord.create({ data: { id: 'verified-game', userId: student, playerColor: 'WHITE', source: 'animal', result: 'win' } });
    await prisma.playSession.createMany({ data: [
        { userId: student, kind: 'BOT_GAME', won: true, details: { gameRecordId: 'verified-game' } },
        { userId: student, kind: 'MINIGAME', key: 'endgame:queen', score: 1, won: true },
        { userId: student, kind: 'NOTATION', score: 9 },
        { userId: outsider, kind: 'SOLO_CHESS', score: 1 },
    ] });

    let viewer = { id: student, role: 'STUDENT' };
    const load = sourceLoader({ '@/lib/db': { prisma }, '@/lib/clubAccess': { getViewer: async () => viewer } });
    const { POST } = load('src/app/api/student-activity/route.ts');
    const request = body => POST(new Request('http://localhost/api/student-activity', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }));
    const visit = { id: randomUUID(), path: `/openings/${openingId}`, userId: outsider };
    assert.deepEqual((await Promise.all([request(visit), request(visit)])).map(response => response.status), [204, 204]);
    assert.equal((await request({ id: randomUUID(), action: 'openingComplete', subject: openingId })).status, 204);
    assert.equal((await request({ id: randomUUID(), path: '/watch?token=secret' })).status, 400);
    const progress = await prisma.openingProgress.findFirstOrThrow({ where: { openingId } });
    assert.deepEqual([progress.userId, progress.viewCount, progress.completed], [student, 1, true]);
    viewer = { id: coach, role: 'COACH' };
    assert.equal((await request({ id: randomUUID(), action: 'watch', subject: '' })).status, 204);
    assert.equal(await prisma.studentActivityEvent.count({ where: { userId: coach } }), 0);

    const { loadDashboardActivity } = load('src/lib/coachDashboardData.ts');
    const history = params => loadDashboardActivity(dashboard.parseDashboardFilters(params), [student, outsider], club, { notation: 'Нотация' });
    const all = await history({});
    assert.equal(all.total, 8);
    assert.deepEqual(new Set(all.rows.map(row => row.kind)), new Set(['puzzle', 'puzzleReview', 'bot', 'opening', 'contest', 'endgame', 'notation']));
    assert.equal((await history({ activity: 'bot', result: 'win' })).total, 1);
    assert.equal((await history({ activity: 'puzzle', period: '7' })).total, 0);
    assert.equal((await history({ activity: 'puzzleReview', result: 'failed', period: '7' })).total, 1);
    assert.equal((await history({ q: 'НОТАЦИЯ' })).total, 1);
    assert.equal((await history({ q: 'vienna', activity: 'opening', result: 'viewed' })).total, 1);
    assert.equal((await history({ activity: 'contest', result: 'joined' })).rows[0].reviewId, contest);
    await prisma.playSession.createMany({ data: Array.from({ length: 11 }, () => ({ userId: student, kind: 'NOTATION', score: 5 })) });
    const secondPage = await history({ activity: 'notation', page: '2' });
    assert.equal(secondPage.total, 12);
    assert.equal(secondPage.rows.length, 2);
    assert(secondPage.rows.every(row => row.kind === 'notation'));
});

test('team choices distinguish saved rosters and challenge snapshots and tolerate only a missing optional roster table', async () => {
    const { Prisma } = require('@prisma/client');
    const wheres = [];
    dbMock.clubTeam = { findMany: async ({ where }) => { wheres.push(where); return [{ id: '1', name: 'Blue', members: [{ userId: 'one' }] }]; } };
    dbMock.challengeTeam = { findMany: async ({ where }) => { wheres.push(where); return [{ id: '1', name: 'Blue', members: [{ userId: 'two' }], challenge: { name: 'October Cup' } }]; } };
    assert.deepEqual(await loadDashboardTeams('club-1'), [
        { id: 'club:1', name: 'Blue', memberIds: ['one'] },
        { id: 'challenge:1', name: 'Blue · October Cup', memberIds: ['two'] },
    ]);
    // Only the coach's own club's rosters and challenges are offered.
    assert.deepEqual(wheres, [{ clubs: { some: { clubId: 'club-1' } } }, { challenge: { clubs: { some: { clubId: 'club-1' } } } }]);
    dbMock.clubTeam.findMany = async () => { throw new Prisma.PrismaClientKnownRequestError('missing optional roster', { code: 'P2021', clientVersion: 'test' }); };
    assert.equal((await loadDashboardTeams('club-1')).length, 1);
    dbMock.clubTeam.findMany = async () => { throw new Error('connection failed'); };
    await assert.rejects(loadDashboardTeams('club-1'), /connection failed/);
});

for (const locale of ['en', 'bg']) test(`${locale}: filters navigate immediately, reset pagination and preserve combined selections`, async () => {
    const messages = require(`../messages/${locale}.json`);
    const t = messages.CoachDashboard;
    const filters = dashboard.parseDashboardFilters({ view: 'activity', student: 'one', page: '8', result: 'solved' });
    render(React.createElement(NextIntlClientProvider, { locale, messages, timeZone: 'Europe/Sofia' }, React.createElement(Filters, { filters, students, teams })));
    const form = screen.getByRole('form', { name: t.filters });
    const expand = within(form).getByRole('button', { name: `${t.moreFilters} (2)` });
    assert.equal(expand.getAttribute('aria-expanded'), 'false');
    fireEvent.click(expand);
    assert(within(form).getByRole('option', { name: t.activityTypes.endgame }));
    assert.equal(within(form).getByRole('button', { name: `${t.fewerFilters} (2)` }).getAttribute('aria-expanded'), 'true');
    fireEvent.change(within(form).getByRole('combobox', { name: t.team }), { target: { value: 'club:1' } });
    await waitFor(() => assert.equal(navigation.length, 1));
    let url = new URL(navigation.at(-1).url, 'http://localhost');
    assert.equal(url.searchParams.get('team'), 'club:1');
    assert.equal(url.searchParams.get('student'), 'one');
    assert.equal(url.searchParams.get('page'), null);
    fireEvent.change(within(form).getByRole('combobox', { name: t.activityType }), { target: { value: 'practice' } });
    await waitFor(() => assert.equal(navigation.length, 2));
    url = new URL(navigation.at(-1).url, 'http://localhost');
    assert.equal(url.searchParams.get('activity'), 'practice');
    assert.equal(url.searchParams.get('result'), null, 'changing type clears an incompatible result');
    fireEvent.change(within(form).getByRole('searchbox'), { target: { value: 'Виенски' } });
    fireEvent.submit(form);
    await waitFor(() => assert.equal(navigation.length, 3));
    url = new URL(navigation.at(-1).url, 'http://localhost');
    assert.equal(url.searchParams.get('q'), 'Виенски');
    assert.deepEqual(navigation.at(-1).options, { scroll: false });
    assert.equal(within(form).getByRole('link', { name: t.clearFilters }).getAttribute('href'), '/coach/dashboard?view=activity');
});
