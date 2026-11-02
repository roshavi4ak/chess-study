/* eslint-disable @typescript-eslint/no-require-imports -- Exercise real membership forms with mocked server actions. */
const assert = require('node:assert/strict');
const { test, afterEach } = require('node:test');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<html><body></body></html>', { url: 'http://localhost/bg/admin/clubs' });
for (const key of ['window', 'self', 'document', 'navigator', 'HTMLElement', 'Node', 'Event']) Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { render, screen, fireEvent, cleanup, waitFor, within } = require('@testing-library/react');
const { NextIntlClientProvider } = require('next-intl');
const { sourceLoader } = require('./test-support/chessnut.cjs');
const messages = Object.fromEntries(['en', 'bg'].map(locale => [locale, require(`../messages/${locale}.json`)]));
afterEach(cleanup);
const clubs = [{ id: 'A', name: 'Club A', joinCode: 'AAAAAAAA', studentCount: 1, coaches: [] }, { id: 'B', name: 'Club B', joinCode: 'BBBBBBBB', studentCount: 0, coaches: [] }];
const localized = (child, locale) => React.createElement(NextIntlClientProvider, { locale, messages: messages[locale], timeZone: 'Europe/Sofia' }, child);
for (const locale of ['en', 'bg']) {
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
