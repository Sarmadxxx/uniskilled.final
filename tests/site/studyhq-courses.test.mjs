// Study Campus, My courses (studyhq-courses-logic.js): health, readiness, moons, filters and semesters.
// Run: node --test tests/site/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
for (const f of ['studyhq-logic.js', 'studyhq-courses-logic.js']) vm.runInNewContext(readFileSync(new URL('../../' + f, import.meta.url), 'utf8'), { window, globalThis: window });
const L = window.StudyCoursesLogic, H = window.StudyHQ;
const now = new Date(2026, 10, 27, 15, 0);
const day = (n) => H.iso(H.addDays(H.startOfDay(now), n));
const at = (n, h = 12) => new Date(2026, 10, 27 + n, h).toISOString();
const work = (n, o = {}) => ({ id: 'w' + n, kind: 'assignment', title: 'Work ' + n, status: 'todo', due_at: at(n), course_label: 'STAT 201', ...o });
const exam = (n) => ({ id: 'x', title: 'Final', course_code: 'STAT 201', exam_date: day(n) });
const make = (o = {}) => ({ key: 'stat201', label: 'STAT 201', items: [], exams: [], sessions: [], ...o });
const read = (c, i = {}) => L.course(make(c), { now, ...i });
const step = (n, done, topic = 'T') => ({ day: day(n), topic, done_at: done ? at(n) : null });

test('health: every verdict has a reason, and nothing is judged without records', () => {
  assert.equal(read().health.state, 'new');
  assert.equal(read({ items: [work(9)] }).health.state, 'ok');
  const late = read({ items: [work(-2), work(9)] });
  assert.equal(late.health.state, 'now');
  assert.deepEqual({ ...late.health.reasons[0] }, { level: 'now', k: 'late', title: 'Work -2', days: 2, id: 'w-2' });
  assert.equal(read({ items: [work(1)] }).health.reasons[0].k, 'unstarted');
  assert.equal(read({ items: [work(1, { status: 'doing' })] }).health.state, 'ok');
  assert.equal(read({ items: [work(2, { estimate_min: 600, status: 'doing' })] }).health.reasons[0].k, 'tight');
});

test('health: exams without a plan, slipped steps and finished courses', () => {
  assert.equal(read({ exams: [exam(30)] }).health.state, 'ok');
  assert.equal(read({ exams: [exam(15)] }).health.state, 'behind');
  assert.equal(read({ exams: [exam(5)] }).health.state, 'now');
  assert.equal(read({ exams: [exam(15)] }, { tasksByExam: { x: [step(-1, false), step(3)] } }).health.reasons[0].k, 'missed');
  assert.equal(read({ exams: [exam(15)] }, { tasksByExam: { x: [step(-1, true), step(3)] } }).health.state, 'ok');
  assert.equal(read({ exams: [exam(-3)] }).health.state, 'done');
  assert.equal(read({ exams: [exam(-3)], items: [work(4)] }).health.state === 'done', false);
});

test('moons: closer when sooner, late ones touch, order is by date', () => {
  const d = [-3, 0, 1, 3, 7, 14, 30, 42, 200].map(L.moonAt);
  for (let i = 1; i < d.length; i++) assert.ok(d[i] >= d[i - 1]);
  assert.equal(d[0], 0); assert.equal(d.at(-1), 1);
  const c = read({ items: [work(9), work(-1), work(2, { status: 'done' }), { id: 'n', kind: 'note', title: 'n' }], exams: [exam(4), { ...exam(-9), id: 'old' }] });
  assert.deepEqual([...c.deadlines].map((x) => [x.days, x.late, x.exam]), [[-1, true, false], [4, false, true], [9, false, false]]);
});

test('readiness: shown only with two of three sources, weights shared between those present', () => {
  const note = { id: 'n1', kind: 'note', title: 'Sampling', body: 'Q: a?\nA: b', course_label: 'STAT 201' };
  const card = H.parseCards(note)[0].id, states = { [card]: { reviews: 8, right: 6 }, 'file:f1:abc': { reviews: 2, right: 0 }, 'file:other:abc': { reviews: 90, right: 90 } };
  const files = [{ id: 'f1', name: 'Hypothesis tests.pdf', course_label: 'STAT 201' }, { id: 'other', name: 'Regression.pdf', course_label: 'ECON 110' }];
  const one = read({ items: [note] }, { cardStates: states, files });
  assert.equal(one.readiness.score, null);
  const syllabus = { weeks: [{ n: 1, title: 'Sampling' }, { n: 2, title: 'Hypothesis tests' }, { n: 3, title: 'Regression' }, { n: 4, title: 'Correlation' }] };
  const two = read({ items: [note], syllabus }, { cardStates: states, files });
  assert.deepEqual([...two.readiness.parts].map((p) => p.pct), [60, null, 50]);      // another course's file and answers do not count
  assert.equal(two.readiness.score, Math.round((60 * .4 + 50 * .3) / .7));
  const few = read({ items: [note], syllabus }, { cardStates: { [card]: { reviews: 2, right: 2 } } });
  assert.equal(few.readiness.parts[0].pct, null);
});

test('continue studying: the latest of a book, a note, an open quiz and started work', () => {
  const files = [{ id: 'f', name: 'Book.pdf', course_label: 'STAT 201', pages: 100, library: { page: 40, opened: at(-2) } }, { id: 'g', name: 'Done.pdf', course_label: 'STAT 201', pages: 10, library: { page: 10, opened: at(0) } }];
  const items = [{ id: 'n', kind: 'note', title: 'Note #tag', created_at: at(-4), course_label: 'STAT 201' }];
  assert.deepEqual({ ...read({ items }, { files }).resume }, { at: at(-2), k: 'file', id: 'f', title: 'Book', page: 40, pages: 100 });
  assert.equal(read({ items }).resume.title, 'Note');
  assert.equal(read({ items }, { files, quizzes: [{ ck: 'stat201', at: at(-1), qs: [1, 2, 3], ans: [{}, null, null] }] }).resume.k, 'quiz');
  assert.equal(read().resume, null);
});

test('order and filters', () => {
  const a = read({ key: 'a', label: 'A', items: [work(9)] }), b = read({ key: 'b', label: 'B', items: [work(-1)] }), c = read({ key: 'c', label: 'C', exams: [exam(40)] }), d = read({ key: 'd', label: 'D', archived: true });
  assert.deepEqual([...L.order([a, d, c, b])].map((x) => x.key), ['b', 'a', 'c', 'd']);
  const by = (k) => [a, b, c, d].filter(L.FILTERS[k]).map((x) => x.key);
  assert.deepEqual([by('all'), by('late'), by('due'), by('exam'), by('done')], [['a', 'b', 'c'], ['b'], ['a'], ['c'], ['d']]);
});

test('archiving: open and finished work steps aside, notes stay, and it all comes back', () => {
  const items = [work(3), { id: 'n', kind: 'note', course_label: 'STAT 201' }, work(4, { course_label: 'ECON 110' })];
  const p = L.splitWork(items, { stat201: 1 });
  assert.deepEqual([[...p.here].map((i) => i.id), [...p.held].map((i) => i.id)], [['n', 'w4'], ['w3']]);
  assert.equal(L.splitWork(p.here.concat(p.held), {}).here.length, 3);
});
