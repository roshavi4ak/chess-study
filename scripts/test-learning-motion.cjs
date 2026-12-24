/* eslint-disable @typescript-eslint/no-require-imports -- Real components with only the server, the board drawing and page links replaced. */
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://localhost/bg/dashboard' });
for (const key of ['window', 'self', 'document', 'navigator', 'HTMLElement', 'Node', 'Event', 'localStorage']) Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { render, screen, fireEvent, waitFor, act, cleanup } = require('@testing-library/react');
const { NextIntlClientProvider } = require('next-intl');
const { Chess } = require('chess.js');
const { sourceLoader } = require('./test-support/chessnut.cjs');

let adventures;
const load = sourceLoader({
    'react-chessboard': { Chessboard: ({ options }) => React.createElement('div', null, ...['b8', 'g8', 'a5'].map(square => React.createElement('button', { key: square, onClick: () => options.onSquareClick({ square }) }, `square ${square}`))) },
    'next/image': ({ src }) => React.createElement('img', { src, alt: '' }),
    '@/i18n/navigation': { Link: ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children) },
    '@/app/actions/play': { getPersonalBests: async () => ({ byKey: {} }), recordPlaySession: async () => undefined },
    '@/lib/recordStudentActivity': { recordStudentActivity() {} },
    './MiniPuzzleGame': () => null, '@/components/MiniPuzzleGame': () => null,
    '@/app/actions/continue': { getNextAdventures: async () => adventures },
    '@/hooks/useActivityChessnut': { useActivityChessnut: () => ({ enabled: false, ready: true, reset() {} }) },
    './ActivityBoardPanel': () => null,
});
const { buildContinuePath, nextAdventures } = load('src/lib/continuePath.ts');
const { BOTS } = load('src/lib/bots.ts');
const { WORLDS } = load('src/lib/miniGames.ts');
const { ENDGAMES } = load('src/lib/endgameTraining.ts');
const { MICRO_LESSONS, lessonIdea, lessonForLevel } = load('src/lib/microLessons.ts');
const effects = load('src/lib/effects.ts');
const { scheduleSound, playSound } = load('src/lib/sounds.ts');
const ContinuePath = load('src/components/ContinuePath.tsx').default;
const MicroLesson = load('src/components/MicroLesson.tsx').default;
const { default: EffectsMenu, EffectsRoot } = load('src/components/EffectsMenu.tsx');
const { Confetti, StarRow } = load('src/components/Celebration.tsx');
const { worldCharacter } = load('src/components/Character.tsx');
const MiniBoardGame = load('src/components/MiniBoardGame.tsx').default;
const WorldPage = load('src/app/[locale]/games/[world]/page.tsx').default;
const messages = Object.fromEntries(['en', 'bg'].map(locale => [locale, require(`../messages/${locale}.json`)]));
const show = (component, locale = 'bg') => render(React.createElement(NextIntlClientProvider, { locale, messages: messages[locale], timeZone: 'Europe/Sofia' }, component));

beforeEach(() => { adventures = { levelId: 'pawn-1', botId: 'sloth', worldId: 'rook', endgames: true }; act(() => effects.setEffects({ sound: true, motion: null, readAloud: false })); });
afterEach(() => { cleanup(); delete window.speechSynthesis; delete globalThis.SpeechSynthesisUtterance; delete window.AudioContext; delete document.documentElement.dataset.motion; });

const mission = (change = {}) => ({
    homework: [], puzzleReview: { target: 0, done: 0 }, review: [], reviewTotal: 0, reviewDone: 0, newLine: null,
    puzzles: { tag: null, target: 3, done: 0 }, ...change,
});
const kinds = path => path.stops.map(stop => stop.kind);

