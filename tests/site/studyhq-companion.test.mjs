// Study Campus AI companion (studyhq-companion.js): the launch version uses no AI service.
// Checks the mistake notebook, the Explain it back word check, honest file states and escaping.
// Run: node --test tests/site/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
const document = { getElementById: () => null, createElement: () => ({}), head: { appendChild() {} }, documentElement: { lang: 'en' } };
const ctx = { window, globalThis: window, document };
vm.runInNewContext(readFileSync(new URL('../../studyhq-logic.js', import.meta.url), 'utf8'), ctx);
vm.runInNewContext(readFileSync(new URL('../../studyhq-companion.js', import.meta.url), 'utf8'), ctx);
const H = window.StudyHQ, C = window.StudyCompanion;

const note = { id: 'n1', kind: 'note', title: 'Confidence intervals', course_label: 'STAT 201',
  body: 'A confidence interval gives a range for the population mean. Larger sample size makes the interval narrower. The confidence level describes repeated sampling.\nQ: What does 95% mean?\nA: In repeated sampling 95 of 100 intervals contain the mean.' };
const cards = H.parseCards(note);
function api(over = {}) {
  return Object.assign({
    H, S: { items: [note], files: [], courses: { list: [{ key: H.courseKey('STAT 201'), label: 'STAT 201' }] }, cardStates: {} },
    T: (k, en, v) => String(en).replace(/\{\{(\w+)\}\}/g, (m, x) => (v && x in v ? v[x] : m)),
    esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
    courseTag: (l) => l || '', tutorHref: (k) => 'course.html?c=' + k, learn: () => ({ queue: { total: 0 } }), allCards: () => cards, render() {}, toast() {}
  }, over);
}

test('mistake notebook: missed and not yet known; known or never missed stays out', () => {
  const a = api();
  const id = cards[0].id;
  a.S.cardStates = { [id]: { box: 1, reviews: 2, right_n: 1 } };
  assert.equal(C._mistakes(a).length, 1);
  a.S.cardStates = { [id]: { box: 3, reviews: 4, right_n: 3 } };            // known well now
  assert.equal(C._mistakes(a).length, 0);
  a.S.cardStates = { [id]: { box: 2, reviews: 2, right_n: 2 } };            // never missed
  assert.equal(C._mistakes(a).length, 0);
  a.S.cardStates = { [id]: { box: 1, reviews: 1, right: 0 } };              // state written this session (right, not right_n)
  assert.equal(C._mistakes(a).length, 1);
});

test('explain it back: compares with the notes on the topic, not with the topic words', () => {
  const r = C._compare(api(), 'confidence interval', 'It is a range for the mean from repeated sampling.', '');
  assert.equal(r.sources.length, 1);
  assert.ok(r.used.includes('range'));
  assert.ok(r.missed.includes('population') && r.missed.includes('narrower'));
  assert.ok(!r.missed.includes('intervals') && !r.missed.includes('confidence'));
  assert.ok(!r.missed.includes('gives') && !r.missed.includes('makes'));
});

test('explain it back: no notes on the topic means no sources and no invented feedback', () => {
  const r = C._compare(api(), 'thermodynamics', 'Energy is conserved.', '');
  assert.equal(r.sources.length, 0);
  assert.equal(r.used.length, 0);
  assert.equal(r.missed.length, 0);
});

test('the page says honestly what each file can do, and escapes names', () => {
  const a = api();
  a.S.files = [
    { id: 'f1', name: '<b>Lecture</b>.pdf', mime: 'application/pdf', text_content: null, course_label: 'STAT 201' },
    { id: 'f2', name: 'Week 2.pdf', mime: 'application/pdf', text_content: 'text', course_label: 'STAT 201' },
    { id: 'f3', name: 'Slide photo', mime: 'image/jpeg', course_label: 'STAT 201' }
  ];
  const html = C.view(a);
  assert.ok(html.includes('Not searchable yet') && html.includes('Searchable') && html.includes('Saved, not read yet'));
  assert.ok(html.includes('&lt;b&gt;Lecture&lt;/b&gt;.pdf') && !html.includes('<b>Lecture</b>'));
  assert.ok(html.includes('Coming in January'));
});
