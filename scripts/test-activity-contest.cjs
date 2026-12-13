/* eslint-disable @typescript-eslint/no-require-imports -- Run regression checks directly with Node. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, file) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    });
    module._compile(outputText, file);
};

const { gradeTask, taskPosition, contestKind, contestTaskKey, matchesOpeningSelection, validOpeningSelection } = require("../src/lib/activityContest.ts");
const { Chess } = require("chess.js");
const opening = {
    kind: "opening", id: "line", fen: new Chess().fen(), moves: ["e2e4", "e7e5", "g1f3"],
};
const notation = {
    kind: "notation", id: "notation", fen: new Chess().fen(), san: "Nf3", highlight: ["g1", "f3"],
};
const mini = {
    kind: "mini", id: "rook", level: { type: "board", id: "rook", piece: "R", start: "a1", goal: "apples", apples: ["a5", "h5"] },
};

test("opening progress includes the forced reply and resumes before the next player move", () => {
    assert.equal(gradeTask(opening, [], "e2e5"), null);
    assert.equal(gradeTask(opening, [], "d2d4").result, "wrong");
    const progress = gradeTask(opening, [], "e2e4");
    assert.deepEqual(progress, { result: "progress", path: ["e2e4", "e7e5"] });
    const game = new Chess(taskPosition(opening, progress.path).fen);
    assert.equal(game.get("e5").color, "b");
    assert.equal(game.turn(), "w");
    assert.equal(gradeTask(opening, progress.path, "g1f3").result, "solved");
});

test("an opening contest accepts a different piece delivering the final mate", () => {
    const fen = "7k/1p3Q2/6K1/8/8/8/8/R7 w - - 0 1";
    const task = { kind: "opening", id: "mate", fen, moves: ["a1a2", "b7b6", "f7g7"] };
    assert.equal(gradeTask(task, [], "a1a8").result, "wrong");
    assert.equal(gradeTask({ ...task, moves: ["a1a2"] }, [], "a1a8").result, "wrong");
    const progress = gradeTask(task, [], "a1a2");
    assert.equal(gradeTask(task, progress.path, "a2a3").result, "wrong");
    const solved = gradeTask(task, progress.path, "a2a8");
    assert.deepEqual(solved, { result: "solved", path: ["a1a2", "b7b6", "a2a8"] });
    assert(new Chess(taskPosition(task, solved.path).fen).isCheckmate());
});

test("notation reveals the highlighted squares without disclosing the answer", () => {
    assert.deepEqual(taskPosition(notation, []).highlight, ["g1", "f3"]);
    assert.equal("san" in taskPosition(notation, []), false);
    assert.equal(gradeTask(notation, [], "Nc3").result, "wrong");
    assert.equal(gradeTask(notation, [], "Nf3").result, "solved");
});

test("play-the-move notation displays SAN and checks the exact legal move", () => {
    const task = { ...notation, move: "g1f3" };
    const position = taskPosition(task, []);
    assert.equal(position.san, "Nf3");
    assert.equal("highlight" in position, false);
    assert.equal("move" in position, false);
    assert.equal(gradeTask(task, [], "b1c3").result, "wrong");
    assert.equal(gradeTask(task, [], "g1f3").result, "solved");
});

test("Find the Square uses the same answer in either orientation", () => {
    for (const orientation of ["white", "black"]) {
        const task = { kind: "coordinates", orientation, id: orientation + ":c3", square: "c3" };
        assert.equal(taskPosition(task, []).orientation, orientation);
        assert.equal(gradeTask(task, [], "f6").result, "wrong");
        assert.equal(gradeTask(task, [], "c3").result, "solved");
    }
});

test("Solo Chess restores captures, resets a dead end and requires a single survivor", () => {
    const task = { kind: "solo", id: "test", pieces: ["Ra1", "Pa3", "Pa5"] };
    assert.equal(gradeTask(task, [], "a1a5"), null);
    const progress = gradeTask(task, [], "a1a3");
    assert.equal(progress.result, "progress");
    assert.equal(taskPosition(task, progress.path).remaining.a3, 1);
    assert.equal(gradeTask(task, progress.path, "a3a5").result, "solved");
    assert.deepEqual(gradeTask(task, progress.path, "reset"), { result: "wrong", path: [] });
    const deadEnd = { ...task, pieces: ["Ra1", "Pa3", "Ba5"] };
    assert.deepEqual(gradeTask(deadEnd, [], "a5a3"), null);
    assert.deepEqual(gradeTask({ ...task, pieces: ["Ra1", "Pa3", "Bh8"] }, [], "a1a3"), { result: "wrong", path: [] });
});

test("mini-games require reaching the objective and restore collected apples", () => {
    assert.equal(gradeTask(mini, [], "a1b2"), null);
    const progress = gradeTask(mini, [], "a1a5");
    assert.equal(progress.result, "progress");
    assert.deepEqual(taskPosition(mini, progress.path).apples, ["h5"]);
    assert.equal(gradeTask(mini, progress.path, "a5h5").result, "solved");
});

test("contest format distinguishes mixed activities and historical puzzle contests", () => {
    assert.equal(contestKind(), "puzzle");
    assert.equal(contestKind([opening]), "opening");
    assert.equal(contestKind([opening, notation, mini]), "mixed");
});

test("visual quiz contests keep the answer key server-side and remember attempts on reload", () => {
    const { VISUAL_QUIZ_QUESTIONS } = require("../src/lib/visualQuiz.ts");
    const task = { kind: "quiz", id: "quiz-1", level: "easy", question: VISUAL_QUIZ_QUESTIONS.easy[0] };
    const view = taskPosition(task, []);
    assert.deepEqual(Object.keys(view.question).sort(), ["choices", "fen", "moves", "prompt", "topic"]);
    assert.equal(gradeTask(task, [], "4"), null);
    const wrong = gradeTask(task, [], "0");
    assert.deepEqual(wrong, { result: "wrong", path: ["0"] });
    assert.deepEqual(taskPosition(task, wrong.path).tried, ["0"]);
    assert.equal(gradeTask(task, wrong.path, "0"), null);
    assert.deepEqual(gradeTask(task, wrong.path, "1"), { result: "solved", path: ["0", "1"] });
    assert.equal(contestKind([task]), "quiz");
    assert.equal(contestKind([task, opening]), "mixed");
});

test("question bank contains 5000 unique playable diagrams across every tier and topic", () => {
    const { VISUAL_QUIZ_LEVELS, VISUAL_QUIZ_TOPICS } = require("../src/lib/visualQuizLevels.ts");
    const generated = require("../src/data/visual-quiz-bank.json");
    const ids = new Set();
    const diagrams = new Set();
    for (const level of VISUAL_QUIZ_LEVELS) {
        assert.ok(generated[level].length >= 800, level);
        assert.deepEqual(new Set(generated[level].map(question => question.topic)), new Set(VISUAL_QUIZ_TOPICS));
        for (const question of generated[level]) {
            const game = new Chess(question.fen);
            assert.equal(game.isGameOver(), false, question.id);
            assert.equal(question.choices.length, 4, question.id);
            for (const lang of [0, 1]) {
                assert.equal(new Set(question.choices.map(choice => choice[lang])).size, 4, question.id);
                assert.ok(question.prompt[lang] && question.explanation[lang] && question.choices[question.correct][lang], question.id);
            }
            assert.equal(ids.has(question.id), false, question.id);
            ids.add(question.id);
            const diagram = question.fen.split(' ').slice(0, 2).join(' ');
            assert.equal(diagrams.has(diagram), false, question.id);
            diagrams.add(diagram);
            if (question.moves) {
                const opening = new Chess();
                opening.loadPgn(question.moves);
                assert.equal(opening.fen(), question.fen, question.id);
            }
        }
    }
    assert.ok(ids.size >= 5000);
});

test("quiz selection uses unseen positions before repeats and reserves questions for queued contests", () => {
    const { orderQuizPool, quizBankPool, selectQuizRound } = require("../src/lib/visualQuizBank.ts");
    const pool = quizBankPool("hard", "plan").slice(0, 12);
    const lastGivenAt = Date.now();
    const seen = new Map(pool.slice(0, 4).map(question => [question.id, { times: 1, lastGivenAt }]));
    const reserved = new Set([pool.at(-1).id]);
    const ordered = orderQuizPool(pool, seen, reserved);
    assert.equal(ordered.at(-1).id, pool.at(-1).id);
    const chosen = selectQuizRound(ordered, seen, 8);
    assert.equal(new Set(chosen.map(question => question.id)).size, 8);
    assert.ok(chosen.every(question => !seen.has(question.id)));
    assert.equal(selectQuizRound(ordered, seen, 10).slice(8).every(question => seen.has(question.id)), true);
});

test("calibrated rounds keep eight skills, rotate themes and respect reserved question IDs", () => {
    const { guestQuizRounds, quizBankQuestion, selectCalibratedQuizRound } = require("../src/lib/visualQuizBank.ts");
    const { VISUAL_QUIZ_LEVELS, QUIZ_ROUND_TOPICS } = require("../src/lib/visualQuizLevels.ts");
    const samples = guestQuizRounds();
    for (const level of VISUAL_QUIZ_LEVELS) {
        const seen = new Map();
        let previous = [];
        for (let index = 0; index < 6; index++) {
            const reserved = new Set(previous.map(question => question.id));
            const questions = selectCalibratedQuizRound(level, seen, reserved);
            assert.equal(questions.length, 8, level);
            assert.ok(questions.filter(question => question.mate).length <= 1, level);
            for (const family of QUIZ_ROUND_TOPICS) {
                assert.equal(questions.filter(question => family.includes(question.topic)).length, 1, level);
            }
            for (const question of questions) {
                assert.equal(question.level, level);
                assert.equal(seen.has(question.id), false, question.id);
                assert.equal(quizBankQuestion(question.id)?.correct, question.correct, question.id);
                seen.set(question.id, { times: 1, lastGivenAt: index });
            }
            previous = questions;
        }
        assert.equal(samples[level].length, 3);
        assert.equal(new Set(samples[level].flat().map(question => question.fen)).size, 24);
    }
});

test("calibrated questions have bilingual choices and keep old question IDs resolvable", () => {
    const { quizBankQuestion } = require("../src/lib/visualQuizBank.ts");
    const previous = require("../src/data/visual-quiz-bank.json");
    const calibrated = require("../src/data/visual-quiz-calibrated.json");
    const ids = new Set();
    const diagrams = new Set();
    for (const [level, questions] of Object.entries(calibrated)) {
        for (const question of questions) {
            const game = new Chess(question.fen);
            assert.equal(game.isGameOver(), false, question.id);
            assert.equal(quizBankQuestion(question.id)?.level, level);
            assert.equal(question.choices.length, 4, question.id);
            assert.ok(question.motif, question.id);
            assert.ok(!ids.has(question.id), question.id);
            ids.add(question.id);
            const diagram = question.fen.split(" ").slice(0, 2).join(" ");
            assert.ok(!diagrams.has(diagram), question.id);
            diagrams.add(diagram);
            for (const language of [0, 1]) {
                assert.equal(new Set(question.choices.map(choice => choice[language])).size, 4, question.id);
                assert.ok(question.prompt[language] && question.explanation[language] && question.choices[question.correct][language], question.id);
            }
            const notation = question.choices.map(choice => choice[0]);
            if (notation.every(choice => /^(?:[KQRBN]?[a-h1-8x]*[a-h][1-8](?:=[QRBN])?|O-O(?:-O)?)$/.test(choice)) &&
                question.topic !== "pawnStructure") {
                const setup = /^After (.+?), which listed move/.exec(question.prompt[0])?.[1];
                for (const move of setup?.split(" ") ?? []) game.move(move.replace(/^\d+\.+/, ""));
                const legal = new Set(game.moves().map(san => san.replace(/[+#]$/, "")));
                assert.ok(notation.every(choice => legal.has(choice)), question.id);
            }
        }
        for (const question of previous[level]) {
            const saved = quizBankQuestion(question.id);
            assert.equal(saved?.level, level, question.id);
            assert.deepEqual(saved?.choices, question.choices, question.id);
            assert.equal(saved?.correct, question.correct, question.id);
        }
    }
});

test("large quiz mixes reserve exact topic matches before filling mixed sections", () => {
    const { allocateQuizSections, quizBankPool } = require("../src/lib/visualQuizBank.ts");
    const capacity = quizBankPool("expert", "plan").length;
    const sections = [{ level: "expert", topic: "", count: 48 }, { level: "expert", topic: "plan", count: capacity },
        { level: "easy", topic: "boardVision", count: 22 }];
    const result = allocateQuizSections(sections);
    assert.equal(result.ok, true);
    assert.deepEqual(result.allocated.map(section => section.length), [48, capacity, 22]);
    assert.equal(new Set(result.allocated.flat().map(question => question.id)).size, 70 + capacity);
    assert.ok(result.allocated[0].every(question => question.level === "expert" && question.topic !== "plan"));
    assert.ok(result.allocated[1].every(question => question.level === "expert" && question.topic === "plan"));
    const insufficient = allocateQuizSections([{ ...sections[1], count: capacity + 1 }]);
    assert.deepEqual(insufficient, { ok: false, index: 0, available: capacity });
    const marked = new Map(result.allocated[2].map(question => [question.id, { times: 1, lastGivenAt: Date.now() }]));
    assert.ok(allocateQuizSections([sections[2]], marked).allocated[0].every(question => !marked.has(question.id)));
});

test("Race permits one or many quiz questions while preserving the original limit on other activities", () => {
    const { validContestSectionCounts } = require("../src/lib/activityContest.ts");
    const quiz = { kind: "quiz", quizLevel: "easy", topic: "rules", count: 90 };
    const puzzle = { kind: "puzzle", topic: "", count: 40 };
    assert.ok(validContestSectionCounts([quiz, puzzle]));
    assert.ok(validContestSectionCounts([{ ...quiz, count: 1 }]));
    assert.equal(validContestSectionCounts([{ ...quiz, count: 0 }]), false);
    assert.equal(validContestSectionCounts([quiz, puzzle, { ...puzzle, count: 1 }]), false);
    assert.equal(validContestSectionCounts([{ ...puzzle, count: 1 }]), false);
});

test("opening ranges include their endpoints and individual choices use the saved line ID", () => {
    const lines = [{ id: "one", number: 1 }, { id: "three", number: 3 }, { id: "five", number: 5 }, { id: "extra", number: null }];
    const range = { mode: "range", from: 1, to: 3 };
    assert.equal(validOpeningSelection(range), true);
    assert.deepEqual(lines.filter(line => matchesOpeningSelection(line, range)).map(line => line.id), ["one", "three"]);
    assert.deepEqual(lines.filter(line => matchesOpeningSelection(line, { mode: "specific", ids: ["five", "extra"] })).map(line => line.id), ["five", "extra"]);
    assert.equal(validOpeningSelection({ mode: "range", from: 5, to: 1 }), false);
    assert.equal(validOpeningSelection({ mode: "specific", ids: [] }), false);
});

test("copied opening lines share a contest key even with different database IDs and FEN clocks", () => {
    const copy = { ...opening, id: "copy", fen: opening.fen.replace("0 1", "2 8") };
    assert.equal(contestTaskKey(copy), contestTaskKey(opening));
    assert.notEqual(contestTaskKey({ ...copy, moves: ["e2e4", "e7e5", "f1c4"] }), contestTaskKey(opening));
});
