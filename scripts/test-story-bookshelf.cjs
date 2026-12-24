/* eslint-disable @typescript-eslint/no-require-imports -- Real components with only the server, fonts, images and page links replaced. */
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://localhost/bg/fun' });
for (const key of ['window', 'self', 'document', 'navigator', 'HTMLElement', 'Node', 'Event', 'localStorage']) Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { render, screen, fireEvent, cleanup, within } = require('@testing-library/react');
const { NextIntlClientProvider } = require('next-intl');
const { sourceLoader } = require('./test-support/chessnut.cjs');

let server;
const answer = name => async () => { const value = server[name]; if (value instanceof Error) throw value; return value; };
const load = sourceLoader({
    'next/image': ({ src }) => React.createElement('img', { src, alt: '' }),
    'next/font/google': { Balsamiq_Sans: () => ({ className: 'story-font' }) },
    '@/i18n/navigation': { Link: ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children) },
    '@/app/actions/play': { getPersonalBests: answer('bests'), getBotWins: answer('wins') },
    '@/app/actions/mission': { getDailyMission: answer('mission') },
    '@/app/actions/continue': { getNextAdventures: answer('adventures') },
});
const FunPage = load('src/app/[locale]/fun/page.tsx').default;
const { SHELVES, stopArtwork } = load('src/lib/storyShelves.ts');
const { WORLDS } = load('src/lib/miniGames.ts');
const { BOTS } = load('src/lib/bots.ts');
const messages = Object.fromEntries(['en', 'bg'].map(locale => [locale, require(`../messages/${locale}.json`)]));
const onDisk = src => fs.existsSync(path.join(__dirname, '../public', src));
const books = SHELVES.flatMap(shelf => shelf.books);
const mission = change => ({
    homework: [], puzzleReview: { target: 0, done: 0 }, review: [], reviewTotal: 0, reviewDone: 0, newLine: null,
    puzzles: { tag: null, target: 3, done: 0 }, ...change,
});
async function open(locale = 'bg') {
    render(React.createElement(NextIntlClientProvider, { locale, messages: messages[locale], timeZone: 'Europe/Sofia', onError(error) { throw error; } }, React.createElement(FunPage)));
    return within(await screen.findByRole('region', { name: messages[locale].FunHub.yourBook }));
}

beforeEach(() => {
    server = { bests: { streak: 0, coordinates: 0 }, wins: {}, mission: mission(), adventures: { levelId: 'knight-1', botId: 'rabbit', worldId: 'bishop', endgames: true } };
});
afterEach(cleanup);

for (const locale of ['bg', 'en']) test(`every activity stands on one shelf with its own link and picture (${locale})`, async () => {
    await open(locale);
    assert.equal(books.length, 18);
    assert.equal(new Set(books.map(book => book.href)).size, 18);
    for (const shelf of SHELVES) {
        const region = within(screen.getByRole('region', { name: messages[locale].FunHub[`shelf_${shelf.id}`] }));
        assert.deepEqual(region.getAllByRole('link').map(link => link.getAttribute('href')), shelf.books.map(book => book.href));
        for (const book of shelf.books) {
            assert(region.getByText(messages[locale].FunHub[`${book.key}Title`]));
            assert(onDisk(book.art), `${book.art} is missing`);
            const pages = path.join(__dirname, '../src/app/[locale]', book.href, 'page.tsx');
            assert(fs.existsSync(pages), `${book.href} has no page`);
        }
    }
});

test('the open book starts at the next task and turns to another page', async () => {
    const book = await open();
    const next = () => book.getByRole('link', { name: messages.bg.Continue.button }).getAttribute('href');
    assert.equal(next(), '/puzzles/play');
    const tabs = book.getAllByRole('button');
    assert.deepEqual(tabs.map(tab => tab.getAttribute('aria-pressed')), ['true', 'false', 'false']);
    fireEvent.click(book.getByRole('button', { name: /Зайчето Зузи/ }));
    assert.equal(next(), '/play/bots?bot=rabbit');
    assert.match(document.querySelector('section img').src, /bot-rabbit\.webp$/);
    fireEvent.click(book.getByRole('button', { name: /Офицерът Ваньо/ }));
    assert.equal(next(), '/games/bishop');
});

test('homework comes first, and a finished day opens the level', async () => {
    server.mission = mission({ homework: [{ id: 'h', kind: 'PUZZLE_THEME', tag: 'fork', target: 5, done: 0, complete: false, dueOn: '2026-12-30' }] });
    const homework = await open();
    assert.equal(homework.getByRole('link').getAttribute('href'), '/puzzles/play?tag=fork');
    assert.match(document.querySelector('section img').src, /activity-notation\.webp$/);
    cleanup();
    server.mission = mission({ puzzles: { tag: null, target: 3, done: 3 } });
    const book = await open();
    assert(book.getByText(messages.bg.Continue.dayDone, { exact: false }));
    assert.equal(book.getByRole('link').getAttribute('href'), '/levels');
});

test('a visitor and a failed load still get three first stories', async () => {
    for (const nothing of [null, new Error('offline')]) {
        server = { bests: new Error('Unauthorized'), wins: new Error('Unauthorized'), mission: nothing, adventures: nothing };
        const book = await open();
        assert(book.getByText(messages.bg.FunHub.storyStart, { exact: false }));
        assert.equal(book.getAllByRole('button').length, 3);
        assert.equal(book.getByRole('link').getAttribute('href'), '/games');
        assert.equal(screen.queryByText(/Твоят рекорд|Победени животни/), null);
        cleanup();
    }
});

test('records hang on their books as ribbons', async () => {
    server.bests = { streak: 12, coordinates: 7, byKey: { 'tower:1': 31, 'tower:2': 40, 'tower:2:giant': 5 } }; server.wins = { sloth: 2, penguin: 1, koala: 0 };
    await open();
    for (const [title, ribbon] of [['streakTitle', 'Твоят рекорд: 12'], ['coordinatesTitle', 'Твоят рекорд: 7'], ['botsTitle', 'Победени животни: 2 от 8'], ['towerTitle', 'Минати нива: 2 от 6']])
        assert((await screen.findByText(ribbon)).closest('a').textContent.includes(messages.bg.FunHub[title]));
});

test('every kind of next task has a picture that exists', () => {
    const stops = [
        { kind: 'homework', id: 'a' }, { kind: 'puzzleReview' }, { kind: 'review', practiceId: 'p', name: 'Италианска партия' }, { kind: 'newLine', practiceId: 'p', name: 'Нещо ново' },
        ...['fork', 'unknown-theme', null].map(tag => ({ kind: 'puzzles', tag, left: 1 })), { kind: 'level', levelId: 'pawn-1' }, { kind: 'endgame' },
        ...BOTS.map(bot => ({ kind: 'bot', botId: bot.id })), ...WORLDS.map(world => ({ kind: 'game', worldId: world.id })),
    ];
    for (const stop of stops) assert(onDisk(stopArtwork({ ...stop, done: false })), `${JSON.stringify(stop)} has no picture`);
    assert.match(stopArtwork(stops[2]), /opening-italian/);
});
