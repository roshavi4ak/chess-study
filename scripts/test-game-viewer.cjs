/* eslint-disable @typescript-eslint/no-require-imports -- Run regression checks directly with Node. */
// Watch game: PGN/FEN input parsing for the coach's game viewer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { test } = require('node:test');
const ts = require('typescript');

function loadSource(relative) {
    const file = path.resolve(__dirname, relative), mod = new Module(file, module);
    mod.paths = Module._nodeModulePaths(path.dirname(file));
    mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, file);
    return mod.exports;
}
const viewer = loadSource('../src/lib/gameViewer.ts');
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('empty and garbage input are rejected', () => {
    assert.deepEqual(viewer.parseGameInput('   '), { ok: false, reason: 'empty' });
    assert.deepEqual(viewer.parseGameInput('hello world'), { ok: false, reason: 'invalid' });
    assert.deepEqual(viewer.parseGameInput('1. e4 e5 2. Ke3 Qh4'), { ok: false, reason: 'invalid' });
});

test('a FEN loads as a single position, and a board-only FEN is completed', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const full = viewer.parseGameInput(fen);
    assert.equal(full.ok, true);
    assert.equal(full.game.startFen, fen);
    assert.equal(full.game.moves.length, 0);
    const boardOnly = viewer.parseGameInput('8/8/8/4k3/8/8/4K3/4Q3');
    assert.equal(boardOnly.game.startFen, '8/8/8/4k3/8/8/4K3/4Q3 w - - 0 1');
    assert.equal(viewer.parseGameInput('8/8/8/8/8/8/8/8').ok, false, 'a board without kings is not a position');
});

test('a Lichess PGN keeps headers, moves and comments without clock tags', () => {
    const pgn = `[Event "Club training"]
[Site "https://lichess.org/abcd1234"]
[White "Ana"]
[Black "Boris"]
[Result "1-0"]
[WhiteElo "1500"]
[BlackElo "?"]

1. e4 { [%clk 0:05:00] } 1... e5 { [%clk 0:05:00] Solid. } 2. Bc4 Nc6 3. Qh5 Nf6?? 4. Qxf7# 1-0`;
    const result = viewer.parseGameInput(pgn);
    assert.equal(result.ok, true);
    const { game } = result;
    assert.equal(game.startFen, START);
    assert.deepEqual(game.moves.map(move => move.san), ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']);
    assert.deepEqual(game.moves.map(move => move.moveNumber), [1, 1, 2, 2, 3, 3, 4]);
    assert.equal(game.headers.White, 'Ana');
    assert.equal(game.headers.BlackElo, undefined, 'unknown "?" headers are dropped');
    assert.equal(game.moves[0].comment, undefined, 'a clock-only comment disappears');
    assert.equal(game.moves[1].comment, 'Solid.');
    assert.deepEqual([game.moves[6].from, game.moves[6].to], ['h5', 'f7']);
    assert.equal(viewer.fenAtPly(game, 0), START);
    assert.equal(viewer.fenAtPly(game, 7), game.moves[6].fen);
    assert.equal(viewer.fenAtPly(game, 99), game.moves[6].fen);
});

test('bare movetext, variations and a custom start position are handled', () => {
    const bare = viewer.parseGameInput('1. d4 d5 (1... Nf6 2. c4) 2. c4 *');
    assert.deepEqual(Object.keys(bare.game.headers).filter(key => key !== 'Result'), [], 'placeholder roster tags such as Date "????.??.??" are dropped');
    assert.deepEqual(bare.game.moves.map(move => move.san), ['d4', 'd5', 'c4'], 'only the main line is shown');

    const fromFen = viewer.parseGameInput(`[SetUp "1"]
[FEN "4k3/8/8/8/8/8/4P3/4K3 b - - 0 40"]

40... Kd7 41. e4 *`);
    assert.equal(fromFen.game.startFen, '4k3/8/8/8/8/8/4P3/4K3 b - - 0 40');
    assert.deepEqual(fromFen.game.moves.map(move => [move.moveNumber, move.color, move.san]), [[40, 'b', 'Kd7'], [41, 'w', 'e4']]);
});

test('only the first game of a multi-game PGN file is loaded', () => {
    const file = `[Event "One"]\n[White "A"]\n\n1. e4 e5 1/2-1/2\n\n[Event "Two"]\n[White "B"]\n\n1. d4 d5 1/2-1/2\n`;
    const result = viewer.parseGameInput(file);
    assert.equal(result.game.headers.Event, 'One');
    assert.deepEqual(result.game.moves.map(move => move.san), ['e4', 'e5']);
});
