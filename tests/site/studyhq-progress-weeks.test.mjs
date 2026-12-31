// Study Campus, My progress (studyhq-progress.js): which week each finished thing, open deadline and exam stands in.
// Run: node --test tests/site/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
for (const f of ['studyhq-logic.js', 'studyhq-progress.js']) vm.runInNewContext(readFileSync(new URL('../../' + f, import.meta.url), 'utf8'), { window, globalThis: window });
const H = window.StudyHQ, now = new Date(2026, 10, 27, 15, 0); // a Friday
const at = (n) => new Date(2026, 10, 27 + n, 12).toISOString(), day = (n) => H.iso(H.addDays(H.startOfDay(now), n));
const read = (o = {}) => window.StudyProgress.weeks({ H, now, items: [], exams: [], tasksByExam: {}, sessions: [], log: [], ...o });
const term = { start: new Date(2026, 9, 12), end: new Date(2027, 1, 5) };
const task = (n, o = {}) => ({ id: 't' + n, kind: 'task', title: 'Task', status: 'done', done_at: at(n), course_label: 'STAT 201', ...o });

test('a term gives one column per week, with this week marked', () => {
  const w = read({ term });
  assert.equal(w.length, 17); assert.equal(w[0].key, '2026-10-12'); assert.equal(w.filter((x) => x.state === 'now').length, 1);
  assert.equal(w.find((x) => x.state === 'now').n, 7); assert.equal(w[7].state, 'ahead');
});

test('finished work, open deadlines and exams stand in their own week', () => {
  const w = read({ term, items: [task(0), task(-7), { id: 'a', kind: 'assignment', title: 'Lab', status: 'todo', due_at: at(-1) }, { id: 'b', kind: 'assignment', title: 'Essay', status: 'todo', due_at: at(7) }],
    exams: [{ id: 'x', title: 'Midterm', course_code: 'STAT 201', exam_date: day(10) }, { id: 'y', title: 'Quiz', exam_date: day(-7) }] });
  const [last, here, next, after] = w.slice(5, 9);
  assert.equal(last.done.length, 1); assert.equal(last.exams[0].past, true);
  assert.equal(here.done.length, 1); assert.equal(here.open[0].late, true);
  assert.equal(next.open[0].late, false); assert.equal(after.exams[0].title, 'Midterm');
});

test('the clock change in October does not move a week', () => {
  const w = read({ term }); w.forEach((x) => { assert.equal(x.start.getDay(), 1); assert.equal(x.start.getHours(), 0); });
});

test('without term dates: at least three weeks back and four ahead, longer when there is something to show', () => {
  assert.equal(read().length, 8);
  const w = read({ items: [task(-40)], exams: [{ id: 'x', title: 'Final', exam_date: day(60) }] });
  assert.equal(w[0].done.length, 1); assert.equal(w[w.length - 1].exams.length, 1);
  assert.equal(read({ items: [task(-300)] }).length, 8);
});

const plan = (o = {}) => window.StudyProgress.plan({ H, now, items: [], exams: [], tasksByExam: {}, term, ...o });
const work = (due, done, o = {}) => ({ id: 'w' + due + done, kind: 'assignment', title: 'W', status: done == null ? 'todo' : 'done', due_at: at(due), done_at: done == null ? null : at(done), course_label: 'STAT 201', ...o });
test('plan: behind, on plan and ahead come from dates only', () => {
  assert.equal(plan({ items: [work(-3), work(-2, -2), work(5)] }).gap, -1);
  assert.equal(plan({ items: [work(-2, -1)] }).gap, 0);
  assert.equal(plan({ items: [work(-2, -2), work(6, -1)] }).gap, 1);
  assert.equal(plan({ items: [work(0)] }).gap, 0, 'due today and open is not late yet');
  assert.equal(plan({ items: [work(-9, -1)] }).did.length, 1);
});
test('plan: revision days count for their course, work without a date does not', () => {
  const p = plan({ items: [work(1), { id: 'n', kind: 'task', title: 'No date', status: 'todo' }], exams: [{ id: 'x', title: 'Midterm', course_code: 'ECON 110', exam_date: day(9) }], tasksByExam: { x: [{ day: day(-1), done_at: at(-1) }, { day: day(2) }] } });
  assert.equal(p.total, 3); assert.equal(p.undated, 1); assert.equal(p.courses.econ110.done, 1); assert.equal(p.courses.stat201.total, 1);
});
test('plan: the figure shows the weeks with entries and keeps the term’s week numbers', () => {
  const p = plan({ items: [work(-3)] }); assert.equal(H.iso(p.from), '2026-11-16'); assert.equal(p.week, 6); assert.ok((p.to - p.from) / 864e5 >= 48);
  assert.equal(plan({ term: null, items: [work(-3)] }).week, null);
});
