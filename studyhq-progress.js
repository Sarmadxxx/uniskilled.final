/* Study Campus, My progress (#/progress): the semester week by week, as northern lights over a lake (studyhq-lights.js) or as a chart.
 *
 * Every finished task, assignment, revision plan, lesson and own entry is one light (one block in the chart) in the week it was
 * finished, in its course's colour. Open work and exams with a date stand in their week too, so a week fills up as things get done.
 * Choosing a week lists what is behind its blocks. Only the student's own records are shown: no score, no forecast, no AI.
 *   StudyProgress.weeks(input)  the rule (tested on its own)      StudyProgress.view(api, model)  the page */
(function (root) {
  'use strict';
  var pick = null, zoom = false, chart = null, flat = false, sky = null, three = null, plan = null, api = null, still = root.matchMedia ? root.matchMedia('(prefers-reduced-motion:reduce)') : { matches: false };

  // input: { H, now, term, items, exams, tasksByExam, sessions, log }
  function weeks(input) {
    var H = input.H, now = input.now || new Date(), mon = H.startOfWeek, t = input.term, here = mon(now), from, to;
    var done = H.accomplishments(input).map(function (e) { return Object.assign({ day: new Date(e.at) }, e); });
    var open = (input.items || []).filter(function (i) { return i.kind === 'assignment' && i.status !== 'done' && H.dueOf(i); }).map(function (i) { return { type: 'due', id: i.id, title: i.title, course: i.course_label || null, day: H.dueOf(i), late: H.dueOf(i) < now }; });
    var exams = (input.exams || []).map(function (x) { return { type: 'exam', title: x.title, course: x.course_code || null, day: H.parseDay(x.exam_date), past: H.parseDay(x.exam_date) < H.startOfDay(now) }; });
    if (t) { from = mon(t.start); to = mon(t.end); }
    else { // without term dates: from the first thing done in the last eight weeks to the last date ahead, at least four weeks of each
      from = done.reduce(function (a, e) { return e.day < a && e.day >= H.addDays(here, -56) ? mon(e.day) : a; }, H.addDays(here, -21));
      to = open.concat(exams).reduce(function (a, e) { return e.day > a && e.day <= H.addDays(here, 112) ? mon(e.day) : a; }, H.addDays(here, 28));
    }
    var out = [];
    for (var d = from, n = 1; d <= to && n <= 40; d = H.addDays(d, 7), n++) (function (a) {
      var b = H.addDays(a, 7), inside = function (e) { return e.day >= a && e.day < b; }, s = H.weekStats({ items: input.items, log: input.log, now: now }, a);
      out.push({ n: n, key: H.iso(a), start: a, end: H.addDays(a, 6), state: a.getTime() === here.getTime() ? 'now' : a < here ? 'past' : 'ahead',
        done: done.filter(inside).reverse(), open: open.filter(inside).sort(function (x, y) { return x.day - y.day; }), exams: exams.filter(inside), days: s.studyDays, quiz: s.quiz, notes: s.notes });
    })(d);
    return out;
  }

  function view(a, m) {
    var H = a.H, S = a.S, E = a.esc, now = new Date(), term = a.term();
    function T(k, en, v) { return a.T('pg.' + k, en, v); }
    function N(k, n, one, many, v) { return T(k + (n === 1 ? '-1' : '-n'), n === 1 ? one : many, Object.assign({ n: n }, v)); }
    function col(e) { return e.course ? a.colorOf(H.courseKey(e.course)) : '#5B7FA6'; }
    function date(d, o) { return a.fmt(d, o || { day: 'numeric', month: 'short' }); }
    var inTerm = term && !term.before && !term.after, W = weeks({ H: H, now: now, term: term && !term.after ? term : null, items: S.items, exams: S.exams, tasksByExam: S.tasksByExam, sessions: S.sessions, log: S.log });
    var w = W.filter(function (x) { return x.key === pick; })[0] || W.filter(function (x) { return x.state === 'now'; })[0] || W[0], at = W.indexOf(w);
    var total = W.reduce(function (n, x) { return n + x.done.length; }, 0), next = S.exams.filter(function (x) { return H.parseDay(x.exam_date) >= H.startOfDay(now); })[0];
    var high = Math.max(6, Math.max.apply(null, W.map(function (x) { return x.done.length + x.open.length + x.exams.length; })));

    /* what the page says first */
    var lead = total ? term && !term.after ? N('lead', total, 'You have finished 1 thing this semester', 'You have finished {{n}} things this semester') : N('lead2', total, 'You have finished 1 thing in recent weeks', 'You have finished {{n}} things in recent weeks') : T('lead-0', 'Your semester is ready to fill');
    var sub = [term ? term.before ? T('before', '{{t}} starts {{d}}.', { t: term.name, d: date(term.start, { day: 'numeric', month: 'long' }) }) : inTerm ? T('week-of', 'Week {{w}} of {{n}}.', { w: term.week, n: term.weeks }) : '' : '',
      next ? T('next-exam', 'Next exam: {{t}}, {{d}}.', { t: next.title, d: (function (n) { return n === 0 ? T('today', 'today') : n === 1 ? T('tomorrow', 'tomorrow') : T('in-days', 'in {{n}} days', { n: n }); })(a.daysUntil(H.parseDay(next.exam_date))) }) : '',
      total ? '' : T('lead-how', 'Finish a task or an assignment and it lights up here, in its week.')].filter(Boolean).join(' ');

    /* the weeks */
    var month = null, courses, research, reflection;
    var cols = W.map(function (x) {
      var mo = date(x.start, { month: 'short' }), first = mo !== month; month = mo;
      var parts = [x.done.length ? N('l-done', x.done.length, '1 finished', '{{n}} finished') : '', x.open.length ? N('l-open', x.open.length, '1 to do', '{{n}} to do') : '', x.exams.length ? N('l-exam', x.exams.length, '1 exam', '{{n}} exams') : ''].filter(Boolean);
      return '<li><button type="button" class="pg-w ' + x.state + '" data-act="pg-week" data-v="' + x.key + '" aria-pressed="' + (x === w) + '" aria-label="' + E(date(x.start) + ' – ' + date(x.end) + ': ' + (parts.join(', ') || T('l-none', 'nothing yet'))) + '"><span class="pg-stack">' +
        x.done.map(function (e) { return '<i style="--c:' + col(e) + '"></i>'; }).join('') + x.open.map(function (e) { return '<i class="open' + (e.late ? ' late' : '') + '" style="--c:' + col(e) + '"></i>'; }).join('') +
        x.exams.map(function (e) { return '<i class="exam' + (e.past ? '' : ' open') + '"></i>'; }).join('') + '</span><span class="pg-n">' + (x.state === 'now' ? E(T('now', 'Now')) : x.n) + '</span><small>' + (first ? E(mo) : '') + '</small></button></li>';
    }).join('');
    if (chart === null) chart = !!(a.lib && a.lib.recall('progress-view') === 'chart');
    api = a; var lights = !chart && !flat;
    var views = '<div class="pg-v" role="group" aria-label="' + E(T('view', 'View')) + '">' + [['lights', T('v-lights', 'Lights')], ['chart', T('v-chart', 'Chart')]].map(function (v) { return '<button type="button" data-act="pg-view" data-v="' + v[0] + '" aria-pressed="' + ((v[0] === 'lights') === lights) + '"' + (flat && v[0] === 'lights' ? ' disabled title="' + E(T('no-3d', 'This device can’t draw the 3D view.')) + '"' : '') + '>' + E(v[1]) + '</button>'; }).join('') + '</div>';
    var btns = '<div class="gd-acc">' + views + (total ? a.addBtn('achievement', T('add', 'Add something I did'), 'cp-btn') : a.addBtn('task', T('first', 'Add your first task'), 'cp-btn pg-main')) + (term ? '' : '<button type="button" class="cp-btn" data-act="term">' + a.ic('cal', 15) + E(T('term', 'Add term dates')) + '</button>') + '</div>';
    var h = '<div class="pg"><section class="pg-sem' + (lights ? zoom ? ' sky zoomed' : ' sky' : '') + '">' + (lights ? '<div class="pg-stage" data-pg-stage></div>' : '') + '<header><div><h2>' + E(lead) + '</h2><p>' + E(sub) + '</p></div>' + btns + '</header>' +
      (lights ? (zoom ? '<button type="button" class="pg-back" data-act="pg-all">' + a.ic('arrow', 17) + E(T('all', 'Whole semester')) + '</button>' : '') : '<ol class="pg-weeks' + (W.length > 12 ? ' many' : '') + '" style="--max:' + high + '">' + cols + '</ol>') + '</section>' +
      '<div class="pg-under"><p class="pg-key' + (lights ? ' lit' : '') + '"><span><i></i>' + E(lights ? T('kl-done', 'A light: something you finished, in its course’s colour') : T('k-done', 'Finished, in the colour of its course')) + '</span><span><i class="open"></i>' + E(T('k-open', 'Still to do')) + '</span><span><i class="exam"></i>' + E(T('k-exam', 'Exam')) + '</span></p></div>';
    plan = lights ? { sel: zoom ? w.key : null, weeks: W.map(function (x, i) {
      var note = function (e) { return date(e.day, { weekday: 'short', day: 'numeric' }); }, mo = date(x.start, { month: 'short' }), n = x.done.length + x.open.length + x.exams.length;
      return { key: x.key, state: x.state, days: x.state === 'ahead' ? 0 : x.days, label: x.state === 'now' ? T('now', 'Now') : String(x.n), sub: i && date(W[i - 1].start, { month: 'short' }) === mo ? '' : mo, aria: T('week-a', 'Week {{n}}, {{d}}', { n: x.n, d: date(x.start) + ' – ' + date(x.end) }) + ': ' + (n ? [x.done.length ? N('l-done', x.done.length, '1 finished', '{{n}} finished') : '', x.open.length ? N('l-open', x.open.length, '1 to do', '{{n}} to do') : '', x.exams.length ? N('l-exam', x.exams.length, '1 exam', '{{n}} exams') : ''].filter(Boolean).join(', ') : T('l-none', 'nothing yet')),
        things: x.done.map(function (e) { return { kind: 'done', color: e.course ? col(e) : '#8FB4DC', title: e.title, note: note(e) }; }).concat(x.open.map(function (e) { return { kind: e.late ? 'late' : 'open', color: e.course ? col(e) : '#8FB4DC', title: e.title, note: note(e) }; }), x.exams.map(function (e) { return { kind: e.past ? 'past' : 'exam', color: '#ffffff', title: e.title, note: note(e) }; })) };
    }) } : null;
    if (typeof document !== 'undefined') queueMicrotask(attach);

    /* the chosen week */
    var prev = W[at - 1], after = W[at + 1];
    function step(x, label, dir) { return '<button type="button" class="pg-step' + dir + '" data-act="pg-week" data-v="' + (x ? x.key : '') + '" aria-label="' + E(label) + '"' + (x ? '' : ' disabled') + '>' + a.ic('arrow', 17) + '</button>'; }
    var facts = [];
    if (w.state !== 'ahead') {
      if (w.done.length || prev && prev.done.length) facts.push(w.state === 'now' ? N('f-now', w.done.length, '1 thing finished so far', '{{n}} things finished so far') + (prev && prev.done.length ? T('f-last', ', after {{n}} last week', { n: prev.done.length }) : '') : N('f-done', w.done.length, '1 thing finished', '{{n}} things finished'));
      if (w.days) facts.push(N('f-days', w.days, 'studied on 1 day', 'studied on {{n}} days'));
      if (w.quiz) facts.push(N('f-quiz', w.quiz, '1 quiz question answered', '{{n}} quiz questions answered'));
    }
    var src = function (e) { return e.type === 'lesson' ? T('s-lesson', 'Tutoring lesson') : e.type === 'plan' ? T('s-plan', 'Revision plan finished') : e.type === 'research' ? T('s-research', 'Research finished') : e.type === 'achievement' ? T('s-own', 'Added by you') : e.type === 'assignment' ? e.onTime === false ? T('s-late', 'Handed in late') : T('s-ontime', 'Handed in on time') : T('s-task', 'Task done'); };
    function row(e, end, cls, lead) { return '<li class="' + cls + '">' + lead + '<span><b>' + E(e.title) + '</b><small>' + E([e.course, end].filter(Boolean).join(' · ')) + '</small></span><em>' + E(date(e.day, { weekday: 'short', day: 'numeric' })) + '</em>' + (e.id && e.type === 'achievement' ? '<button type="button" class="pg-edit" data-act="edit" data-id="' + E(e.id) + '" aria-label="' + E(a.T('edit', 'Edit')) + '">' + a.ic('edit', 15) + '</button>' : '') + '</li>'; }
    var list = w.exams.map(function (e) { return row(e, T('k-exam', 'Exam'), 'x', '<i class="exam' + (e.past ? '' : ' open') + '"></i>'); }).join('') +
      w.open.map(function (e) { return row(e, e.late ? T('overdue', 'Overdue') : T('due', 'Due'), e.late ? 'late' : '', a.checkbox('done', e.id, false, a.T('mark-done', 'Mark “{{t}}” done', { t: e.title }), !S.itemsReady)); }).join('') +
      w.done.map(function (e) { return row(e, src(e), '', '<i style="--c:' + col(e) + '"></i>'); }).join('');
    h += a.storageNotice() + '<div class="pg-two"><div><section class="pg-card"><header class="pg-wh"><div><h2>' + E(w.state === 'now' ? T('this-week', 'This week') : inTerm || term ? T('week-n', 'Week {{n}}', { n: w.n }) : T('week-from', 'Week of {{d}}', { d: date(w.start) })) + '</h2><p>' + E(date(w.start) + ' – ' + date(w.end)) + '</p></div><div>' + step(prev, T('prev', 'Previous week'), ' back') + step(after, T('nextw', 'Next week'), '') + '</div></header>' +
      (facts.length ? '<p class="pg-facts">' + E(facts.join('. ').replace(/(^|\. )(\p{Ll})/gu, function (z, p, c) { return p + c.toUpperCase(); }) + '.') + '</p>' : '') +
      (list ? '<ul class="pg-list">' + list + '</ul>' : '<p class="pg-none">' + E(w.state === 'ahead' ? T('n-ahead', 'Nothing has a date in this week yet.') : w.state === 'now' ? T('n-now', 'Nothing finished yet this week. Your next tick starts the column.') : T('n-past', 'Nothing was finished in this week.')) + '</p>') +
      (w.state === 'now' && m.daily.ready ? '<button type="button" class="cp-btn pg-reflect" data-act="reflect">' + a.ic('edit', 15) + E(a.T('reflect-btn', 'Reflect on this week')) + '</button>' : '') + '</section>';

    /* courses */
    courses = '<section class="pg-card"><h2>' + E(T('courses', 'Work done in each course')) + '</h2>' + (m.rows.length ? '<ul class="pg-c">' + m.rows.map(function (r) {
      return '<li><a href="' + E(r.href) + '"><span><i style="--c:' + r.color + '"></i>' + E(r.label) + '</span><em>' + E(r.p.total ? T('of', '{{d}} of {{t}}', { d: r.p.done, t: r.p.total }) : T('no-work', 'No work added')) + '</em><b style="--c:' + r.color + '"><s style="width:' + (r.p.pct || 0) + '%"></s></b></a></li>';
    }).join('') + '</ul>' : '<p class="pg-none">' + E(T('no-courses', 'Add your courses to see each one here.')) + '</p><button type="button" class="cp-btn" data-act="add-course">' + a.ic('plus', 15) + E(a.T('add-course', 'Add a course')) + '</button>') + '</section>';

    /* research and reflection */
    var lr = m.daily.lastReflection;
    research = '<section class="pg-card"><header class="pg-wh"><h2>' + E(a.T('rs-h', 'My research')) + '</h2>' + a.addBtn('research', a.T('rs-add', 'Add research'), 'cp-btn') + '</header>' + (m.research.length ? '<ul class="pg-r">' + m.research.map(function (r) {
      return '<li><button type="button" data-act="edit" data-id="' + E(r.id) + '"><span><b>' + E(r.title) + '</b><small>' + E([r.course, N('src', r.sources, '1 source', '{{n}} sources')].filter(Boolean).join(' · ')) + '</small></span><em class="' + (r.done ? 'ok' : '') + '">' + E(r.done ? T('r-done', 'Finished') : T('r-open', 'Working on it')) + '</em></button></li>';
    }).join('') + '</ul>' : '<p class="pg-none">' + E(T('r-none', 'Keep a question, its sources and what you found together, for an essay or a thesis.')) + '</p>') + '</section>';
    reflection = '<section class="pg-card"><h2>' + E(a.T('last-reflect', 'Your last reflection')) + '</h2>' + (lr ? '<dl class="pg-rf">' + [['went', 'What went well?'], ['stuck', 'What is still stuck?'], ['aim', 'One aim for next week']].filter(function (q) { return lr[q[0]]; }).map(function (q) { return '<dt>' + E(a.T('rf.' + q[0], q[1])) + '</dt><dd>' + E(lr[q[0]]) + '</dd>'; }).join('') + '</dl>' : '<p class="pg-none">' + E(T('rf-none', 'Three short questions at the end of a week. Only you can read the answers.')) + '</p>') + '</section>';
    return h + research + '</div><div>' + courses + reflection + '</div></div></div>';
  }

  /* ---------------------------------------------------------------- keeping the lights alive while the page redraws */
  function webgl() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } }
  function load(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  function attach() {
    var slot = document.querySelector('[data-pg-stage]'); if (!slot || !plan) { leave(); return; }
    if (!sky && (!webgl() || (navigator.connection && navigator.connection.saveData))) { giveUp(); return; }
    if (sky) { if (slot !== sky.el) slot.replaceWith(sky.el); sky.set(plan); return; }
    three = three || Promise.all([import('./vendor/three/0.170.0/three.module.min.js'), root.StudyLights || load('studyhq-lights.js?v=1')]);
    three.then(function (r) {
      var now = document.querySelector('[data-pg-stage]'); if (!now || sky || !plan) return;
      sky = root.StudyLights(r[0], { pick: choose, reduce: still, lost: giveUp, gone: leave }); now.replaceWith(sky.el); sky.set(plan);
    }).catch(function () { three = null; giveUp(); });
  }
  function giveUp() { flat = true; leave(); if (document.querySelector('.pg')) api.render(); }
  function leave() { if (sky) { var s = sky; sky = null; s.stop(); } }
  function choose(key) { var y = root.scrollY; if (key) pick = key; zoom = !!key; api.render(); root.scrollTo(0, y); }
  if (typeof document !== 'undefined') document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && zoom && sky && !document.querySelector('dialog[open]')) choose(''); });

  function act(b, a) {
    var k = b.getAttribute('data-act'), v = b.getAttribute('data-v'); api = a;
    if (k === 'pg-all') { choose(''); return; }
    if (k === 'pg-view') { chart = v === 'chart'; zoom = false; if (a.lib) a.lib.remember('progress-view', v); if (chart) leave(); a.render(); return; }
    pick = v || null; a.render();
  }

  root.StudyProgress = { weeks: weeks, view: view, act: act };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.StudyProgress;
})(typeof window !== 'undefined' ? window : globalThis);