test('the path goes homework, reviews, puzzles, level, game and stops at the first open task', () => {
    const path = buildContinuePath(mission({
        homework: [{ id: 'done', complete: true, dueOn: '2026-12-20' }, { id: 'later', complete: false, dueOn: '2026-12-30' }, { id: 'soon', complete: false, dueOn: '2026-12-24' }],
        puzzleReview: { target: 2, done: 2 },
        reviewTotal: 2, review: [{ practiceId: 'a', practiceName: 'A', lineIds: ['1'], doneIds: ['1'] }, { practiceId: 'b', practiceName: 'B', lineIds: ['2'], doneIds: [] }],
    }), adventures);
    assert.deepEqual(kinds(path), ['homework', 'puzzleReview', 'review', 'puzzles', 'level', 'bot']);
    assert.equal(path.current, 0);
    assert.equal(path.stops[0].id, 'soon', 'the homework due first comes first');
    assert.equal(path.stops[2].practiceId, 'b', 'the opening that still waits');
    assert.deepEqual(path.others.map(stop => stop.kind), ['bot', 'game']);
});

test('after the daily tasks the level is next, and missing data only shortens the path', () => {
    const done = mission({ puzzles: { tag: null, target: 3, done: 3 }, newLine: { practiceId: 'p', practiceName: 'P', done: true } });
    const path = buildContinuePath(done, adventures);
    assert.equal(path.stops[path.current].kind, 'level');
    assert.deepEqual(kinds(buildContinuePath(null, adventures)), ['level', 'bot']);
    assert.deepEqual(kinds(buildContinuePath(mission(), null)), ['puzzles']);
    assert.equal(buildContinuePath(null, null).current, -1);
    const onlyGame = buildContinuePath(null, { ...adventures, levelId: null });
    assert.deepEqual([onlyGame.stops[onlyGame.current].kind, onlyGame.others.map(stop => stop.kind)], ['bot', ['game', 'endgame']]);
});

test('next adventures skip beaten bots, finished worlds and won endgames', () => {
    assert.deepEqual(nextAdventures('pawn-1', {}), { levelId: 'pawn-1', botId: BOTS[0].id, worldId: WORLDS[0].id, endgames: true });
    const best = { [`bot:${BOTS[0].id}`]: 1, [`bot:${BOTS[1].id}`]: 0 };
    for (const level of WORLDS[0].levels) best[`mini:${level.id}`] = 2;
    assert.equal(nextAdventures(null, best).botId, BOTS[1].id);
    assert.equal(nextAdventures(null, best).worldId, WORLDS[1].id);
    for (const bot of BOTS) best[`bot:${bot.id}`] = 1;
    for (const level of WORLDS.flatMap(world => world.levels)) best[`mini:${level.id}`] = 3;
    for (const endgame of ENDGAMES) best[`endgame:${endgame.id}`] = 3;
    assert.deepEqual(nextAdventures(null, best), { levelId: null, botId: null, worldId: null, endgames: false });
});

for (const locale of ['bg', 'en']) test(`${locale}: one big button leads to the next task and the piece hops to it`, async () => {
    show(React.createElement(ContinuePath, { mission: mission({ puzzleReview: { target: 1, done: 1 }, puzzles: { tag: 'fork', target: 3, done: 2 } }) }), locale);
    const button = await screen.findByRole('link', { name: new RegExp(messages[locale].Continue.button) });
    assert.equal(button.getAttribute('href'), '/puzzles/play?tag=fork');
    assert(button.textContent.includes(locale === 'bg' ? 'Реши един пъзел: ' : 'Solve one puzzle: '));
    assert.equal(screen.getByTestId('continue-piece').dataset.at, '0');
    await waitFor(() => assert.equal(screen.getByTestId('continue-piece').dataset.at, '1'), { timeout: 2000 });
    assert.deepEqual(screen.getAllByRole('link').slice(1).map(link => link.getAttribute('href')), ['/play/bots?bot=sloth', '/games/rook']);
    for (const link of screen.getAllByRole('link')) assert(!/Continue\.|Levels\.|Bots\.|MiniGames\./.test(link.textContent), link.textContent);
});

