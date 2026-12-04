/* eslint-disable @typescript-eslint/no-require-imports -- Run regression checks directly with Node. */
// Rules of the coach-hosted puzzle contest: settings limits, clean solves, tries, tie-breaks and shared places.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { test } = require('node:test');

function loadSource(relativePath) {
    const filename = path.resolve(__dirname, relativePath);
    const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
    }).outputText;
    const mod = new Module(filename, module);
    mod.paths = Module._nodeModulePaths(path.dirname(filename));
    mod._compile(output, filename);
    return mod.exports;
}

const contest = loadSource('../src/lib/puzzleContest.ts');
const racer = (name, clean, solved, tries, lastCleanMs) => ({ name, clean, solved, tries, lastCleanMs });

test('settings are clamped, sorted and cleaned', () => {
    const settings = contest.normalizeContestSettings({ minRating: 1500, maxRating: 100, tags: ['fork', 'fork', 'bad tag;', 'pin'], count: 100, minutes: 0, tiebreak: 'x' });
    assert.deepEqual(settings, { minRating: 400, maxRating: 1500, tags: ['fork', 'pin'], count: 40, minutes: 1, tiebreak: 'TIME' });
    assert.equal(contest.normalizeContestSettings({ ...settings, tiebreak: 'TRIES' }).tiebreak, 'TRIES');
    assert.throws(() => contest.normalizeContestSettings({ ...settings, count: Number.NaN }));
});

test('only puzzles solved without a wrong move are clean; tries = wrong moves + the solve', () => {
    assert.equal(contest.isClean({ mistakes: 0, solved: true }), true);
    assert.equal(contest.isClean({ mistakes: 1, solved: true }), false);
    assert.equal(contest.isClean({ mistakes: 0, solved: false }), false);
    assert.equal(contest.puzzleTries({ mistakes: 2, solved: true }), 3);
    assert.equal(contest.puzzleTries({ mistakes: 2, solved: false }), 2);
    assert.equal(contest.puzzleTries({ mistakes: 0, solved: false }), 0);
});

test('more clean solves always win', () => {
    const ranked = contest.rankContestants([racer('A', 5, 9, 20, 1000), racer('B', 6, 6, 6, 900000)], 'TIME');
    assert.deepEqual(ranked.map(r => r.name), ['B', 'A']);
});

test('time tie-break: earlier last clean solve wins, then fewer tries', () => {
    const ranked = contest.rankContestants([racer('A', 5, 5, 8, 300000), racer('B', 5, 5, 5, 200000), racer('C', 5, 5, 6, 200000)], 'TIME');
    assert.deepEqual(ranked.map(r => r.name), ['B', 'C', 'A']);
});

test('tries tie-break: fewer tries win, then earlier time', () => {
    const ranked = contest.rankContestants([racer('A', 5, 5, 5, 300000), racer('B', 5, 7, 9, 100000), racer('C', 5, 5, 5, 200000)], 'TRIES');
    assert.deepEqual(ranked.map(r => r.name), ['C', 'A', 'B']);
});

test('children the rules cannot separate share a place', () => {
    const ranked = contest.rankContestants([racer('A', 3, 3, 3, 1000), racer('B', 3, 3, 3, 1000), racer('C', 2, 2, 2, 500), racer('D', 0, 0, 0, null), racer('E', 0, 0, 0, null)], 'TIME');
    assert.deepEqual(contest.contestPlaces(ranked, 'TIME'), [1, 1, 3, 4, 4]);
    const solvedOnly = contest.rankContestants([racer('A', 0, 2, 5, null), racer('B', 0, 1, 1, null)], 'TRIES');
    assert.deepEqual(solvedOnly.map(r => r.name), ['A', 'B'], 'with no clean solves, more solves rank higher');
});

test('next open puzzle skips solved ones and wraps round', () => {
    const states = [{ solved: true }, { solved: false }, { solved: true }, { solved: false }].map(s => ({ mistakes: 0, ...s }));
    assert.equal(contest.nextOpenPuzzle(states, 1), 3);
    assert.equal(contest.nextOpenPuzzle(states, 3), 1);
    assert.equal(contest.nextOpenPuzzle(states.map(s => ({ ...s, solved: true })), 0), null);
});

test('durations are shown as minutes and seconds', () => {
    assert.equal(contest.formatDuration(null), '—');
    assert.equal(contest.formatDuration(65000), '1:05');
    assert.equal(contest.formatDuration(1199400), '19:59');
});
