/* eslint-disable @typescript-eslint/no-require-imports -- Exercise real membership forms with mocked server actions. */
const assert = require('node:assert/strict');
const { test, afterEach } = require('node:test');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<html><body></body></html>', { url: 'http://localhost/bg/admin/clubs' });
for (const key of ['window', 'self', 'document', 'navigator', 'HTMLElement', 'Node', 'Event', 'FormData']) Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { render, screen, fireEvent, cleanup, waitFor, within } = require('@testing-library/react');
const { NextIntlClientProvider } = require('next-intl');
const { sourceLoader } = require('./test-support/chessnut.cjs');
const messages = Object.fromEntries(['en', 'bg'].map(locale => [locale, require(`../messages/${locale}.json`)]));
afterEach(cleanup);
const clubs = [{ id: 'A', name: 'Club A', joinCode: 'AAAAAAAA', studentCount: 1, coaches: [] }, { id: 'B', name: 'Club B', joinCode: 'BBBBBBBB', studentCount: 0, coaches: [] }];
const localized = (child, locale) => React.createElement(NextIntlClientProvider, { locale, messages: messages[locale], timeZone: 'Europe/Sofia' }, child);

test('admin club search and ordering leave the full list available for account filters', () => {
    const load = sourceLoader({ '@/app/actions/clubs': {}, 'next-auth/react': { useSession: () => ({}) }, 'next/navigation': { useRouter: () => ({}) } });
    const Admin = load('src/components/ClubAdmin.tsx').default;
    const labels = messages.bg.Clubs;
    render(localized(React.createElement(Admin, { overview: {
        query: '', role: '', club: '', sort: 'coaches-first', clubs, users: [],
    } }), 'bg'));
    const clubSection = screen.getByRole('heading', { name: labels.clubsTitle }).closest('section');
    const options = within(clubSection);
    const sort = options.getByRole('combobox', { name: labels.sortClubs });
    const search = options.getByRole('searchbox', { name: labels.searchClubs });
    const names = () => options.getAllByRole('listitem').map(row => row.querySelector('p').firstChild.textContent);

    fireEvent.change(sort, { target: { value: 'name-desc' } });
    assert.deepEqual(names(), ['Club B', 'Club A']);
    fireEvent.change(sort, { target: { value: 'students-desc' } });
    assert.deepEqual(names(), ['Club A', 'Club B']);
    fireEvent.change(search, { target: { value: ' bbbb ' } });
    assert.deepEqual(names(), ['Club B']);

    const clubFilter = screen.getByRole('combobox', { name: labels.filterByClub });
    assert(within(clubFilter).getByRole('option', { name: 'Club A' }));
    fireEvent.change(search, { target: { value: 'missing club' } });
    assert(options.getByText(labels.noMatchingClubs));
});

test('admin account filters reach the database together before the result limit', async () => {
    const queries = [];
    const load = sourceLoader({
        '@/lib/db': { prisma: {
            club: { findMany: async () => clubs.map(club => ({ ...club, memberships: [], _count: { memberships: club.studentCount } })) },
            user: { findMany: async query => { queries.push(query); return []; } },
        } },
        '@/lib/clubAccess': { requireSiteAdmin: async () => {}, getViewer: async () => ({}), isSiteAdmin: () => true },
        'next-intl/server': { getTranslations: async (section) => key => messages.en[section][key] },
        '@/i18n/navigation': { Link: props => React.createElement('a', props) },
        'next-auth/react': { useSession: () => ({}) },
        'next/navigation': { useRouter: () => ({}) },
        'next/cache': { revalidatePath() {} },
    });
    const page = load('src/app/[locale]/admin/clubs/page.tsx').default;
    const show = async params => localized(await page({ searchParams: Promise.resolve(params) }), 'en');
    const { rerender } = render(await show({}));
    const labels = messages.en.Clubs;
    const search = screen.getByRole('searchbox', { name: labels.search });
    fireEvent.change(search, { target: { value: ' Alex ' } });
    fireEvent.change(screen.getByRole('combobox', { name: labels.filterByRole }), { target: { value: 'STUDENT' } });
    fireEvent.change(screen.getByRole('combobox', { name: labels.filterByClub }), { target: { value: 'B' } });
    fireEvent.change(screen.getByRole('combobox', { name: labels.sortAccounts }), { target: { value: 'name-desc' } });
    assert.equal(search.form.method, 'get');

    const params = Object.fromEntries(new FormData(search.form));
    rerender(await show(params));
    assert.deepEqual(queries.at(-1).where, {
        OR: [{ name: { contains: 'Alex', mode: 'insensitive' } }, { lichessId: { contains: 'alex' } }],
        role: 'STUDENT',
        memberships: { some: { clubId: 'B' } },
    });
    assert.deepEqual(queries.at(-1).orderBy, [{ name: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }]);
    assert.equal(queries.at(-1).take, 100);
    await show({ club: 'none' });
    assert.deepEqual(queries.slice(-2).map(query => query.where), [
        { role: 'COACH', memberships: { none: {} } },
        { role: { not: 'COACH' }, memberships: { none: {} } },
    ]);
    await show({ role: ['STUDENT', 'COACH'], club: 'unknown', sort: 'invalid' });
    assert.deepEqual(queries.slice(-2).map(query => query.where), [{ role: 'COACH' }, { role: { not: 'COACH' } }]);
    await show({ role: 'PARENT', club: 'system-parents' });
    assert.deepEqual(queries.at(-1).where, { role: 'PARENT', memberships: { some: { clubId: 'system-parents' } } });
});

