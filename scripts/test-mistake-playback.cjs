/* eslint-disable @typescript-eslint/no-require-imports -- Real chess positions and the real puzzle screen; only the board drawing and the engine are replaced. */
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://localhost/bg/puzzles/x' });
for (const key of ['window', 'self', 'document', 'navigator', 'HTMLElement', 'Node', 'Event']) Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { render, screen, fireEvent, waitFor, act, cleanup } = require('@testing-library/react');
const { NextIntlClientProvider } = require('next-intl');
const { Chess } = require('chess.js');
const { sourceLoader } = require('./test-support/chessnut.cjs');

let engine, options;
const PieceSvg = () => React.createElement('svg');
const load = sourceLoader({
    'react-chessboard': {
        Chessboard: props => { options = props.options; return React.createElement('div', { 'data-testid': 'board', 'data-position': props.options.position }); },
        defaultPieces: new Proxy({}, { get: () => PieceSvg }),
    },
    'next/image': ({ src }) => React.createElement('img', { src, alt: '' }),
    '@/i18n/navigation': { Link: ({ children }) => children, useRouter: () => ({ push() {} }) },
    '@/lib/trainingEngine': { trainingAnalysis: async () => engine },
});
const { mistakeStory, hidePiece } = load('src/lib/mistakeStory.ts');
const PuzzleSolver = load('src/components/PuzzleSolver.tsx').default;
const messages = Object.fromEntries(['en', 'bg'].map(locale => [locale, require(`../messages/${locale}.json`)]));
const originalFetch = globalThis.fetch;
beforeEach(() => { engine = null; globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ oldRating: 900, newRating: 890, change: -10, challengePoints: 0 }) }); });
afterEach(() => { cleanup(); globalThis.fetch = originalFetch; });

const QUEEN_FOR_PAWN = '4k3/8/4p3/3p4/8/8/8/3QK3 w - - 0 1';

test('a lost piece names what fell, where, and what the child got for it', () => {
    const story = mistakeStory(QUEEN_FOR_PAWN, 'd1d5', null);
    assert.equal(story.kind, 'lost');
    assert.deepEqual([story.lost, story.gained, story.partial], ['q', 'p', false]);
    assert.deepEqual(story.fallen, { square: 'd5', piece: 'wQ' });
    assert.deepEqual([story.reply.from, story.reply.to], ['e6', 'd5']);
    assert.equal(new Chess(story.reply.fen).get('d5').type, 'p');
    const free = mistakeStory('4k3/8/8/2p5/8/8/8/3QK3 w - - 0 1', 'd1d4', null);
    assert.deepEqual([free.lost, free.gained], ['q', null]);
    const partial = mistakeStory('4k3/8/8/8/1b6/8/1P6/R6K w - - 0 1', 'a1a3', null);
    assert.deepEqual([partial.lost, partial.partial], ['r', true], 'the pawn takes the bishop back');
});

test('en passant drops the pawn on its own square, not on the square the opponent moved to', () => {
    const story = mistakeStory('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1', 'e2e4', null);
    assert.equal(story.kind, 'lost');
    assert.deepEqual(story.fallen, { square: 'e4', piece: 'wP' });
    assert.equal(story.reply.to, 'e3');
});

test('equal trades and calm moves never claim that a piece is lost', () => {
    assert.equal(mistakeStory('3qk3/8/8/8/8/8/8/3QK3 w - - 0 1', 'd1d8', null).kind, 'quiet');
    assert.equal(mistakeStory(new Chess().fen(), 'e2e3', null).kind, 'quiet');
    assert.equal(mistakeStory('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', 'f1f7', null).kind, 'draw');
});

test('being mated tips over the child own king', () => {
    const story = mistakeStory('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g2g4', null);
    assert.equal(story.kind, 'mate');
    assert.deepEqual(story.fallen, { square: 'e1', piece: 'wK' });
    assert.equal(new Chess(story.reply.fen).isCheckmate(), true);
});

