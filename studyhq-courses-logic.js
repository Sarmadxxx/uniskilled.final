/* Study Campus, My courses: the rules behind the page. No DOM, no network, no AI.
 * Same records in, same answer out, and every verdict carries the reasons a student can check.
 *
 *   health(c)     done | now (needs attention) | behind | ok | new, with reasons
 *   readiness(c)  0-100 from quiz answers, revision done and topics covered; null until two of the three exist
 *   moonAt(days)  0 (touching the planet) to 1 (far away): how close a deadline's moon stands
 *   resume(c)     what was open last: a book and its page, a note, an unfinished quiz or started work
 *   splitWork(..) open work of archived courses, held back so it stops showing on Today and Deadlines
 */
(function (root) {
  'use strict';
  var H = root.StudyHQ || (typeof require === 'function' ? require('./studyhq-logic.js') : null);
  var DAY = 86400000, MIN_ANSWERS = 5;
  var WEIGHT = { quiz: 0.4, revision: 0.3, topics: 0.3 };
  var RANK = { now: 0, behind: 1, ok: 2, 'new': 3, done: 4 };
  function days(d, now) { return Math.round((H.startOfDay(d) - H.startOfDay(now)) / DAY); }
  function keyOf(o) { return o.course_key || H.courseKey(o.course_label || o.course_code || o.title); }

  /* ---------------------------------------------------------------- deadlines (the moons) */
  // Open assignments with a date (late ones stay until they are done) and exams still ahead, soonest first.
  function deadlines(c, now) {
    var out = [];
    c.items.forEach(function (i) {
      var d = H.dueOf(i);
      if (i.kind !== 'assignment' || i.status === 'done' || !d) return;
      out.push({ id: i.id, title: i.title, when: d, days: days(d, now), late: d < now, exam: false, weight: i.weight_pct == null ? null : +i.weight_pct, status: i.status, estimate: i.estimate_min || null });
    });
    c.exams.forEach(function (x) { var d = H.parseDay(x.exam_date), n = days(d, now); if (n >= 0) out.push({ id: x.id, title: x.title, when: d, days: n, late: false, exam: true, weight: null }); });
    return out.sort(function (a, b) { return a.when - b.when || String(a.id).localeCompare(String(b.id)); });
  }
  // The first week uses half of the way, so "tomorrow" and "in five days" look clearly different.
  function moonAt(n) { return n <= 0 ? 0 : n <= 7 ? n / 7 * 0.5 : Math.min(1, 0.5 + (n - 7) / 35 * 0.5); }

  /* ---------------------------------------------------------------- readiness */
  function quizPart(c, input) {
    var mine = {}, reviews = 0, right = 0, files = {};
    c.items.forEach(function (i) { if (i.kind === 'note') H.parseCards(i).forEach(function (k) { mine[k.id] = 1; }); if (i.kind === 'resource') files['resource:' + i.id] = 1; });
    (input.files || []).forEach(function (f) { if (keyOf({ course_key: f.course_key, course_label: f.course_label || '-' }) === c.key) files['file:' + f.id] = 1; });
    files['notes:' + c.key] = 1;
    Object.keys(input.cardStates || {}).forEach(function (id) {
      var s = input.cardStates[id];
      if (!mine[id] && !files[id.slice(0, id.lastIndexOf(':'))]) return;
      reviews += s.reviews || 0; right += Math.min(s.right || 0, s.reviews || 0);
    });
    return { k: 'quiz', n: reviews, right: right, pct: reviews >= MIN_ANSWERS ? Math.round(right / reviews * 100) : null };
  }
  function revisionPart(c, input, now) {
    var all = 0, done = 0;
    c.exams.forEach(function (x) { if (days(H.parseDay(x.exam_date), now) < 0) return; ((input.tasksByExam || {})[x.id] || []).forEach(function (t) { all++; if (t.done_at) done++; }); });
    return { k: 'revision', n: all, right: done, pct: all ? Math.round(done / all * 100) : null };
  }
  var SMALL = { the: 1, and: 1, 'for': 1, with: 1, from: 1, into: 1, 'in': 1, of: 1, to: 1, a: 1, an: 1, on: 1, der: 1, die: 1, das: 1, und: 1, review: 1, introduction: 1, week: 1 };
  function words(s) { return String(s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(function (w) { return w.length > 1 && !SMALL[w]; }).map(function (w) { return w.slice(0, 7).replace(/s$/, ''); }); }
  // A topic counts as covered when all its words stand together in one note, one file name or one finished revision step.
  function topicsPart(c, input) {
    var weeks = c.syllabus && c.syllabus.weeks || [], proof = [];
    c.items.forEach(function (i) { if (i.kind === 'note') proof.push(words(i.title + ' ' + (i.body || ''))); });
    (input.files || []).forEach(function (f) { if (f.course_label && keyOf(f) === c.key) proof.push(words(f.name)); });
    c.exams.forEach(function (x) { ((input.tasksByExam || {})[x.id] || []).forEach(function (t) { if (t.done_at) proof.push(words(t.topic)); }); });
    var list = weeks.map(function (w) { var need = words(w.title); return { title: w.title, need: need, covered: !!need.length && proof.some(function (p) { return need.every(function (x) { return p.indexOf(x) >= 0; }); }) }; }).filter(function (w) { return w.need.length; });
    var n = list.filter(function (w) { return w.covered; }).length;
    return { k: 'topics', n: list.length, right: n, pct: list.length ? Math.round(n / list.length * 100) : null, open: list.filter(function (w) { return !w.covered; }).map(function (w) { return w.title; }) };
  }
  function readiness(c, input) {
    var now = input.now || new Date(), parts = [quizPart(c, input), revisionPart(c, input, now), topicsPart(c, input)];
    var have = parts.filter(function (p) { return p.pct != null; }), w = have.reduce(function (a, p) { return a + WEIGHT[p.k]; }, 0);
    return { score: have.length >= 2 ? Math.round(have.reduce(function (a, p) { return a + p.pct * WEIGHT[p.k]; }, 0) / w) : null, parts: parts, have: have.length };
  }

  /* ---------------------------------------------------------------- health */
  function health(c, input) {
    var now = input.now || new Date(), today = H.startOfDay(now), dl = c.deadlines || deadlines(c, now), out = [], plan = input.tasksByExam || {};
    var work = c.items.filter(function (i) { return i.kind === 'assignment' || i.kind === 'task'; });
    var open = work.filter(function (i) { return i.status !== 'done'; });
    var ahead = c.exams.filter(function (x) { return H.parseDay(x.exam_date) >= today; }), past = c.exams.length - ahead.length;
    if (c.archived || (past && !ahead.length && !open.length)) return { state: 'done', reasons: [] };
    dl.filter(function (d) { return d.late; }).forEach(function (d) { out.push({ level: 'now', k: 'late', title: d.title, days: -d.days, id: d.id }); });
    dl.forEach(function (d) {
      if (d.exam || d.late) return;
      // Less study time left before the date than the work needs, at the student's own daily limit.
      if (d.estimate && d.estimate > Math.max(d.days, 0.5) * (input.dailyMinutes || 120)) out.push({ level: 'now', k: 'tight', title: d.title, days: d.days, minutes: d.estimate });
      else if (d.days <= 2 && d.status === 'todo') out.push({ level: 'behind', k: 'unstarted', title: d.title, days: d.days });
    });
    ahead.forEach(function (x) {
      var n = days(H.parseDay(x.exam_date), now), t = plan[x.id] || [], missed = t.filter(function (s) { return !s.done_at && H.parseDay(s.day) < today; }).length;
      var r = c.readiness && c.readiness.score;
      if (n <= 7 && r != null && r < 50) out.push({ level: 'now', k: 'exam_low', title: x.title, days: n, score: r });
      if (missed) out.push({ level: missed >= 3 || n <= 7 ? 'now' : 'behind', k: 'missed', title: x.title, n: missed, days: n });
      if (!t.length && n <= 21) out.push({ level: n <= 7 ? 'now' : 'behind', k: 'no_plan', title: x.title, days: n });
    });
    out.sort(function (a, b) { return RANK[a.level] - RANK[b.level]; });
    var tracked = work.length || c.exams.length;
    return { state: out.length ? out[0].level : tracked ? 'ok' : 'new', reasons: out };
  }

  /* ---------------------------------------------------------------- continue studying */
  function resume(c, input) {
    var best = null;
    function offer(at, o) { if (at && (!best || String(at) > String(best.at))) best = Object.assign({ at: String(at) }, o); }
    (input.files || []).forEach(function (f) {
      var l = f.library || {}; if (!f.course_label || keyOf(f) !== c.key || !l.opened || !l.page || (f.pages && l.page >= f.pages)) return;
      offer(l.opened, { k: 'file', id: f.id, title: String(f.name).replace(/\.pdf$/i, ''), page: l.page, pages: f.pages || 0 });
    });
    c.items.forEach(function (i) {
      if (i.kind === 'note') offer(i.updated_at || i.created_at, { k: 'note', id: i.id, title: String(i.title).replace(/\s*#[^\s#]+/g, '') || i.title });
      else if ((i.kind === 'assignment' || i.kind === 'task') && i.status === 'doing') offer(i.updated_at || i.created_at, { k: 'work', id: i.id, title: i.title });
    });
    (input.quizzes || []).forEach(function (s) {
      if (s.done || s.ck !== c.key || !s.qs || !s.qs.length) return;
      var n = (s.ans || []).filter(Boolean).length; offer(new Date(s.at || 0).toISOString(), { k: 'quiz', title: s.title || '', n: n, of: s.qs.length });
    });
    return best;
  }

  /* ---------------------------------------------------------------- one course, all courses */
  function course(c, input) {
    var now = input.now || new Date(), o = Object.assign({}, c);
    o.deadlines = c.archived ? [] : deadlines(c, now);
    o.progress = H.courseProgress(c, input.tasksByExam || {}, now);
    o.readiness = readiness(o, input);
    o.health = health(o, input);
    o.resume = resume(o, input);
    o.openWork = c.items.filter(function (i) { return (i.kind === 'assignment' || i.kind === 'task') && i.status !== 'done'; }).length;
    return o;
  }
  // The course that needs the student most stands nearest to the sun.
  function order(list) {
    function next(c) { return c.deadlines.length ? c.deadlines[0].when.getTime() : Infinity; }
    return list.slice().sort(function (a, b) { var x = next(a), y = next(b); return RANK[a.health.state] - RANK[b.health.state] || (x === y ? 0 : x < y ? -1 : 1) || a.label.localeCompare(b.label); });
  }
  var FILTERS = {
    all: function (c) { return !c.archived; },
    late: function (c) { return c.deadlines.some(function (d) { return d.late; }); },
    due: function (c) { return c.deadlines.some(function (d) { return !d.exam && !d.late && d.days <= 14; }); },
    exam: function (c) { return c.deadlines.some(function (d) { return d.exam; }); },
    done: function (c) { return c.health.state === 'done'; }
  };
  function overall(list) {
    var done = 0, all = 0; list.forEach(function (c) { done += c.progress.done; all += c.progress.total; });
    return { done: done, all: all, pct: all ? Math.round(done / all * 100) : null };
  }

  /* ---------------------------------------------------------------- semesters */
  // Notes and files of an archived course stay in the library; only its open work steps back.
  function splitWork(items, archivedKeys) {
    var here = [], held = [];
    items.forEach(function (i) { ((i.kind === 'assignment' || i.kind === 'task') && archivedKeys[keyOf(i)] ? held : here).push(i); });
    return { here: here, held: held };
  }

  var api = { deadlines: deadlines, moonAt: moonAt, readiness: readiness, health: health, resume: resume, course: course, order: order, FILTERS: FILTERS, overall: overall, splitWork: splitWork, MIN_ANSWERS: MIN_ANSWERS };
  root.StudyCoursesLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