for (const locale of ['en', 'bg']) {
    test(`${locale}: admin can save an existing account as a parent without selecting a school club`, async () => {
        const writes = [];
        const load = sourceLoader({ '@/app/actions/clubs': { setMembership: async (...args) => writes.push(args) }, 'next-auth/react': { useSession: () => ({ update: async () => {} }) }, 'next/navigation': { useRouter: () => ({ refresh() {} }) } });
        const Admin = load('src/components/ClubAdmin.tsx').default;
        const labels = messages[locale].Clubs;
        render(localized(React.createElement(Admin, { overview: {
            query: '', clubs, users: [{ id: 'existing', name: 'Existing Account', role: 'STUDENT', clubIds: ['A'] }],
        } }), locale));
        const role = screen.getByRole('combobox', { name: labels.role });
        fireEvent.change(role, { target: { value: 'PARENT' } });
        const form = within(role.closest('form'));
        assert(form.getByText(labels.parentsClub));
        assert.equal(form.queryAllByRole('checkbox').length, 0);
        fireEvent.click(form.getByRole('button', { name: labels.save }));
        await waitFor(() => assert.deepEqual(writes, [['existing', { role: 'PARENT', clubIds: [] }]]));
    });
    test(`${locale}: admin adds a second club with checkboxes without removing the first`, async () => {
        const writes = [];
        const load = sourceLoader({ '@/app/actions/clubs': { setMembership: async (...args) => writes.push(args) }, 'next-auth/react': { useSession: () => ({ update: async () => {} }) }, 'next/navigation': { useRouter: () => ({ refresh() {} }) } });
        const Admin = load('src/components/ClubAdmin.tsx').default;
        render(localized(React.createElement(Admin, { overview: { query: '', clubs, users: [{ id: 'shared', name: 'Shared Student', role: 'STUDENT', clubIds: ['A'] }] } }), locale));
        const checkboxA = screen.getByRole('checkbox', { name: 'Club A' });
        const checkboxB = screen.getByRole('checkbox', { name: 'Club B' });
        assert(checkboxA.checked); assert(!checkboxB.checked);
        fireEvent.click(checkboxB);
        const form = checkboxB.closest('form');
        fireEvent.submit(form);
        await waitFor(() => assert.equal(writes.length, 1));
        assert.deepEqual(writes[0], ['shared', { role: 'STUDENT', clubIds: ['A', 'B'] }]);
        assert(checkboxA.checked && checkboxB.checked);
    });
    test(`${locale}: the switcher refreshes the session and leaves a child-specific coach URL`, async () => {
        const calls = [];
        const load = sourceLoader({
            '@/app/actions/clubs': { switchActiveClub: async id => calls.push(['switch', id]) },
            'next-auth/react': { useSession: () => ({ data: { user: { clubId: 'A', clubs } }, update: async () => calls.push(['session']) }) },
            '@/i18n/navigation': { usePathname: () => '/coach/students/shared', useRouter: () => ({ replace: path => calls.push(['replace', path]), refresh: () => calls.push(['refresh']) }) },
        });
        const Switcher = load('src/components/ClubSwitcher.tsx').default;
        render(localized(React.createElement(Switcher), locale));
        fireEvent.change(screen.getByRole('combobox', { name: messages[locale].Clubs.activeClub }), { target: { value: 'B' } });
        await waitFor(() => assert.equal(calls.length, 4));
        assert.deepEqual(calls, [['switch', 'B'], ['session'], ['replace', '/coach/dashboard'], ['refresh']]);
    });
    test(`${locale}: an unassigned coach cannot be saved without a club`, () => {
        const load = sourceLoader({ '@/app/actions/clubs': {}, 'next-auth/react': { useSession: () => ({ update: async () => {} }) }, 'next/navigation': { useRouter: () => ({ refresh() {} }) } });
        const Admin = load('src/components/ClubAdmin.tsx').default;
        render(localized(React.createElement(Admin, { overview: { query: '', clubs, users: [{ id: 'coach', name: 'Coach', role: 'COACH', clubIds: [] }] } }), locale));
        const form = screen.getByRole('combobox', { name: messages[locale].Clubs.role }).closest('form');
        assert(within(form).getByRole('button', { name: messages[locale].Clubs.save }).disabled);
        fireEvent.click(within(form).getByRole('checkbox', { name: 'Club A' }));
        assert(!within(form).getByRole('button', { name: messages[locale].Clubs.save }).disabled);
    });
}
