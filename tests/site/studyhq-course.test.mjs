// Study Campus, one course (studyhq-course.js): the order of "What to do now".
// Run: node --test tests/site/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
for (const f of ['studyhq-logic.js', 'studyhq-course.js']) vm.runInNewContext(readFileSync(new URL('../../' + f, import.meta.url), 'utf8'), { window, globalThis: window });
const H = window.StudyHQ, now = new Date(2026, 10, 27, 15, 0), day = (n) => H.iso(H.addDays(H.startOfDay(now), n));
const work = (id, n, o = {}) => ({ id, kind: 'task', title: id, status: 'todo', due_at: n == null ? null : new Date(2026, 10, 27 + n, 12).toISOString(), ...o });
const ids = (o) => [...window.StudyCourse.todo({ H, now, ...o }).map((x) => x.id)].join();

test('late first, then by date, work without a date last; finished work is not listed', () => {
  assert.equal(ids({ work: [work('none', null), work('soon', 2), work('late', -1), work('done', -5, { status: 'done' }), work('older', -4), work('today', 0)] }), 'older,late,today,soon,none');
});
test('revision steps join the list until the exam is over', () => {
  const tasks = [{ id: 's1', topic: 'A', day: day(1) }, { id: 's2', topic: 'B', day: day(-2) }, { id: 's3', topic: 'C', day: day(0), done_at: day(0) }];
  assert.equal(ids({ work: [work('w', 0)], exams: [{ x: { title: 'Midterm', exam_date: day(5) }, tasks }] }), 's2,w,s1');
  assert.equal(ids({ exams: [{ x: { title: 'Midterm', exam_date: day(-1) }, tasks }] }), '');
});
