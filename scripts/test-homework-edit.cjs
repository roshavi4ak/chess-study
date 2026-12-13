/* eslint-disable @typescript-eslint/no-require-imports -- Exercise real forms and cards with persistence/navigation boundaries mocked. */
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const { test, beforeEach, afterEach } = require('node:test');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/bg/challenges' });
for (const key of ['window', 'self', 'document', 'navigator', 'HTMLElement', 'Node', 'Event', 'FormData']) Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { render, screen, fireEvent, waitFor, cleanup } = require('@testing-library/react');
const { NextIntlClientProvider } = require('next-intl');
let calls = [], pushes = [], failure;
let row;
const invalidations = [];
const db = { assignment: { findFirst: async ({ where }) => row && Object.entries(where).every(([key, value]) => row[key] === value) ? row : null, updateMany: async ({ where, data }) => { if (!row || !Object.entries(where).every(([key, value]) => row[key] === value)) return { count: 0 }; Object.assign(row, data); return { count: 1 }; } }, practice: { findUnique: async () => ({ id: 'italian' }) } };
const boundaries = {
    'next/navigation': { useRouter: () => ({ refresh() {}, push(href) { pushes.push(href); } }) },
    '@/i18n/navigation': { Link: ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children) },
    '@/lib/db': { prisma: db },
    'next/cache': { revalidatePath: path => invalidations.push(path) },
    '@/lib/clubAccess': { requireCoach: async () => ({ coachId: 'coach', clubId: 'club' }), isStudentOfClub: async (_, id) => id === 'student' },
    '@/lib/progressHistory': {},
    '@/lib/studentSummary': {},
};
const cache = new Map();
function loadSource(file) {
    const base = path.isAbsolute(file) ? file : path.resolve(__dirname, file);
    const filename = fs.existsSync(base) ? base : ['.ts', '.tsx'].map(ext => base + ext).find(candidate => fs.existsSync(candidate));
    if (filename.endsWith('.json')) return require(filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = new Module(filename, module); mod.filename = filename; cache.set(filename, mod); mod.paths = Module._nodeModulePaths(path.dirname(filename));
    const original = mod.require.bind(mod);
    mod.require = name => Object.hasOwn(boundaries, name) ? boundaries[name] : name.startsWith('@/') ? loadSource(path.resolve(__dirname, '../src', name.slice(2))) : name.startsWith('./') ? loadSource(path.resolve(path.dirname(filename), name)) : original(name);
    mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
    return mod.exports;
}

const actions = loadSource('../src/app/actions/assignments.ts');
boundaries['@/app/actions/assignments'] = Object.fromEntries(['createAssignment', 'updateAssignment'].map(name => [name, async (...args) => { calls.push([name, ...args]); if (failure) throw new Error(failure); }]));
const AssignmentForm = loadSource('../src/components/AssignmentForm.tsx').default;
const { getAssignmentProgress } = loadSource('../src/lib/assignments.ts');
const messages = Object.fromEntries(['en', 'bg'].map(locale => [locale, require(`../messages/${locale}.json`)]));
const initialData = { id: 'homework', studentId: 'student', kind: 'PRACTICE', practiceId: 'italian', target: 5, dueOn: '2099-11-09', note: 'Original note' };
const options = { students: [{ id: 'student', name: 'Anna' }], practices: [{ id: 'italian', name: 'Italian game' }], tags: ['fork'], defaultDueOn: '2099-11-09', minDueOn: '2099-11-02' };
beforeEach(() => { calls = []; pushes = []; failure = null; invalidations.length = 0; row = { ...initialData, coachId: 'coach', clubId: 'club', dueOn: new Date('2099-11-09T00:00:00Z'), createdAt: new Date('2026-10-01T00:00:00Z') }; });
afterEach(cleanup);
for (const locale of ['en', 'bg']) {
    const t = messages[locale].CoachHomework;
    function show(data = initialData) { return render(React.createElement(NextIntlClientProvider, { locale, messages: messages[locale], timeZone: 'Europe/Sofia' }, React.createElement(AssignmentForm, { ...options, initialData: data }))); }
    test(`${locale}: edit prefills homework and saves the new date on the same assignment`, async () => {
        show();
        assert.equal(screen.getByLabelText(t.forWhom).value, 'student');
        assert.equal(screen.getByLabelText(t.practice).value, 'italian');
        assert.equal(screen.getByLabelText(t.targetLines).value, '5');
        assert.equal(screen.getByLabelText(t.note).value, 'Original note');
        assert.equal(screen.getByLabelText(t.dueOn).value, '2099-11-09');
        fireEvent.change(screen.getByLabelText(t.dueOn), { target: { value: '2099-11-15' } });
        fireEvent.click(screen.getByRole('button', { name: t.saveChanges }));
        await waitFor(() => assert.equal(calls.length, 1));
        assert.equal(calls[0][0], 'updateAssignment');
        assert.equal(calls[0][1], 'homework');
        assert.equal(calls[0][2].dueOn, '2099-11-15');
        await waitFor(() => assert.deepEqual(pushes, [`/${locale}/coach/assignments`]));
    });
    test(`${locale}: failed updates retain edits and cancellation links to homework`, async () => {
        failure = 'Unable to save';
        show();
        fireEvent.change(screen.getByLabelText(t.note), { target: { value: 'Keep this edit' } });
        fireEvent.click(screen.getByRole('button', { name: t.saveChanges }));
        await waitFor(() => assert.equal(screen.getByRole('alert').textContent, failure));
        assert.equal(screen.getByLabelText(t.note).value, 'Keep this edit');
        assert.equal(pushes.length, 0);
        assert.equal(screen.getByRole('link', { name: t.cancel }).getAttribute('href'), '/coach/assignments');
    });
}
test('rescheduling preserves identity, assignment time and completed work and refreshes all homework views', async () => {
    const createdAt = row.createdAt;
    await actions.updateAssignment('homework', { ...initialData, dueOn: '2099-11-15' });
    assert.equal(row.id, 'homework');
    assert.equal(row.createdAt, createdAt);
    assert.equal(row.dueOn.toISOString(), '2099-11-15T00:00:00.000Z');
    const progress = getAssignmentProgress({ ...row, dueOn: '2099-11-15' }, [{ practiceId: 'italian', nodeId: 'line', status: 'COMPLETED', createdAt: new Date('2026-10-02') }], [], '2099-11-10');
    assert.equal(progress.done, 1);
    assert.equal(progress.overdue, false);
    assert.deepEqual(invalidations, [
        "/[locale]/coach/assignments", "/[locale]/coach/students/[id]",
        "/[locale]/coach/dashboard", "/[locale]/dashboard", "/[locale]/homework",
    ]);
});
test('edit access and writes reject foreign coaches, clubs and unknown assignments', async () => {
    for (const override of [{ coachId: 'other' }, { clubId: 'other' }, { id: 'other' }]) {
        const original = { ...row }; Object.assign(row, override);
        assert.equal(await actions.getAssignmentForEdit('homework'), null);
        await assert.rejects(actions.updateAssignment('homework', initialData), /Unauthorized/);
        row = original;
    }
});
test('expired homework can keep its date for note edits or be extended', async () => {
    row.dueOn = new Date('2020-01-01');
    await actions.updateAssignment('homework', { ...initialData, dueOn: '2020-01-01', note: 'Updated' });
    assert.equal(row.note, 'Updated');
    await actions.updateAssignment('homework', { ...initialData, dueOn: '2099-12-01' });
    assert.equal(row.dueOn.toISOString().slice(0, 10), '2099-12-01');
});
test('invalid dates, targets, kinds and foreign recipients never change stored homework', async () => {
    for (const override of [{ dueOn: '2099-02-31' }, { dueOn: 'invalid' }, { dueOn: '2020-01-02' }, { target: 0 }, { kind: 'UNKNOWN' }, { studentId: 'foreign' }]) {
        const original = structuredClone(row);
        await assert.rejects(actions.updateAssignment('homework', { ...initialData, ...override }));
        assert.deepEqual(row, original);
    }
});

test('changing homework type, target and audience normalizes task fields without resetting assignment time', async () => {
    const createdAt = row.createdAt;
    await actions.updateAssignment('homework', { ...initialData, studentId: null, kind: 'PUZZLE_THEME', tag: 'fork', target: 12 });
    assert.equal(row.studentId, null);
    assert.equal(row.kind, 'PUZZLE_THEME');
    assert.equal(row.practiceId, null);
    assert.equal(row.tag, 'fork');
    assert.equal(row.target, 12);
    assert.equal(row.createdAt, createdAt);
    const { CURRICULUM } = loadSource('../src/lib/curriculum.ts');
    await actions.updateAssignment('homework', { ...initialData, kind: 'LEVEL', tag: CURRICULUM[0].id, target: 20 });
    assert.equal(row.kind, 'LEVEL');
    assert.equal(row.target, 1);
    assert.equal(row.practiceId, null);
});


test('activity homework validates and preserves the chosen activity', async () => {
    await actions.updateAssignment('homework', { ...initialData, kind: 'ACTIVITY', tag: 'NOTATION', target: 4 });
    assert.equal(row.kind, 'ACTIVITY');
    assert.equal(row.tag, 'NOTATION');
    assert.equal(row.target, 4);
    assert.equal(row.practiceId, null);
    const original = structuredClone(row);
    await assert.rejects(actions.updateAssignment('homework', { ...initialData, kind: 'ACTIVITY', tag: 'INVALID' }), /Choose an activity/);
    assert.deepEqual(row, original);
});

test('visual quiz homework opens the chosen difficulty and counts only matching new attempts', async () => {
    const { HOMEWORK_ACTIVITIES } = loadSource('../src/lib/assignments.ts');
    await actions.updateAssignment('homework', { ...initialData, kind: 'ACTIVITY', tag: 'quiz:very-hard', target: 3 });
    assert.equal(row.target, 1);
    assert.equal(HOMEWORK_ACTIVITIES[row.tag], '/fun/visual-quiz?level=very-hard');
    const assignment = { ...row, dueOn: '2099-11-09' };
    const session = { kind: 'VISUAL_QUIZ', key: 'quiz:very-hard', score: 0, won: null, createdAt: new Date('2026-10-02') };
    const progress = sessions => getAssignmentProgress(assignment, [], [], '2026-10-02', sessions);
    assert.equal(progress([{ ...session, key: 'quiz:easy' }, { ...session, createdAt: new Date('2026-09-30') }, { ...session, kind: 'MINIGAME' }]).done, 0);
    assert.equal(progress([{ ...session, key: 'quiz:very-hard:other-assignment' }, { ...session, key: 'quiz:very-hard:practice' }]).done, 0);
    assert.equal(progress([{ ...session, key: `quiz:very-hard:${row.id}` }]).complete, true);
    assert.equal(progress([session]).complete, true);
});

test('a configured homework mix saves its sections and counts only its own mix result', async () => {
    const { homeworkActivityHref } = loadSource('../src/lib/assignments.ts');
    const input = { ...initialData, kind: 'ACTIVITY', tag: 'quiz:custom', quizSections: [{ level: 'easy', topic: 'boardVision', count: 48 }, { level: 'expert', topic: 'plan', count: 5 }] };
    await actions.updateAssignment('homework', input);
    assert.deepEqual(row.quizMix.sections, input.quizSections);
    assert.equal(homeworkActivityHref(row.tag, row.id), '/fun/visual-quiz?assignment=homework');
    const revision = row.quizMix.revision;
    await actions.updateAssignment('homework', { ...input, note: 'New note' });
    assert.equal(row.quizMix.revision, revision);
    const session = { kind: 'VISUAL_QUIZ', key: `quiz:custom:${row.id}:${revision}`, score: 53, won: null, createdAt: new Date('2026-10-02') };
    const progress = () => getAssignmentProgress({ ...row, dueOn: '2099-11-09' }, [], [], '2026-10-02', [session]);
    assert.equal(progress().complete, true);
    const oversized = await actions.updateAssignment('homework', { ...input, quizSections: [{ level: 'expert', topic: 'plan', count: 9000 }] });
    assert.equal(oversized.shortage.section, 1);
    assert.equal(row.quizMix.revision, revision);
    await actions.updateAssignment('homework', { ...input, quizSections: [{ level: 'hard', topic: 'threat', count: 20 }] });
    assert.notEqual(row.quizMix.revision, revision);
    assert.equal(progress().complete, false);
});

test('the homework editor prefills and submits counts, topics and difficulties independently', async () => {
    const quizSections = [{ level: 'easy', topic: 'boardVision', count: 15 }, { level: 'expert', topic: 'plan', count: 6 }];
    render(React.createElement(NextIntlClientProvider, { locale: 'en', messages: messages.en }, React.createElement(AssignmentForm, {
        ...options, initialData: { ...initialData, kind: 'ACTIVITY', tag: 'quiz:custom', quizSections },
    })));
    const counts = screen.getAllByRole('spinbutton', { name: 'Questions' });
    assert.deepEqual(counts.map(input => Number(input.value)), [15, 6]);
    fireEvent.change(counts[0], { target: { value: '55' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => assert.equal(calls.length, 1));
    assert.deepEqual(calls[0][2].quizSections, [{ ...quizSections[0], count: 55 }, quizSections[1]]);
});

test('visual quiz diagrams, translations and scores are valid at every difficulty', () => {
    const { Chess } = require('chess.js');
    const { VISUAL_QUIZ_QUESTIONS, scoreVisualQuiz } = loadSource('../src/lib/visualQuiz.ts');
    for (const [level, questions] of Object.entries(VISUAL_QUIZ_QUESTIONS)) {
        const solutions = questions.map(question => question.correct);
        assert.equal(scoreVisualQuiz(level, solutions), questions.length);
        assert.equal(scoreVisualQuiz(level, solutions.map(choice => (choice + 1) % 4)), 0);
        assert.equal(scoreVisualQuiz(level, solutions.slice(1)), null);
        for (const locale of ['en', 'bg']) {
            assert.ok(messages[locale].CoachHomework[`activity_quiz:${level}`]);
            assert.ok(messages[locale].VisualQuiz[`level_${level}`]);
        }
        for (const question of questions) {
            const game = new Chess(question.fen);
            assert.notEqual(game.findPiece({ color: game.turn() === 'w' ? 'b' : 'w', type: 'k' }).length, 0);
            assert.equal(question.choices.length, 4);
            assert.ok(question.choices.every(choice => choice.length === 2 && choice.every(Boolean)));
            if (question.topic === 'bestMove') assert.doesNotThrow(() => game.move(question.choices[question.correct][0]));
        }
    }
    const castling = new Chess(VISUAL_QUIZ_QUESTIONS.medium[0].fen);
    assert.ok(castling.moves().includes('O-O-O'));
    assert.ok(!castling.moves().includes('O-O'));
    assert.ok(new Chess(VISUAL_QUIZ_QUESTIONS.medium[2].fen).isStalemate());
    const sacrifice = new Chess(VISUAL_QUIZ_QUESTIONS.hard[0].fen);
    sacrifice.move('Qg8+');
    assert.deepEqual(sacrifice.moves(), ['Rxg8']);
    sacrifice.move('Rxg8');
    sacrifice.move('Nf7#');
    assert.ok(sacrifice.isCheckmate());
});

test('assigned quiz keeps its difficulty, explains each answer and submits the completed round', async () => {
    const submissions = [];
    boundaries['react-chessboard'] = { Chessboard: ({ options }) => React.createElement('div', { 'data-testid': 'board', 'data-position': options.position }) };
    boundaries['@/app/actions/visualQuiz'] = { saveVisualQuiz: async (...args) => { submissions.push(args); return { status: 'saved' }; } };
    const previousAnimationFrame = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = callback => callback();
    try {
        const VisualQuiz = loadSource('../src/components/VisualQuiz.tsx').default;
        const { VISUAL_QUIZ_QUESTIONS } = loadSource('../src/lib/visualQuiz.ts');
        render(React.createElement(NextIntlClientProvider, { locale: 'en', messages: messages.en }, React.createElement(VisualQuiz, { assignedLevel: 'expert' })));
        assert.ok(screen.getByText('Assigned difficulty: Expert'));
        assert.equal(screen.queryByRole('combobox'), null);
        const questions = VISUAL_QUIZ_QUESTIONS.expert;
        for (const [index, question] of questions.entries()) {
            assert.equal(screen.getByTestId('board').getAttribute('data-position'), question.fen);
            fireEvent.click(screen.getByRole('button', { name: question.choices[question.correct][0] }));
            assert.ok(screen.getByText(question.explanation[0]));
            fireEvent.click(screen.getByRole('button', { name: index === questions.length - 1 ? 'Finish quiz' : 'Next question' }));
        }
        assert.ok(screen.getByRole('heading', { name: '4 of 4 correct' }));
        await screen.findByText('Result saved.');
        assert.equal(submissions.length, 1);
        assert.equal(submissions[0][0], 'expert');
        assert.deepEqual(submissions[0][2], questions.map(question => question.correct));
    } finally {
        globalThis.requestAnimationFrame = previousAnimationFrame;
    }
});

test('guests play eight calibrated questions and get a different round on replay', () => {
    boundaries['react-chessboard'] = { Chessboard: ({ options }) => React.createElement('div', { 'data-testid': 'board', 'data-position': options.position }) };
    const previousAnimationFrame = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = callback => callback();
    try {
        const VisualQuiz = loadSource('../src/components/VisualQuiz.tsx').default;
        const { guestQuizRounds } = loadSource('../src/lib/visualQuizBank.ts');
        const guestRounds = guestQuizRounds();
        render(React.createElement(NextIntlClientProvider, { locale: 'en', messages: messages.en }, React.createElement(VisualQuiz, { guestRounds })));
        fireEvent.change(screen.getByRole('combobox'), { target: { value: 'very-hard' } });
        const [first, second] = guestRounds['very-hard'];
        for (const [index, question] of first.entries()) {
            assert.equal(screen.getByTestId('board').getAttribute('data-position'), question.fen);
            fireEvent.click(screen.getByRole('button', { name: question.choices[question.correct][0] }));
            fireEvent.click(screen.getByRole('button', { name: index === 7 ? 'Finish quiz' : 'Next question' }));
        }
        assert.ok(screen.getByRole('heading', { name: '8 of 8 correct' }));
        fireEvent.click(screen.getByRole('button', { name: 'New round' }));
        assert.equal(screen.getByTestId('board').getAttribute('data-position'), second[0].fen);
    } finally {
        globalThis.requestAnimationFrame = previousAnimationFrame;
    }
});

test('quiz submission computes the score server-side and retries with the same record id', async () => {
    let userId = 'student';
    const records = new Map();
    boundaries['@/auth'] = { auth: async () => userId ? { user: { id: userId } } : null };
    db.playSession = { createMany: async ({ data, skipDuplicates }) => {
        assert.equal(skipDuplicates, true);
        for (const entry of data) {
            if (!records.has(entry.id)) records.set(entry.id, entry);
        }
    } };
    try {
        const { saveVisualQuiz } = loadSource('../src/app/actions/visualQuiz.ts');
        const id = '109c2272-7318-4927-b746-ce3a6a87c9f8';
        await assert.rejects(saveVisualQuiz('unknown', id, [1, 3, 0, 2]), /Invalid quiz/);
        await assert.rejects(saveVisualQuiz('easy', id, [1, 3, 0]), /Invalid quiz answers/);
        assert.deepEqual(await saveVisualQuiz('easy', id, [1, 3, 0, 0]), { status: 'saved' });
        await saveVisualQuiz('easy', id, [1, 3, 0, 0]);
        assert.equal(records.size, 1);
        assert.deepEqual([...records.values()].map(({ userId, kind, key, score }) => ({ userId, kind, key, score })), [
            { userId: 'student', kind: 'VISUAL_QUIZ', key: 'quiz:easy:sample', score: 3 },
        ]);
        userId = null;
        assert.deepEqual(await saveVisualQuiz('easy', id, [1, 3, 0, 2]), { status: 'signed-out' });
        assert.equal(records.size, 1);
    } finally {
        delete boundaries['@/auth'];
        delete db.playSession;
    }
});
