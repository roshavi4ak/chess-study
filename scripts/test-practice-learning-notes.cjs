/* eslint-disable @typescript-eslint/no-require-imports -- Exercise the mounted practice UI with Node. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const { afterEach, test } = require('node:test');
const { JSDOM } = require('jsdom');
const { Chess } = require('chess.js');
const React = require('react');
const ts = require('typescript');

const dom = new JSDOM('<!doctype html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
const { cleanup, fireEvent, render, screen } = require('@testing-library/react');
const { NextIntlClientProvider } = require('next-intl');
const messages = require('../messages/bg.json');

function loadSource(relative, overrides = {}) {
    const filename = path.resolve(__dirname, relative);
    const mod = new Module(filename, module);
    mod.paths = Module._nodeModulePaths(path.dirname(filename));
    const original = mod.require.bind(mod);
    mod.require = name => Object.hasOwn(overrides, name) ? overrides[name] : original(name);
    mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    }).outputText, filename);
    return mod.exports;
}

const PracticeSession = loadSource('../src/components/PracticeSession.tsx', {
    'react-chessboard': { Chessboard: () => null },
    '@/app/actions/progress': { saveLineProgress: async () => undefined },
    '@/hooks/useLegalMoves': {
        useLegalMoves: ({ onMove }) => ({
            onSquareClick: () => undefined,
            setOptionSquares: () => undefined,
            cancelPromotion: () => undefined,
            onPieceDrop: onMove,
        }),
    },
    '@/lib/practiceHints': loadSource('../src/lib/practiceHints.ts'),
    '@/lib/practiceLines': loadSource('../src/lib/practiceLines.ts', {
        './reviewSchedule': loadSource('../src/lib/reviewSchedule.ts'),
    }),
    '@/components/LichessAnalysisLink': { default: () => null },
    '@/components/PromotionPicker': { default: () => null },
    '@/components/WhyQuestionCard': { default: () => null },
    '@/components/ChessnutBoardPanel': { default: () => null },
    '@/hooks/useChessnutBoard': { useChessnutBoard: () => ({ enabled: false }) },
    '@/i18n/navigation': { Link: () => null },
}).default;

function mount(playerColor, tree, initialProgress = []) {
    render(React.createElement(NextIntlClientProvider, {
        locale: 'bg', messages, timeZone: 'Europe/Sofia',
    }, React.createElement(PracticeSession, {
        practice: { id: 'test', name: 'Учебен дебют', description: null, playerColor, creatorName: null, tree },
        initialProgress,
    })));
}

function node(board, san, notes, children = []) {
    const move = san ? board.move(san).lan : null;
    return { id: san || 'root', fen: board.fen(), notes, move, children, lineNumber: children.length ? null : 1 };
}

function nimzoOpening() {
    const board = new Chess();
    const root = node(board, null, null);
    const blackTurn = node(board, 'd4', 'Развийте коня и попречете на белите веднага да заемат e4 с пешка.');
    const leaf = node(board, 'Nf6', 'Бележка за края на варианта.');
    root.children = [blackTurn];
    blackTurn.children = [leaf];
    leaf.lineNumber = 2;
    return { root, leaf };
}

afterEach(cleanup);

test('the first automatic Bulgarian note for Black contains the saved reply', () => {
    const { root } = nimzoOpening();
    mount('BLACK', root);
    assert.equal(screen.getByRole('checkbox', { name: messages.Practice.showCoachHints }).checked, false);
    const note = screen.getByText(/^💡 Изиграйте Nf6\./);
    assert(note.textContent.includes(root.children[0].notes));
    assert(!screen.queryByText(/Бележка за края/));
});

test('the starting note for White lists the legal practice choices even without prose', () => {
    const root = node(new Chess(), null, null, [node(new Chess(), 'd4', null), node(new Chess(), 'c4', null)]);
    mount('WHITE', root);
    assert(screen.getByText('💡 Изиграйте d4 / c4.'));
});

test('an already seen line keeps move hints behind the coach toggle', () => {
    const { root, leaf } = nimzoOpening();
    mount('BLACK', root, [{ nodeId: leaf.id, status: 'COMPLETED', attempts: 1, perfectCount: 0 }]);
    assert(!screen.queryByText(/Изиграйте Nf6/));
    fireEvent.click(screen.getByRole('checkbox', { name: messages.Practice.showCoachHints }));
    assert(screen.getByText(/^Изиграйте Nf6\./));
});
