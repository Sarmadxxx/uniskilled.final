// Study Campus library: the plain rules (which shelf, which exam), without a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { console }; ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ['studyhq-logic.js', 'studyhq-library.js']) vm.runInContext(readFileSync(new URL('../../' + f, import.meta.url), 'utf8'), ctx);
const require = createRequire(import.meta.url);
let H = ctx.StudyHQ; if (!H) H = require('../../studyhq-logic.js');
const L = ctx.StudyLibrary;
const pdf = (o) => ({ mime: 'application/pdf', name: 'x.pdf', ...o });

test('a file stands on the shelf its kind and size suggest', () => {
  assert.equal(L.shelfOf('file', pdf({ pages: 320 })), 'book');
  assert.equal(L.shelfOf('file', pdf({ pages: 12 })), 'article');
  assert.equal(L.shelfOf('file', pdf({ pages: null })), 'article');
  assert.equal(L.shelfOf('file', pdf({ name: 'STAT 201 · Lecture 9 slides.pdf', pages: 38 })), 'slide');
  assert.equal(L.shelfOf('file', { mime: 'image/jpeg', name: 'Slide' }), 'slide');
});
test('the shelf the student chose wins, and an unknown value is ignored', () => {
  assert.equal(L.shelfOf('file', pdf({ pages: 320, library: { shelf: 'thesis' } })), 'thesis');
  assert.equal(L.shelfOf('file', pdf({ pages: 320, library: { shelf: '<b>' } })), 'book');
  assert.equal(L.shelfOf('note', { library: { shelf: 'book' } }), 'note');
});
test('sources from Find sources become books, theses or articles', () => {
  const s = (type) => L.shelfOf('resource', { source_meta: { type } });
  assert.equal(s('book'), 'book'); assert.equal(s('dissertation'), 'thesis');
  for (const t of ['article', 'review', 'preprint', 'report', 'other', 'book-chapter', '']) assert.equal(s(t), 'article');
  assert.equal(L.shelfOf('resource', {}), 'article');
});
test('the exam shelf needs an exam that still lies ahead, and takes the nearest one', () => {
  const now = new Date(2026, 11, 17, 23, 30);
  assert.equal(L.nextExam([], now, H), null);
  assert.equal(L.nextExam([{ course_code: 'ECON 110', exam_date: null }], now, H), null);
  assert.equal(L.nextExam([{ course_code: 'ECON 110', exam_date: '2026-12-16' }], now, H), null);
  const e = L.nextExam([{ course_code: 'ECON 110', exam_date: '2027-01-10' }, { course_code: 'STAT 201', exam_date: '2026-12-26' }], now, H);
  assert.equal(e.key, 'stat201'); assert.equal(e.days, 9); assert.equal(e.label, 'STAT 201');
  assert.equal(L.nextExam([{ course_code: 'CS 102', exam_date: '2026-12-17' }], now, H).days, 0);
});
test('author lines stay short', () => {
  const a = (...n) => L.authorsOf({ authors: n.map((family) => ({ family })) });
  assert.equal(a(), ''); assert.equal(a('Nash'), 'Nash'); assert.equal(a('Casella', 'Berger'), 'Casella & Berger'); assert.equal(a('A', 'B', 'C'), 'A et al.');
  assert.equal(L.authorsOf(null), '');
});
