/* eslint-disable @typescript-eslint/no-require-imports -- Run the viewer regression checks directly with Node. */
const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const { Chess } = require("chess.js");
const { JSDOM } = require("jsdom");
const { sourceLoader } = require("./test-support/chessnut.cjs");
const first = require("../src/data/logical-chess/von-scheve-teichmann.json");
const second = require("../src/data/logical-chess/liubarski-soultanbeieff.json");
const third = require("../src/data/logical-chess/colle-delvaux.json");
const fourth = require("../src/data/logical-chess/blackburne-blanchard.json");
const game5 = require("../src/data/logical-chess/ruger-gebhard.json");
const game6 = require("../src/data/logical-chess/zeissl-walthoffen.json");
const game7 = require("../src/data/logical-chess/spielmann-wahle.json");
const game8 = require("../src/data/logical-chess/przepiorka-prokes.json");
const game9 = require("../src/data/logical-chess/znosko-borovsky-mackenzie.json");
const game10 = require("../src/data/logical-chess/tarrasch-eckart.json");
const game11 = require("../src/data/logical-chess/flohr-pitschak.json");
const game12 = require("../src/data/logical-chess/pitschak-flohr.json");
const messages = require("../messages/bg.json");

const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/bg/watch" });
for (const key of ["window", "document", "navigator", "HTMLElement", "Node", "Event"]) {
    Object.defineProperty(globalThis, key, { configurable: true, value: window[key] });
}
window.HTMLElement.prototype.scrollIntoView = () => {};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { createElement } = require("react");
const { cleanup, fireEvent, render, screen } = require("@testing-library/react");
const { NextIntlClientProvider } = require("next-intl");

const load = sourceLoader({
    "react-chessboard": {
        Chessboard: ({ options }) => createElement("div", {
            "data-testid": "board",
            "data-fen": options.position,
            "data-arrows": JSON.stringify(options.arrows),
        }),
    },
    "@/lib/recordStudentActivity": { recordStudentActivity: () => {} },
});
const { buildAnnotatedGame } = load("src/lib/annotatedGame.ts");
const GameViewer = load("src/components/GameViewer.tsx").default;
afterEach(cleanup);

test("the imported games retain every commentary passage and their variation arrows match the chess positions", () => {
    for (const [source, plies, paragraphs, last, result] of [
        [first, 34, 96, "Bxf2", "0-1"],
        [second, 32, 69, "Qh3", "0-1"],
        [third, 43, 62, "Qf7#", "1-0"],
        [fourth, 35, 79, "Qxf7#", "1-0"],
        [game5, 33, 43, "Kf1", "1-0"],
        [game6, 34, 53, "Qxh2+", "0-1"],
        [game7, 33, 56, "Qf4", "1-0"],
        [game8, 47, 68, "Bh6+", "1-0"],
        [game9, 59, 84, "Qxe7", "1-0"],
        [game10, 33, 45, "Ng6", "1-0"],
        [game11, 34, 71, "Qxh4", "0-1"],
        [game12, 38, 58, "Ne3", "0-1"],
    ]) {
        const english = buildAnnotatedGame(source, "en");
        const bulgarian = buildAnnotatedGame(source, "bg");
        assert.equal(english.game.moves.length, plies);
        assert.equal(english.game.moves.at(-1).san, last);
        assert.equal(english.game.headers.Result, result);
        const linkedMoves = ({ study }) => study.map(({ lines, moveRating, note }) => ({
            lines,
            moveRating,
            references: note.flatMap(part => typeof part === "string" ? [] : [part.move]),
        }));
        assert.deepEqual(linkedMoves(english), linkedMoves(bulgarian));

        for (const { game } of [english, bulgarian]) {
            const comments = [game.startComment, ...game.moves.map(move => move.comment)];
            assert(comments.slice(1, -1).every(Boolean));
            assert(comments.every(comment => !comment?.includes("[[")));
            assert.equal(comments.filter(Boolean).flatMap(comment => comment.split("\n\n")).length, paragraphs);
        }

        for (const { lines } of english.study) {
            for (const { fen, label, from, to, rating } of lines.flat()) {
                const chess = new Chess(fen);
                const legal = chess.moves({ verbose: true }).find(move => move.from === from && move.to === to);
                assert.equal(chess.get(from)?.color, chess.turn(), label);
                if (rating === "illegal") assert.equal(legal, undefined, label);
                else assert.equal(legal?.san, label.replace(/^\d+\.+/, ""), label);
            }
        }
    }
});

