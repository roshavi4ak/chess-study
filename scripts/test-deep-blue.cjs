/* eslint-disable @typescript-eslint/no-require-imports -- Run with node --test. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Chess } = require("chess.js");
const games = require("../src/data/chess-history/deep-blue-games.json");
const { guides } = require("../src/data/chess-history/deep-blue.ts");

test("all twelve records replay to the right length and match scores", () => {
    const lengths = [73,145,78,100,94,85,89,89,95,111,98,37];
    const totals = { 1996: 0, 1997: 0 };
    assert.equal(games.length, lengths.length);
    games.forEach(({ year, round, blueWhite, result, pgn }, i) => {
        assert.equal(year, i < 6 ? 1996 : 1997);
        assert.equal(round, i % 6 + 1);
        const board = new Chess();
        board.loadPgn(pgn);
        assert.equal(board.history().length, lengths[i]);
        totals[year] += result === "½–½" ? 0.5 : Number(result === (blueWhite ? "0–1" : "1–0"));
    });
    assert.deepEqual(totals, { 1996: 4, 1997: 2.5 });
});

for (const language of ["en", "bg"]) {
    test(language + " challenges offer legal choices and explain the played move", () => {
        const lessons = guides(language);
        assert.equal(Object.keys(lessons).length, 4);
        for (const [id, guide] of Object.entries(lessons)) {
            const game = games.find(g => g.year + "-" + g.round === id);
            const board = new Chess();
            board.loadPgn(game.pgn);
            const moves = board.history({ verbose: true });
            const answer = moves[guide.pause];
            const legal = new Chess(answer.before).moves();
            assert.ok(guide.choices.includes(answer.san));
            for (const move of guide.choices) assert.ok(legal.includes(move), id + " " + move);
            assert.ok(guide.notes[guide.pause + 1]);
            for (const ply of Object.keys(guide.notes)) assert.ok(moves[Number(ply) - 1]);
        }
    });
}
