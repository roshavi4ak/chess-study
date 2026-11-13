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
    assert.equal(invalidations.length, 4);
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