test('the computer reply wins over a simple capture, and doubt never becomes a claim', () => {
    assert.equal(mistakeStory(QUEEN_FOR_PAWN, 'd1d5', { move: 'e6d5', matesSoon: false }).kind, 'lost');
    assert.equal(mistakeStory(QUEEN_FOR_PAWN, 'd1d5', { move: 'e8e7', matesSoon: false }).kind, 'better');
    assert.equal(mistakeStory(new Chess().fen(), 'e2e3', { move: 'e7e5', matesSoon: true }).kind, 'danger');
    // Taking the queen looks free, but it allows checkmate on the back rank: without the computer the board says less.
    const trap = 'r5k1/5ppp/8/8/8/8/1R3PPP/3Q2K1 w - - 0 1';
    assert.equal(mistakeStory(trap, 'd1a4', null).kind, 'better');
});

test('a hidden piece leaves the rest of the position alone', () => {
    assert.equal(hidePiece('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1'), '4k3/8/8/8/8/8/8/R6R w KQ - 0 1');
    assert.equal(hidePiece('4k3/8/8/8/8/8/8/4K3 b - - 0 1', 'e8'), '8/8/8/8/8/8/8/4K3 b - - 0 1');
});

const position = () => screen.getByTestId('board').dataset.position;
const setupFen = '4k3/8/3pp3/8/8/8/8/3QK3 b - - 0 1'; // the opponent plays d6d5 first
function show(locale = 'bg') {
    render(React.createElement(NextIntlClientProvider, { locale, messages: messages[locale], timeZone: 'Europe/Sofia' },
        React.createElement(PuzzleSolver, { id: 'p', name: 'p', fen: setupFen, solution: 'd6d5 d1a4 e8e7' })));
}
const drop = (from, to) => act(async () => { options.onPieceDrop({ sourceSquare: from, targetSquare: to }); });

for (const locale of ['bg', 'en']) test(`${locale}: a wrong move plays out, explains itself and gives the board back`, async () => {
    show(locale);
    await waitFor(() => assert.equal(new Chess(position()).get('d5')?.type, 'p'));
    const before = position();
    await drop('d1', 'd5');
    assert.equal(new Chess(position()).get('d5').type, 'q', 'the move stays on the board');
    assert.equal(options.allowDragging, false);
    const expected = locale === 'bg' ? 'Губиш дамата само за една пешка.' : 'You lose the queen for just one pawn.';
    await waitFor(() => assert(screen.getAllByText(expected).length), { timeout: 1500 });
    assert(document.querySelector('.fx-alarm'), 'the guarding piece gets a frame first');
    assert.equal(document.querySelector('.fx-fall-off'), null);
    await waitFor(() => assert(document.querySelector('.fx-fall-off')), { timeout: 1500 });
    assert.equal(new Chess(position()).get('d5').type, 'p', 'then the reply is played');
    assert(!document.body.textContent.includes('Qa4'), 'the right move stays secret');
    assert.equal(screen.queryByText(/-10/), null, 'the rating waits until the end');
    await waitFor(() => assert.equal(position(), before), { timeout: 4000 });
    assert.equal(options.allowDragging, true);
    assert(screen.getByText(expected), 'the reason stays while the child tries again');
    await drop('d1', 'a4');
    assert.equal(screen.queryByText(expected), null);
});

test('one tap skips the replay, and the explanation still arrives', async () => {
    show();
    await waitFor(() => assert.equal(new Chess(position()).get('d5')?.type, 'p'));
    const before = position();
    await drop('d1', 'd5');
    await act(async () => fireEvent.click(screen.getAllByRole('button', { name: messages.bg.Mistake.skip })[0]));
    assert.equal(position(), before);
    assert.equal(options.allowDragging, true);
    await waitFor(() => assert(screen.getByText('Губиш дамата само за една пешка.')));
    assert.equal(document.querySelector('.fx-alarm'), null);
});