test('every kind of stop has a title and a page that exists', async () => {
    for (const locale of ['bg', 'en']) for (const change of [{ levelId: 'rook-2' }, { levelId: 'king' }, { levelId: null }, { levelId: null, botId: null }, { levelId: null, botId: null, worldId: null }]) {
        adventures = { ...adventures, levelId: 'pawn-1', botId: 'sloth', worldId: 'rook', endgames: true, ...change };
        const view = show(React.createElement(ContinuePath, { mission: null }), locale);
        const button = await screen.findByRole('link', { name: new RegExp(messages[locale].Continue.button) });
        assert(!/(Continue|Levels|Bots|MiniGames)\./.test(button.textContent), button.textContent);
        view.unmount();
    }
    adventures = null;
    const view = show(React.createElement(ContinuePath, { mission: null }));
    await waitFor(() => assert.equal(view.container.textContent, ''));
});

test('lesson drawings are true on the board and never point at an unfound piece', () => {
    for (const [id, lesson] of Object.entries(MICRO_LESSONS)) {
        const example = new Chess(lesson.fen); example.move({ from: lesson.move.slice(0, 2), to: lesson.move.slice(2, 4) });
        const solved = new Chess(lesson.challenge); solved.move({ from: lesson.answer.slice(0, 2), to: lesson.answer.slice(2, 4) });
        for (const phase of ['intro', 'challenge']) assert.deepEqual(lessonIdea(id, phase).lines, [], `${id}: ${phase} shows no answer`);
        assert.deepEqual(lessonIdea(id, 'example', []).lines, [], `${id}: nothing before the first find`);
        for (const [game, idea] of [[example, lessonIdea(id, 'example', lesson.targets)], [solved, lessonIdea(id, 'solved', [], solved.fen())]]) for (const line of idea.lines) {
            const piece = game.get(line.from);
            assert(piece, `${id}: ${line.from} holds a piece`);
            assert(line.kind === 'chain' && line.from === 'd7' ? game.get(line.to).type === 'k' : game.attackers(line.to, piece.color).includes(line.from), `${id}: ${line.from} attacks ${line.to}`);
        }
        if (['fork', 'discoveredAttack'].includes(id)) assert.equal(lessonIdea(id, 'solved', [], solved.fen()).lines.length, 2);
    }
    assert.equal(lessonForLevel('rook-2'), 'discoveredAttack');
});

test('the discovered attack door opens after the move and each found piece gets its beam', () => {
    show(React.createElement(MicroLesson, { lessonId: 'discoveredAttack', onPractice() {} }));
    const door = () => document.querySelector('[data-idea="door"]').dataset.open;
    assert.equal(door(), 'false');
    fireEvent.click(screen.getByRole('button', { name: messages.bg.MicroLessons.showExample }));
    assert.equal(door(), 'true');
    fireEvent.click(screen.getByRole('button', { name: 'square a5' }));
    assert.equal(document.querySelectorAll('[data-idea="attack"]').length, 0);
    fireEvent.click(screen.getByRole('button', { name: 'square b8' }));
    assert.equal(document.querySelectorAll('[data-idea="attack"]').length, 1);
    fireEvent.click(screen.getByRole('button', { name: 'square g8' }));
    assert.equal(document.querySelectorAll('[data-idea="attack"]').length, 2);
});

test('lessons read themselves aloud only when the child asked for it and the device has the voice', () => {
    const spoken = [];
    globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    let voices = [{ lang: 'bg-BG' }];
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => voices, speak: speech => spoken.push(speech.text), cancel() {}, addEventListener() {}, removeEventListener() {} } });
    const lesson = () => show(React.createElement(MicroLesson, { lessonId: 'fork', onPractice() {} }));
    let view = lesson();
    assert.deepEqual(spoken, []);
    fireEvent.click(screen.getByRole('button', { name: messages.bg.MicroLessons.listen }));
    assert.deepEqual(spoken, [messages.bg.MicroLessons.fork.intro]);
    view.unmount(); spoken.length = 0;
    act(() => effects.setEffects({ readAloud: true }));
    view = lesson();
    assert.deepEqual(spoken, [messages.bg.MicroLessons.fork.intro]);
    fireEvent.click(screen.getByRole('button', { name: messages.bg.MicroLessons.showExample }));
    assert.equal(spoken.at(-1), messages.bg.MicroLessons.fork.example);
    view.unmount(); spoken.length = 0; voices = [{ lang: 'en-US' }];
    lesson();
    assert.deepEqual(spoken, []);
    assert(screen.getByText(messages.bg.MicroLessons.voiceUnavailable));
});