test("a lesson previews variations in place, distinguishes their colors, and returns to the game", () => {
    const { game, study } = buildAnnotatedGame(first, "bg");
    render(createElement(NextIntlClientProvider, { locale: "bg", messages, timeZone: "Europe/Kyiv" },
        createElement(GameViewer, { initialGame: game, study })));
    assert(screen.getByText(/Основната цел на всяка дебютна стратегия/));

    const click = name => fireEvent.click(screen.getByRole("button", { name }));
    const board = () => ({
        fen: screen.getByTestId("board").getAttribute("data-fen"),
        arrows: JSON.parse(screen.getByTestId("board").getAttribute("data-arrows")),
    });

    click("2. Nf3");
    assert.deepEqual(board().arrows, [{ startSquare: "g1", endSquare: "f3", color: "#15781b" }]);
    click("2...Qf6 · Друг ход");
    assert.equal(board().fen, game.moves[2].fen);
    assert.deepEqual(board().arrows, [{ startSquare: "d8", endSquare: "f6", color: "#1e5bd8" }]);
    click(messages.LogicalChess.returnToGame);
    assert.deepEqual(board().arrows, [{ startSquare: "g1", endSquare: "f3", color: "#15781b" }]);

    click(messages.WatchGame.last);
    click("19.Nh2 · Препоръчан или принудителен ход");
    assert(new Chess(board().fen).isCheck());
    assert.deepEqual(board().arrows, [{ startSquare: "f3", endSquare: "h2", color: "#15781b" }]);
    click(messages.WatchGame.previous);
    assert.equal(board().fen, game.moves.at(-2).fen);
});

test("moves clicked in the English and Bulgarian notes preview their exact branches without leaving the note", () => {
    for (const [locale, source, title, firstLabel, secondLabel] of [
        ["en", require("../messages/en.json"), "Last position", "19 Qxe3", "19 Rf2"],
        ["bg", messages, messages.WatchGame.last, "19.Qxe3", "19.Rf2"],
    ]) {
        const { game, study } = buildAnnotatedGame(second, locale);
        render(createElement(NextIntlClientProvider, { locale, messages: source, timeZone: "Europe/Kyiv" },
            createElement(GameViewer, { initialGame: game, study })));

        fireEvent.click(screen.getByRole("button", { name: title }));
        const queenCapture = screen.getByRole("button", { name: firstLabel });
        const rookMove = screen.getByRole("button", { name: secondLabel });
        assert.equal(queenCapture.parentElement, rookMove.parentElement);

        const position = () => screen.getByTestId("board").getAttribute("data-fen");
        const arrows = () => JSON.parse(screen.getByTestId("board").getAttribute("data-arrows"));
        fireEvent.click(queenCapture);
        assert.deepEqual(arrows().map(({ startSquare, endSquare }) => [startSquare, endSquare]), [["e2", "e3"]]);
        assert.equal(queenCapture.getAttribute("aria-pressed"), "true");
        const branchFen = position();

        fireEvent.click(rookMove);
        assert.equal(position(), branchFen);
        assert.deepEqual(arrows().map(({ startSquare, endSquare }) => [startSquare, endSquare]), [["f1", "f2"]]);
        assert.equal(queenCapture.getAttribute("aria-pressed"), "false");
        assert.equal(rookMove.getAttribute("aria-pressed"), "true");
        fireEvent.click(screen.getByRole("button", { name: "Qh1#" }));
        const afterRookMove = new Chess(position());
        assert.equal(afterRookMove.get("f2").type, "r");
        assert.deepEqual(arrows(), [{ startSquare: "h3", endSquare: "h1", color: "#15781b" }]);

        fireEvent.click(screen.getByRole("button", { name: source.LogicalChess.returnToGame }));
        assert.equal(position(), game.moves.at(-1).fen);
        assert.equal(screen.getByRole("button", { name: firstLabel }), queenCapture);
        cleanup();
    }
});

test("notes can open a past game move and display an illegal attempt in red", () => {
    const { game, study } = buildAnnotatedGame(first, "bg");
    render(createElement(NextIntlClientProvider, { locale: "bg", messages, timeZone: "Europe/Kyiv" },
        createElement(GameViewer, { initialGame: game, study })));
    const click = name => fireEvent.click(screen.getByRole("button", { name }));
    const board = () => screen.getByTestId("board");

    click("7... a6");
    click("7.a4");
    assert.equal(board().getAttribute("data-fen"), game.moves[11].fen);
    assert.deepEqual(JSON.parse(board().getAttribute("data-arrows")), [{ startSquare: "a2", endSquare: "a4", color: "#1e5bd8" }]);

    click("11... Qxe5");
    click("12.f4");
    assert.equal(board().getAttribute("data-fen"), game.moves[21].fen);
    assert.deepEqual(JSON.parse(board().getAttribute("data-arrows")), [{ startSquare: "f2", endSquare: "f4", color: "#d32f2f" }]);
});
