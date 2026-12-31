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