test('the menu turns sounds and movement off, and the choice is remembered', () => {
    let started = 0;
    const node = () => ({ connect: next => next, gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, frequency: {}, Q: {}, start() { started++; }, stop() {} });
    window.AudioContext = class { constructor() { Object.assign(this, { state: 'running', currentTime: 0, sampleRate: 8000, destination: {} }); } createOscillator() { return node(); } createGain() { return node(); } createBiquadFilter() { return node(); } createBufferSource() { return node(); } createBuffer(_c, length) { return { getChannelData: () => new Float32Array(length) }; } };
    playSound('star');
    assert(started > 0);
    show(React.createElement(React.Fragment, null, React.createElement(EffectsRoot), React.createElement(EffectsMenu), React.createElement(Confetti)));
    assert(screen.getByTestId('confetti'));
    fireEvent.click(screen.getByRole('button', { name: messages.bg.Effects.title }));
    fireEvent.click(screen.getByRole('checkbox', { name: messages.bg.Effects.sound }));
    started = 0; playSound('star');
    assert.equal(started, 0);
    fireEvent.click(screen.getByRole('checkbox', { name: messages.bg.Effects.motion }));
    assert.equal(document.documentElement.dataset.motion, 'off');
    assert.equal(screen.queryByTestId('confetti'), null, 'no confetti without movement');
    assert.deepEqual(JSON.parse(window.localStorage.getItem('chess-study:effects')), { sound: false, motion: false, readAloud: false });
    fireEvent.keyDown(screen.getByRole('checkbox', { name: messages.bg.Effects.sound }), { key: 'Escape' });
    assert.equal(screen.getByRole('button', { name: messages.bg.Effects.title }).getAttribute('aria-expanded'), 'false');
    for (const name of ['move', 'capture', 'tryAgain', 'star', 'card', 'hop', 'success', 'celebrate']) scheduleSound(new window.AudioContext(), name);
});

for (const locale of ['bg', 'en']) test(`${locale}: every mini-game world is presented by its own character`, async () => {
    const speakers = { rook: 'rook', bishop: 'bishop', queen: 'queen', king: 'king', knight: 'knight', pawn: 'pawn', capture: 'lion', mate: 'lion' };
    assert.deepEqual(WORLDS.map(world => world.id).sort(), Object.keys(speakers).sort());
    for (const [world, speaker] of Object.entries(speakers)) {
        assert.equal(worldCharacter(world), speaker);
        const params = Promise.resolve({ world });
        let view;
        await act(async () => { view = show(React.createElement(React.Suspense, { fallback: null }, React.createElement(WorldPage, { params })), locale); await params; });
        const story = await screen.findByText(messages[locale].MiniGames[`${world}Story`]);
        assert.equal(story.closest('main').querySelector('[data-character]').dataset.character, speaker, world);
        view.unmount();
    }
});

test('a caught piece speaks for itself, also on Capture Island', async () => {
    const level = WORLDS.find(world => world.id === 'pawn').levels[3];
    for (const [piece, speaker] of [['P', 'pawn'], ['N', 'knight']]) {
        // One legal step for either piece, onto a square the black pawn guards.
        const trap = { ...level, id: `trap-${piece}`, piece, start: piece === 'P' ? 'a4' : 'b3', goal: 'star', star: 'h8', friendlyPawns: [], targets: [{ square: 'b6', piece: 'P' }] };
        const view = show(React.createElement(MiniBoardGame, { level: trap, onComplete() {} }));
        fireEvent.click(screen.getByRole('button', { name: 'square a5' }));
        await screen.findByText(messages.bg.MiniGames.caught, {}, { timeout: 3000 });
        assert.equal(view.container.querySelector('[data-mood="comfort"]').dataset.character, speaker);
        view.unmount();
    }
});

test('stars show how many were earned', () => {
    show(React.createElement(StarRow, { earned: 2 }));
    assert.equal(screen.getByRole('img', { name: '2/3' }).querySelectorAll('.fx-star').length, 2);
});
