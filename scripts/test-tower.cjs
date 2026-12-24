/* eslint-disable @typescript-eslint/no-require-imports -- The real rules, texts and screens; only the server, fonts, images and the drawn board are replaced. */
const { test, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://localhost/bg/fun/tower' });
for (const key of ['window', 'self', 'document', 'navigator', 'HTMLElement', 'Node', 'Event', 'localStorage']) Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
dom.window.scrollTo = () => undefined;
const React = require('react');
const { render, screen, fireEvent, cleanup, act } = require('@testing-library/react');
const { NextIntlClientProvider, createTranslator } = require('next-intl');
const { Chess } = require('chess.js');
const { sourceLoader } = require('./test-support/chessnut.cjs');
const { climb } = require('./test-support/tower-student.cjs');
const pool = require('./test-support/tower-puzzles.json');

// ----- What is replaced -----
let server, viewer, db, sounds;
const Board = ({ options }) => React.createElement('div', { 'data-testid': 'board', 'data-side': options.boardOrientation, 'data-letters': String(options.showNotation) },
    ...[...'abcdefgh'].flatMap(file => [1, 2, 3, 4, 5, 6, 7, 8].map(rank => {
        const square = file + rank, piece = options.position[square] ?? null;
        return React.createElement('button', { key: square, 'data-square': square, 'data-piece': piece?.pieceType, onClick: () => options.onSquareClick({ square, piece }) },
            options.squareRenderer({ square, piece, children: null }));
    })));
const prisma = {
    towerClimb: {
        findUnique: async () => db.climb && { state: db.climb }, upsert: args => () => { db.climb = args.update.state; },
        deleteMany: async () => { const count = db.climb ? 1 : 0; db.climb = null; return { count }; },
    },
    playSession: { create: args => () => { db.plays.push(args.data); } },
    $transaction: async steps => {
        if (Array.isArray(steps)) { steps.forEach(step => step()); return; }
        await steps({ towerClimb: prisma.towerClimb, playSession: { create: async args => { db.plays.push(args.data); } } });
    },
};
const boundaries = {
    'next/image': ({ src, className }) => React.createElement('img', { src, className, alt: '' }),
    'next/font/google': { Balsamiq_Sans: () => ({ className: 'story-font' }) },
    'react-chessboard': { Chessboard: Board },
    './tower.module.css': new Proxy({}, { get: (_, name) => name === '__esModule' ? false : String(name) }),
    '@/lib/sounds': { playSound: name => sounds.push(name) },
    '@/lib/recordStudentActivity': { recordStudentActivity: event => server.events.push(event) },
    '@/lib/db': { prisma },
    '@/auth': { auth: async () => viewer && { user: { id: viewer } } },
};
const load = sourceLoader({ ...boundaries, '@/app/actions/tower': {
    loadTower: async (...args) => server.loadTower(...args), getTowerPuzzles: async (...args) => server.getTowerPuzzles(...args),
    saveTower: async save => server.saveTower(save), finishTower: async input => server.finishTower(input),
} });
const rules = load('src/lib/tower.ts');
const { TOWER_OPENINGS, numberedLine } = load('src/lib/towerOpenings.ts');
const { pickTowerPuzzles, kindsOf, TOWER_KINDS } = load('src/lib/towerPuzzles.ts');
const { towerKit, historyRiddles } = load('src/lib/towerKit.ts');
const TowerGame = load('src/components/tower/TowerGame.tsx').default;
const actions = sourceLoader(boundaries)('src/app/actions/tower.ts');
const { activityAction, activityPage } = load('src/lib/studentActivity.ts');
const messages = Object.fromEntries(['en', 'bg'].map(locale => [locale, require(`../messages/${locale}.json`)]));

const morePuzzles = (level, after) => {
    const from = Math.max(after, rules.levelStart(level) - 1), found = pickTowerPuzzles(pool, level, from, 24);
    return found.length ? found : pickTowerPuzzles(pool, level, 1900, 24);
};
const kits = new Map();
const kitOf = level => { if (!kits.has(level)) kits.set(level, towerKit(level)); return { ...kits.get(level), puzzles: morePuzzles(level, 0) }; };
const LEVELS = [0, 1, 2, 3, 4, 5];

beforeEach(() => {
    viewer = 'child'; db = { climb: null, plays: [] }; sounds = [];
    server = {
        events: [], saves: [], finished: [], loads: [], loadTower: async (level, after = 0) => { server.loads.push([level, after]); return { ...kitOf(level), puzzles: morePuzzles(level, after) }; },
        getTowerPuzzles: async (level, after) => morePuzzles(level, after), saveTower: async save => { server.saves.push(save); }, finishTower: async input => { server.finished.push(input); },
    };
});
afterEach(() => { cleanup(); mock.timers.reset(); });

// ----- The rules -----
const seen = { says: new Map(), notes: new Map() };
const collect = state => { seen.says.set(state.say.key, state.say); if (state.task?.note) seen.notes.set(state.task.note.key, state.task.note); };

for (const level of LEVELS) test(`level ${level + 1} can be climbed, and every puzzle is harder than the one before`, () => {
    const beasts = new Set(), kinds = new Set();
    for (const [seed, skill, seconds] of [[1, 1, 3], [2, 1, 6], [3, 0.85, 8]]) {
        const { won, log, state } = climb(rules, kitOf(level), { level, skill, seconds, seed, morePuzzles, onState: collect });
        if (skill === 1) assert(won, `stopped on ${state.screen} after ${log.steps} steps`);
        assert(log.ratings.every(rating => rating >= rules.levelStart(level)), 'a puzzle is too easy');
        // On the last level a fall starts the tower and its puzzles again.
        if (!rules.TOWER_LEVELS[level].restart || !log.falls) {
            assert(log.ratings.every((rating, index) => !index || rating > log.ratings[index - 1]), `${log.ratings}`);
            assert(log.kinds.every((kind, index) => !index || kind !== log.kinds[index - 1]), `the same type twice in a row: ${log.kinds}`);
        }
        for (const save of log.saves) assert.deepEqual(rules.readSave(JSON.parse(JSON.stringify(save))), save);
        log.monsters.forEach(kind => beasts.add(kind)); log.kinds.forEach(kind => kinds.add(kind));
        assert(log.ratings.length < 3 || new Set(log.kinds).size > 1);
    }
    assert(beasts.size >= 3, [...beasts].join());
});

test('a level offers many puzzle types, and mates are the smaller part', () => {
    for (const level of LEVELS) {
        const row = morePuzzles(level, 0);
        assert.equal(row.length, 24);
        assert(new Set(row.map(puzzle => puzzle.kind)).size >= 10, `level ${level + 1}: ${row.map(puzzle => puzzle.kind)}`);
        assert(row.filter(puzzle => puzzle.mate).length <= 12, `level ${level + 1} has ${row.filter(puzzle => puzzle.mate).length} mates`);
        for (const puzzle of row) {
            const game = new Chess(puzzle.fen);
            for (const move of puzzle.moves) game.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
            assert.equal(game.isCheckmate(), puzzle.mate);
            assert.equal(puzzle.moves.length % 2, 0);
        }
    }
    assert.deepEqual(kindsOf(['mate', 'mateIn2', 'fork'], 1200), ['mateIn2']);
    assert.deepEqual(kindsOf(['zugzwang', 'pin'], 500), ['pin']);
    for (const locale of ['en', 'bg']) for (const kind of TOWER_KINDS) assert(messages[locale].PuzzleCategories[kind], `${kind} has no name (${locale})`);
});

const begin = (level = 0, change = {}) => ({ ...rules.newClimb(level, kitOf(level)), ...change });
const run = (state, ...actions_) => actions_.reduce((now, action) => rules.towerReducer(now, action), state);
const settle = state => { let now = state; while (now.next) now = rules.towerReducer(now, now.next.action); return now; };
const solve = state => {
    let now = state;
    while (now.task && !now.task.done) { if (now.next) { now = rules.towerReducer(now, now.next.action); continue; } const { from, to } = rules.solution(now.task); now = rules.towerReducer(now, now.task.type === 'find' ? { type: 'square', square: to } : { type: 'move', from, to }); }
    return now;
};

test('a hit, the weak spot, the resting card and the answer of the monster', () => {
    let state = run(begin(), { type: 'enter', room: 'b1' });
    assert.equal(state.foe.kind, 'talasam');
    state = solve(run(state, { type: 'play', task: 'puzzle' }));
    assert.equal(state.next.action.type, 'hit');
    state = run(state, { type: 'hit' });
    assert.deepEqual([state.foe.hp, state.foe.loss, state.effect], [3, 6, 'hit'], 'puzzles hit the talasam twice as hard');
    state = settle(state);
    assert.equal(state.hearts, 9);
    assert.equal(run(state, { type: 'play', task: 'puzzle' }).say.key, 'sayRests');
    state = settle(solve(run(state, { type: 'play', task: 'find' })));
    assert.deepEqual([state.hearts, state.shield], [9, 2], 'the shield of 4 stops the hit of 2');
    state = settle(solve(run(state, { type: 'play', task: 'solo' })));
    assert.equal(state.screen, 'prize');
    state = run(state, { type: 'invite', helper: 'knight' });
    assert.equal(state.screen, 'map');
    assert.equal(rules.strengthOf(state, 'puzzle'), 4);
});

test('a streak grows, gives its gifts, and half of it stays after a mistake', () => {
    const fight = run(begin(3, { hearts: 6 }), { type: 'enter', room: 'b1' });
    assert.deepEqual([1, 2, 3, 4, 5].map(count => rules.streakHit(fight, count)), [3, 7, 12, 18, 25]);
    let state = run(fight, { type: 'play', task: 'streak' });
    for (const count of [1, 2, 3]) { state = solve(state); assert.equal(state.task.count, count); if (count < 3) state = run(state, { type: 'another' }); }
    assert.equal(state.hearts, 7, 'the third puzzle gives a heart');
    const cashed = run(state, { type: 'cash' });
    assert.equal(cashed.foe.loss, 12);
    state = run(state, { type: 'another' });
    const skipped = run(state, { type: 'skip' });
    assert(skipped.task.puzzle.rating > state.task.puzzle.rating && !skipped.task.skips);
    while (state.next) state = run(state, state.next.action);
    const { from, to } = rules.solution(state.task), wrong = new Chess(state.task.fen).moves({ verbose: true }).find(move => move.from + move.to !== from + to && !new Chess(move.after).isCheckmate());
    state = run(state, { type: 'move', from: wrong.from, to: wrong.to });
    assert(state.task.lost);
    assert.equal(run(state, state.next.action).foe.loss, 6);
    let five = run(fight, { type: 'play', task: 'streak' });
    for (let count = 1; count <= 5; count++) { five = solve(five); if (count < 5) five = run(five, { type: 'another' }); }
    assert.deepEqual([five.trained, five.next.action.type], [1, 'hit']);
});

test('the clock, the tricks, the hurting mistakes and the missing hints of the higher levels', () => {
    assert.equal(rules.taskSeconds(0, 'puzzle', ''), 0);
    assert.equal(rules.taskSeconds(3, 'solo', ''), 90);
    assert.equal(rules.taskSeconds(3, 'solo', 'haste'), 45);
    assert.deepEqual(['samodiva', 'varkolak', 'hala', 'talasam'].map(kind => rules.trickOf(1, kind)), ['', '', '', '']);
    assert.deepEqual(['samodiva', 'varkolak', 'hala', 'talasam'].map(kind => rules.trickOf(3, kind)), ['turn', 'haste', 'cover', '']);
    assert.equal(rules.trickOf(5, 'talasam'), 'cover');
    let state = run(begin(4), { type: 'enter', room: 'b1' }, { type: 'play', task: 'find' });
    assert.equal(run(state, { type: 'hint' }), state, 'no hints on level 5');
    state = run(state, { type: 'square', square: state.task.squares[0] === 'a1' ? 'b1' : 'a1' });
    assert.deepEqual([state.hearts, state.task.slips], [9, 1]);
    for (let second = state.task.left; second > 0; second--) state = run(state, { type: 'tick' });
    assert.deepEqual([state.task.lost, state.next.action.type], [true, 'bite']);
    const tired = settle({ ...state, hearts: 1, shield: 0 });
    assert.equal(tired.screen, 'tired');
    assert.equal(run(tired, { type: 'retry' }).screen, 'fight');
    const top = settle({ ...state, level: 5, hearts: 1, shield: 0, lastRating: 2000 }), again = run(top, { type: 'retry' });
    assert.deepEqual([again.screen, again.room, again.kit.puzzles.length, again.lastRating], ['map', 'a', 0, 0]);
});

test('the opening book gives a bonus for each line without a mistake', () => {
    let state = begin(3, { hearts: 4, screen: 'book', room: 'd2', path: ['a', 'b1', 'c1', 'd2'] });
    state = run(state, { type: 'openBook', opening: 'sicilian' });
    assert(state.task.waits && !rules.ticking(state));
    state = solve(settle(state));
    assert.deepEqual([state.book.phase, state.startShield], ['good', 1]);
    state = solve(settle(run(state, { type: 'nextLine' })));
    assert.deepEqual([state.hearts, state.book.line], [10, 1]);
    state = settle(run(state, { type: 'nextLine' }));
    const { from, to } = rules.solution(state.task), wrong = new Chess(state.task.fen).moves({ verbose: true }).find(move => move.from + move.to !== from + to);
    state = run(state, { type: 'move', from: wrong.from, to: wrong.to });
    assert.deepEqual([state.book.phase, state.trained, state.startShield], ['bad', 0, 1]);
    assert.equal(run(state, { type: 'leaveBook' }).screen, 'map');
});

// ----- The content -----
test('all 27 opening lines are legal, with one tip in both languages for each move of the child', () => {
    assert.equal(TOWER_OPENINGS.length, 9);
    for (const { id, side, name, lines } of TOWER_OPENINGS) {
        assert.equal(lines.length, 3);
        for (const line of lines) {
            const moves = rules.lineMoves(line.san), own = moves.filter((_, index) => (index % 2 === 0) === (side === 'w')).length;
            assert.equal(line.tips.length, own, `${id}: ${line.name[0]}`);
            for (const text of [name, line.name, ...line.tips]) { assert(text[0] && text[1]); assert(!/[а-я]/i.test(text[0]) && /[а-я0-9]/i.test(text[1])); }
        }
    }
    assert.equal(numberedLine('e4 e5 Nf3'), '1.\u00a0e4 e5 2.\u00a0Nf3');
    assert(rules.openingCards(0).every(card => card.moves === 5));
    assert.equal(rules.openingCards(2).length, 15);
    assert.equal(rules.openingCards(5).length, 27);
});

test('every level has enough quiz questions, solo puzzles and squares', () => {
    for (const level of LEVELS) {
        const kit = kitOf(level);
        assert.equal(kit.asks.length, 24);
        for (const ask of kit.asks) { assert(ask.choices.length >= 2 && ask.choices[ask.correct]); new Chess(ask.fen); for (const text of [ask.prompt, ask.explanation, ...ask.choices]) assert(text[0] && text[1]); }
        assert.equal(kit.solos.length, 12);
        assert(kit.solos.every(pieces => pieces.length >= [3, 4, 5, 6, 7, 8][level]));
        assert(kit.squares.every(names => new Set(names).size === 5 && names.every(name => /^[a-h][1-8]$/.test(name))));
    }
    const riddles = historyRiddles();
    assert.equal(riddles.length, 26);
    for (const riddle of riddles) { assert(riddle.options[riddle.correct]); for (const text of [riddle.from, riddle.prompt, riddle.explanation, ...riddle.options]) assert(text[0] && text[1]); }
});

test('every monster and room has its picture', () => {
    const files = ['talasam', 'torbalan', 'karakondzhul', 'giant', 'samodiva', 'varkolak', 'hala', 'owl', 'fire', 'book', 'chest', ...[0, 1].flatMap(a => [0, 1].flatMap(b => [0, 1].map(c => `lamya-${a}${b}${c}`)))];
    for (const file of files) assert(fs.existsSync(path.join(__dirname, `../public/img/tower/${file}.svg`)), file);
});

for (const locale of ['en', 'bg']) test(`everything the tower says has words (${locale})`, () => {
    const t = createTranslator({ locale, messages: messages[locale], namespace: 'Tower', onError(error) { throw error; } });
    assert(seen.says.size > 25 && seen.notes.size > 20, `${seen.says.size} and ${seen.notes.size}`);
    for (const line of [...seen.says.values(), ...seen.notes.values()]) assert(t(line.key, line.values).length > 2);
    for (const kind of Object.keys(rules.MONSTERS)) for (const key of ['monster', 'hello', 'bye']) assert(t(`${key}_${kind}`));
    const source = fs.readFileSync(path.join(__dirname, '../src/lib/tower.ts'), 'utf8');
    for (const [, key] of source.matchAll(/line\("((?:say|note|hint)\w+)"/g)) assert(t.has(key), key);
    const used = fs.readdirSync(path.join(__dirname, '../src/components/tower')).filter(name => name.endsWith('.tsx')).flatMap(name => [...fs.readFileSync(path.join(__dirname, '../src/components/tower', name), 'utf8').matchAll(/\bt\((?:[^()"]*\? )?"(\w+)"(?: : "(\w+)")?/g)].flatMap(match => [match[1], match[2]].filter(Boolean)));
    assert(used.length > 60);
    for (const key of used) assert(t.has(key), key);
    for (const level of LEVELS) for (let fact = 1; fact <= [3, 3, 2, 2, 2, 2][level]; fact++) assert(t(`fact_${level + 1}_${fact}`));
});

// ----- The server -----
test('a saved climb is checked before it is trusted', () => {
    const save = rules.saveOf(run(begin(2), { type: 'enter', room: 'b1' }));
    assert.deepEqual(rules.readSave(save), save);
    for (const change of [{ v: 2 }, { level: 6 }, { act: 2 }, { hearts: 11 }, { hearts: 0 }, { path: ['a', 'c1'] }, { path: ['b1'] }, { path: ['a'] }, { helpers: ['pawn'] }, { helpers: ['knight', 'knight'] }, { foe: null },
        { foe: { ...save.foe, hp: 999 } }, { foe: { ...save.foe, hp: 1.5 } }, { rests: 'nap' }, { learned: ['made-up'] }, { done: { puzzle: 1 } }, { screen: 'win' }, { streakBest: 6 }])
        assert.equal(rules.readSave({ ...save, ...change }), null, JSON.stringify(change));
    for (const value of [null, undefined, 'x', 3, []]) assert.equal(rules.readSave(value), null);
    assert.equal(rules.saveOf(run(begin(2), { type: 'enter', room: 'b1' }, { type: 'play', task: 'solo' })), null, 'nothing is saved in the middle of a task');
});

test('the server counts each beaten monster and each finished tower once', async () => {
    const { log, state } = climb(rules, kitOf(0), { level: 0, seed: 5, morePuzzles });
    for (const save of log.saves) await actions.saveTower(JSON.parse(JSON.stringify(save)));
    const fights = log.monsters.length - 1;
    assert.equal(db.plays.length, fights);
    assert(db.plays.every(play => play.kind === 'TOWER' && play.won && /^tower:1:[a-z]+$/.test(play.key) && play.score > 0), JSON.stringify(db.plays));
    await actions.saveTower(log.saves.at(-1));
    assert.equal(db.plays.length, fights, 'the same save again counts nothing');
    const result = { done: state.done, topRating: state.topRating, streakBest: state.streakBest };
    await actions.finishTower(result);
    await actions.finishTower(result);
    assert.equal(db.plays.length, fights + 1);
    assert.deepEqual([db.plays.at(-1).key, db.plays.at(-1).score, db.climb], ['tower:1', rules.doneTasks(state.done), null]);
});

test('the server refuses strangers, broken climbs and towers that are not finished', async () => {
    const save = rules.saveOf(begin(0));
    await assert.rejects(actions.saveTower({ ...save, hearts: 50 }), /Invalid climb/);
    await actions.saveTower(save);
    await assert.rejects(actions.finishTower({ done: save.done, topRating: 0, streakBest: 0 }), /not finished/);
    await assert.rejects(actions.loadTower(9), /Invalid tower level/);
    await assert.rejects(actions.getTowerPuzzles(0, -5), /Invalid rating/);
    viewer = null;
    for (const call of [() => actions.saveTower(save), () => actions.loadTower(0), () => actions.getTowerPuzzles(0, 0), () => actions.finishTower({})]) await assert.rejects(call(), /Unauthorized/);
    assert.deepEqual(db.plays, []);
    assert.deepEqual(activityAction('tower', '6'), { kind: 'tower', status: 'started', page: null, subject: '6' });
    assert.equal(activityAction('tower', '7'), null);
    assert.equal(activityPage('/fun/tower').kind, 'tower');
});

// ----- The screens -----
const open = async (start = {}, locale = 'bg') => {
    mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    render(React.createElement(NextIntlClientProvider, { locale, messages: messages[locale], timeZone: 'Europe/Sofia', onError(error) { throw error; } }, React.createElement(TowerGame, { start: { saved: null, passed: [], suits: 0, ...start } })));
};
const T = messages.bg.Tower, flush = () => act(async () => { for (let turn = 0; turn < 8; turn++) await Promise.resolve(); });
const press = async name => { fireEvent.click(typeof name === 'string' || name instanceof RegExp ? screen.getByRole('button', { name }) : name); await flush(); };
const pass = async ms => { for (let left = ms; left > 0; left -= 100) await act(async () => { mock.timers.tick(100); }); await flush(); };
const tapSquare = square => { fireEvent.click(document.querySelector(`[data-square="${square}"]`)); };

test('a child chooses a level, enters a room, solves a puzzle and hits the monster', async () => {
    await open();
    assert(screen.getByText(T.suits));
    await press(/^1\s*Пешка/);
    assert.deepEqual(server.events, [{ action: 'tower', subject: '1' }]);
    assert(screen.getByText(T.sayStart));
    assert.equal(server.saves.at(-1).screen, 'map');
    await press(/Дебютна книга/);
    assert(screen.getByText(T.sayNoPath));
    await press(/^Таласъмът, етаж 2/);
    assert(screen.getByText(T.hello_talasam));
    assert.equal(server.saves.at(-1).screen, 'fight');
    await press(/^Пъзел\s*Следващият/);
    assert(screen.getByText(/^Рейтинг \d+$/) && screen.getByText(/^Вид: /));
    await pass(700);
    const puzzle = kitOf(0).puzzles[0];
    for (let at = 1; at < puzzle.moves.length; at += 2) {
        const move = puzzle.moves[at];
        tapSquare(move.slice(0, 2));
        assert(screen.getAllByTestId('goal').length > 0);
        tapSquare(move.slice(2, 4));
        await pass(500);
    }
    await pass(1000);
    assert(screen.getByText('-6'));
    await pass(1300);
    assert(screen.getByText(/Чудовището удари с 1/));
    await pass(1300);
    assert.equal(server.saves.at(-1).hearts, 9);
    assert.equal(server.saves.at(-1).done.puzzle, 1);
    assert.equal(screen.getByRole('button', { name: /^Пъзел\s*Следващият/ }).getAttribute('aria-disabled'), 'true');
    for (const sound of ['hop', 'success', 'capture']) assert(sounds.includes(sound), sounds.join());
});

const at = (level, change) => ({ ...rules.saveOf(begin(level)), ...change });
const fightAt = (level, path_, change = {}) => rules.saveOf({ ...path_.reduce((state, room) => ({ ...run({ ...state, screen: 'map', next: null, foe: null }, { type: 'enter', room }) }), begin(level)), ...change });

test('a saved climb goes on, and starting another level asks first', async () => {
    const saved = at(2, { path: ['a', 'b2', 'c1'], hearts: 6, lastRating: 1090, helpers: ['king'] });
    await open({ saved, passed: [0, 1], suits: 2 });
    assert.equal(screen.getAllByText(T.passed).length, 2);
    assert(screen.getByText('Ниво Офицер, кула 1, етаж 3. Имаш 6 сърца.'));
    await press(/^5\s*Царица/);
    assert(screen.getByRole('alertdialog'));
    await press(T.replaceNo);
    assert.equal(screen.queryByRole('alertdialog'), null);
    await press(T.continue);
    assert.deepEqual(server.loads, [[2, 1090]]);
    assert.equal(server.saves.length, 0, 'nothing has changed yet');
    assert(screen.getByRole('button', { name: /Дебютна книга, етаж 4, можеш да влезеш/ }));
    await press(T.change);
    assert(screen.getByText(T.continueTitle));
    await press(/^5\s*Царица/);
    await press('Започни ниво Царица');
    assert.deepEqual(server.loads.at(-1), [4, 0]);
    assert.equal(server.saves.at(-1).level, 4);
});

test('letters stay hidden only in "find the square", and the storm hides the pieces', async () => {
    await open({ saved: fightAt(2, ['b2', 'c1', 'd2', 'e1']) });
    await press(T.continue);
    assert(screen.getByRole('heading', { name: 'Халата' }));
    await press(/^Намери полето/);
    assert.equal(screen.getByTestId('board').dataset.letters, 'false');
    assert(screen.getByText(/Гледаш откъм белите/));
    cleanup(); mock.timers.reset();
    await open({ saved: fightAt(2, ['b2', 'c1', 'd2', 'e1']) });
    await press(T.continue);
    await press(/^Соло шах/);
    assert.equal(screen.getByTestId('board').dataset.letters, 'true');
    assert.equal(screen.queryAllByTestId('cloud').length, 0);
    await pass(10100);
    const men = document.querySelectorAll('[data-piece]').length;
    assert.equal(screen.getAllByTestId('cloud').length, men);
    assert(screen.getByText(T.noteCovered));
    await press(T.hint);
    assert.equal(screen.queryAllByTestId('cloud').length, 0, 'a hint opens the clouds');
});

test('the samodiva turns the board, and the werewolf halves the clock', async () => {
    await open({ saved: fightAt(2, ['b2']) });
    await press(T.continue);
    await press(/^Соло шах/);
    assert.equal(screen.getByTestId('board').dataset.side, 'black');
    assert.equal(screen.getByRole('timer').textContent, '1:30');
    cleanup(); mock.timers.reset();
    await open({ saved: fightAt(2, ['b2', 'c1']) });
    await press(T.continue);
    await press(/^Соло шах/);
    assert.equal(screen.getByRole('timer').textContent, '0:45');
    assert.equal(screen.getByTestId('board').dataset.side, 'white');
});

test('three quiz questions become one hit', async () => {
    await open({ saved: fightAt(1, ['b1', 'c1', 'd2', 'e1']) });
    await press(T.continue);
    await press(/^Визуален шахмат/);
    const { asks } = kitOf(1);
    for (const [index, ask] of asks.slice(0, 3).entries()) {
        const choices = [...screen.getByRole('region', { name: T.task_quiz }).querySelectorAll('button:not([data-square])')];
        await press(choices[index === 1 ? (ask.correct + 1) % ask.choices.length : ask.correct]);
        assert(screen.getByText(new RegExp(index === 1 ? '^Не е това\\.' : '^Вярно!')));
        await press(index < 2 ? T.nextQuestion : 'Удари с 4');
    }
    assert(screen.getByText('-4'), 'two right answers, twice as strong against the giant');
});

test('the last hit wins the tower, and a lost connection does not lose the win', async () => {
    const saved = fightAt(0, ['b1', 'c1', 'd1', 'e1', 'f1', 'g', 'h'], { rests: '' });
    const weak = { ...saved, foe: { hp: 1, turn: 0, heads: { puzzle: 0, solo: 1, opening: 0 } } };
    assert(rules.canFinish(rules.readSave(weak)));
    let calls = 0;
    server.finishTower = async input => { if (!calls++) throw new Error('offline'); server.finished.push(input); };
    await open({ saved: weak });
    await press(T.continue);
    assert(document.querySelector('img[src="/img/tower/lamya-010.svg"]'), 'two heads sleep');
    await press(/^Соло шах/);
    const solo = kitOf(0).solos[0], { parsePieces, solveSolo } = load('src/lib/soloChess.ts');
    for (const { from, to } of solveSolo(parsePieces(solo))) { tapSquare(from); tapSquare(to); await flush(); }
    await pass(1400);
    assert(screen.getByText(T.bye_lamya));
    await pass(1400);
    assert(screen.getByRole('heading', { name: T.winTitle }));
    assert(screen.getByText(T.winNotSaved));
    await press(messages.bg.Common.tryAgain);
    assert.equal(server.finished.length, 1);
    assert.equal(server.finished[0].done.solo, 1);
    assert.equal(screen.queryByText(T.winNotSaved), null);
    await press(T.otherLevel);
    assert(screen.getByText(T.passed));
    assert.equal(screen.queryByText(T.continueTitle), null);
});

test('the tower opens in English, and says when it cannot open', async () => {
    server.loadTower = async () => { throw new Error('offline'); };
    await open({}, 'en');
    await press(/^2\s*Knight/);
    assert(screen.getByText(messages.en.Tower.loadError));
});
