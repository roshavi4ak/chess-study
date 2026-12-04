/* eslint-disable @typescript-eslint/no-require-imports -- Exercise the real recorder and Lichess stream from Node. */
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { PrismaClient } = require('@prisma/client');
const { sourceLoader } = require('./test-support/chessnut.cjs');

const load = sourceLoader();
const { replayGameMoves, validateGameSnapshot } = load('src/lib/gameRecording.ts');
const { streamLichessGame } = load('src/lib/lichessService.ts');
const { viewerGameFromChess } = load('src/lib/gameViewer.ts');
const animal = { source: 'animal', gameId: randomUUID(), botId: 'sloth', color: 'white', moves: [], revision: 0, result: null };
const lichess = { source: 'lichess-ai', gameId: 'AbCd1234', level: 3, color: 'black', revision: 1, moves: ['e2e4'] };
const mate = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];

test('animal games validate the result against the board and retain resignation as a loss', () => {
    assert.equal(validateGameSnapshot(animal).status, 'playing');
    assert.equal(validateGameSnapshot({ ...animal, moves: mate, result: 'loss' }).status, 'mate');
    assert.equal(validateGameSnapshot({ ...animal, moves: ['e2e4'], result: 'loss' }).status, 'resign');
    assert.throws(() => validateGameSnapshot({ ...animal, moves: mate, result: 'win' }));
    assert.throws(() => validateGameSnapshot({ ...animal, moves: ['e2e5'] }));
});

test('the replay board handles Lichess castling and promotion from saved moves', () => {
    const castle = replayGameMoves(['e1h1', 'e8a8'], 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    assert.deepEqual(viewerGameFromChess(castle, {}).moves.map(move => move.san), ['O-O', 'O-O-O']);
    const promotion = replayGameMoves(['b7b8n'], '7k/1P6/8/8/8/8/8/K7 w - - 0 1');
    assert.equal(promotion.get('b8').type, 'n');
});

test('Lichess results distinguish a win, a draw and an aborted game', () => {
    assert.equal(validateGameSnapshot({ ...lichess, endReason: 'outoftime', winner: 'black' }).result, 'win');
    assert.equal(validateGameSnapshot({ ...lichess, endReason: 'stalemate' }).result, 'draw');
    assert.equal(validateGameSnapshot({ ...lichess, endReason: 'aborted' }).result, null);
});

test('the Lichess board stream keeps AI metadata and reads final states on reconnect', async t => {
    const gameFull = {
        type: 'gameFull', variant: { key: 'standard' }, initialFen: 'startpos',
        white: { aiLevel: 3 }, black: { id: 'student' }, state: { status: 'started', moves: 'e2e4' },
    };
    let events = [gameFull, { type: 'gameState', status: 'outoftime', moves: 'e2e4 e7e5', winner: 'white' }];
    t.mock.method(globalThis, 'fetch', async () => new Response(events.map(event => JSON.stringify(event) + '\n').join('')));

    function receive(count) {
        return new Promise((resolve, reject) => {
            const states = [];
            const stop = streamLichessGame('token', lichess.gameId, 'student', state => {
                states.push(state);
                if (states.length === count) { stop(); resolve(states); }
            }, reject);
        });
    }
    const [start, end] = await receive(2);
    assert.equal(start.playerColor, 'black');
    assert.equal(start.opponentAiLevel, 3);
    assert.equal(end.opponentAiLevel, 3);
    assert.equal(end.endReason, 'outoftime');
    assert.equal(end.status, 'finished');

    events = [{ ...gameFull, state: { status: 'resign', moves: 'e2e4 e7e5', winner: 'black' } }];
    const [reconnected] = await receive(1);
    assert.equal(reconnected.status, 'finished');
    assert.equal(reconnected.winner, 'black');

    events = [{ ...gameFull, white: { id: 'friend' } }];
    assert.equal((await receive(1))[0].opponentAiLevel, undefined);
});

const url = process.env.GAME_RECORD_TEST_DATABASE_URL;
test('the recorder applies concurrent snapshots, takebacks and retries to one row per student and game', { skip: !url }, async t => {
    const target = new URL(url);
    assert(['localhost', '127.0.0.1'].includes(target.hostname) && target.pathname.endsWith('_test'));
    const prisma = new PrismaClient({ datasources: { db: { url } } });
    const students = [randomUUID(), randomUUID()];
    t.after(async () => {
        await prisma.user.deleteMany({ where: { id: { in: students } } });
        await prisma.$disconnect();
    });
    await prisma.user.createMany({ data: students.map(id => ({ id })) });

    const route = student => sourceLoader({
        '@/auth': { auth: async () => student ? { user: { id: student } } : null },
        '@/lib/db': { prisma },
    })('src/app/api/game-records/route.ts').PUT;
    const put = route(students[0]);
    const request = body => new Request('http://localhost/api/game-records', { method: 'PUT', body: JSON.stringify(body) });
    assert.equal((await route(null)(request(animal))).status, 401);
    assert.equal((await put(request({ ...animal, moves: ['e2e5'] }))).status, 400);

    const moved = { ...animal, revision: 1, moves: ['e2e4', 'e7e5'] };
    const tookBack = { ...animal, revision: 2 };
    const updates = await Promise.all([moved, tookBack, animal, moved].map(snapshot => put(request(snapshot))));
    assert(updates.every(response => response.status === 204));
    const getAnimal = () => prisma.gameRecord.findFirstOrThrow({ where: { userId: students[0], source: 'animal' } });
    assert.deepEqual((await getAnimal()).moves, []);

    const resigned = { ...moved, revision: 3, result: 'loss' };
    await Promise.all([resigned, moved, resigned].map(snapshot => put(request(snapshot))));
    assert.equal((await getAnimal()).status, 'resign');
    assert.deepEqual((await getAnimal()).moves, moved.moves);
    assert.equal(await prisma.gameRecord.count({ where: { userId: students[0] } }), 1);

    await put(request(lichess));
    await put(request({ ...lichess, endReason: 'resign', winner: 'black', revision: 2 }));
    await put(request({ ...lichess, moves: ['e2e4', 'e7e5'], revision: 3 }));
    await route(students[1])(request(lichess));
    const aiRows = await prisma.gameRecord.findMany({ where: { userId: { in: students }, lichessGameId: lichess.gameId } });
    assert.equal(aiRows.length, 2);
    assert.equal(aiRows.find(row => row.userId === students[0]).result, 'win');
    assert.equal(aiRows.find(row => row.userId === students[1]).status, 'playing');
});
