// Study Campus, My progress (studyhq-progress.js): what counts as late.
// Run: node --test tests/site/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
for (const f of ['studyhq-logic.js', 'studyhq-progress.js']) vm.runInNewContext(readFileSync(new URL('../../' + f, import.meta.url), 'utf8'), { window, globalThis: window });
const H = window.StudyHQ, now = new Date(2026, 10, 27, 15, 0);
const at = (n, h = 12) => new Date(2026, 10, 27 + n, h).toISOString(), day = (n) => H.iso(H.addDays(H.startOfDay(now), n));
const late = (o) => window.StudyProgress.late({ H, now, ...o }), work = (n, o = {}) => ({ id: 'w' + n, kind: 'assignment', title: 'W' + n, status: 'todo', due_at: at(n), course_label: 'STAT 201', ...o });

test('late: open work from yesterday or before, oldest first; today, done and undated work is not late', () => {
  const l = late({ items: [work(-1), work(-4), work(0, { due_at: at(0, 9) }), work(3), work(-2, { status: 'done' }), { id: 'n', kind: 'task', title: 'No date', status: 'todo' }, work(-3, { kind: 'note' })] });
  assert.deepEqual([...l.map((x) => [x.id, x.days].join())], ['w-4,4', 'w-1,1']);
});
test('late: revision steps count until the exam is over', () => {
  const steps = { x: [{ id: 's1', topic: 'Sampling', day: day(-1) }, { id: 's2', topic: 'Tests', day: day(-2), done_at: at(-2) }, { id: 's3', topic: 'More', day: day(0) }] };
  assert.deepEqual([...late({ exams: [{ id: 'x', title: 'Midterm', course_code: 'STAT 201', exam_date: day(5) }], tasksByExam: steps }).map((x) => x.key + x.id)], ['stat201s1']);
  assert.equal(late({ exams: [{ id: 'x', title: 'Midterm', exam_date: day(-1) }], tasksByExam: steps }).length, 0);
});
