// The syllabus reader: fixed rules, no AI. Typical layouts from universities in several countries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../../studyhq-syllabus-logic.js');
const now = new Date(2026, 11, 22);
const p = (s) => L.parse(s.split('\n'), now);
const titles = (r) => r.weeks.map((w) => `${w.n} ${w.title}`);

test('named weeks with dates, exams and grade shares', () => {
  const r = p(`STAT 201 Statistics II\nFall 2026\nOffice hours: Monday, 12 October 2026\nWeek 1 (5 October): Introduction and review
Week 2 (12 October): Sampling distributions\nWeek 3 (19 October): Confidence intervals\nWeeks 4-5: Hypothesis testing\nWeek 6: Review
Grading\nMidterm exam 30%\nFinal exam 50%\nProblem sets 20%\nMidterm exam: 16 November 2026\nEssay due 4 December 2026\nFinal exam: January 25, 2027`);
  assert.deepEqual(titles(r), ['1 Introduction and review', '2 Sampling distributions', '3 Confidence intervals', '4 Hypothesis testing', '5 Hypothesis testing', '6 Review']);
  assert.equal(r.starts, '2026-10-05'); assert.equal(r.semester, 'Fall 2026');
  assert.deepEqual(r.dates, [{ title: 'Midterm exam', date: '2026-11-16', kind: 'exam', weight: 30 }, { title: 'Essay', date: '2026-12-04', kind: 'assignment', weight: null }, { title: 'Final exam', date: '2027-01-25', kind: 'exam', weight: 50 }]);
});
test('table with a header and plain numbers; the reading column is not the topic', () => {
  const r = p('Week\tDate\tTopic\tReading\n1\t07/09/2026\tMarkets\tCh. 1\n2\t14/09/2026\tElasticity\tCh. 2-3\n3\t21/09/2026\tWelfare\tCh. 4\n4\t28/09/2026\tMidterm exam\t\nReferences\n1 Smith, Wealth of Nations');
  assert.deepEqual(titles(r), ['1 Markets', '2 Elasticity', '3 Welfare', '4 Midterm exam']);
  assert.equal(r.weeks[1].date, '2026-09-14'); assert.equal(r.dates[0].date, '2026-09-28');
});
test('German plan with sessions and dotted dates', () => {
  const r = p('Wintersemester 2026/27\n1. Sitzung 15.10.2026 Einführung\n2. Sitzung 22.10.2026 Demokratietheorien\n3. Sitzung 29.10. Schumpeter\nKlausur: 11.02.2027\nAbgabe der Hausarbeit 31.03.2027');
  assert.deepEqual(titles(r), ['1 Einführung', '2 Demokratietheorien', '3 Schumpeter']);
  assert.equal(r.weeks[2].date, '2026-10-29'); assert.equal(r.starts, '2026-10-12');
  assert.deepEqual(r.dates.map((d) => [d.kind, d.date]), [['exam', '2027-02-11'], ['assignment', '2027-03-31']]);
});
test('month-first dates are recognised from the document itself', () => {
  const r = p('Week 1\t9/8/2026\tIntro\nWeek 2\t9/15/2026\tCells\nWeek 3\t9/22/2026\tGenes\nQuiz 1 9/29/2026');
  assert.equal(r.weeks[0].date, '2026-09-08'); assert.equal(r.dates[0].date, '2026-09-29');
});
test('dated sessions without week numbers, twice a week', () => {
  const r = p('Mon 5 Oct\tIntro\nWed 7 Oct\tArrays\nMon 12 Oct\tLoops\nWed 14 Oct\tFunctions\nMon 19 Oct\tFiles\nWed 21 Oct\tErrors');
  assert.deepEqual(titles(r), ['1 Intro · Arrays', '2 Loops · Functions', '3 Files · Errors']);
});
test('title on the next line', () => {
  assert.deepEqual(titles(p('Week 1\nWhat is history?\nWeek 2\nSources\nWeek 3\nThe archive')), ['1 What is history?', '2 Sources', '3 The archive']);
});
test('a text that is no syllabus gives nothing instead of guesses', () => {
  const r = p('Dear students,\nwelcome to the university. The library opens at 9.\nPhone 030 1234567\nRoom 12.03');
  assert.equal(r.weeks.length, 0); assert.equal(r.dates.length, 0);
});
test('a course is found by full name, code or title', () => {
  assert.deepEqual(L.keys('STAT 201 – Statistics II'), ['stat201statisticsii', 'stat201', 'statisticsii']);
  assert.deepEqual(L.keys('Democratic Theories'), ['democratictheories']);
});
test('which week it is', () => {
  const s = { starts: '2026-10-12', weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => ({ n, title: 't' })) };
  assert.equal(L.weekNow(s, now), 11); assert.equal(L.weekNow(s, new Date(2026, 9, 1)), 0); assert.equal(L.weekNow({ weeks: s.weeks }, now), null);
  assert.equal(L.weekNow({ starts: '2026-12-14', weeks: [{ n: 1, date: '2026-12-15' }, { n: 2, date: '2026-12-22' }, { n: 3, date: '2027-01-12' }] }, new Date(2027, 0, 5)), 2);
});
