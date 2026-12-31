/* Study Campus, My progress (#/progress): in plain words, what is late, what is next and how far each course is.
 * Only what the student entered and ticked off is counted. No score, no forecast, no AI.
 *   StudyProgress.late(input)  the rule (tested on its own)      StudyProgress.view(api, model)  the page */
(function (root) {
  'use strict';
  var DAY = 86400000, all = false;

  // Open tasks, assignments and revision steps whose day has passed, oldest first. Something due today is not late yet.
  function late(input) {
    var H = input.H, today = H.startOfDay(input.now || new Date()), out = [];
    function add(o, due) { var d = Math.round((today - H.startOfDay(due)) / DAY); if (d > 0) out.push(Object.assign(o, { days: d })); }
    (input.items || []).forEach(function (i) { var due = H.dueOf(i); if ((i.kind === 'task' || i.kind === 'assignment') && i.status !== 'done' && due) add({ id: i.id, title: i.title, course: i.course_label || '', key: H.courseKey(i.course_label) || '' }, due); });
    (input.exams || []).forEach(function (x) {
      if (H.parseDay(x.exam_date) < today) return; // the exam is over: its revision steps are too
      ((input.tasksByExam || {})[x.id] || []).forEach(function (t) { if (!t.done_at && t.day) add({ id: t.id, step: true, title: t.topic, course: x.course_code || x.title, key: x.course_key || H.courseKey(x.course_code || x.title) }, H.parseDay(t.day)); });
    });
    return out.sort(function (a, b) { return b.days - a.days; });
  }

  function view(a, m) {
    var H = a.H, S = a.S, E = a.esc, now = new Date(), today = H.startOfDay(now);
    function T(k, en, v) { return a.T('pg.' + k, en, v); }
    function N(k, n, one, many) { return T(k + (n === 1 ? '-1' : '-n'), n === 1 ? one : many, { n: n }); }
    var L = late({ H: H, now: now, items: S.items, exams: S.exams, tasksByExam: S.tasksByExam }), fresh = !m.rows.some(function (r) { return r.p.total; }) && !m.done.length;
    var week = H.weekStats({ items: S.items, log: S.log, now: now }, H.startOfWeek(now)), done = m.done.filter(function (e) { return e.thisWeek; }).length;
    var next = S.exams.filter(function (x) { return H.parseDay(x.exam_date) >= today; }).sort(function (x, y) { return x.exam_date < y.exam_date ? -1 : 1; })[0];

    /* late, or on track */
    var h = '<div class="pg"><div class="pg-top"><section class="pg-card pg-late"><h2>' + E(L.length ? N('late', L.length, '1 thing is late', '{{n}} things are late') : fresh ? T('new', 'Add your first task') : T('track', 'You’re on track')) + '</h2><p>' +
      E(L.length ? N('late-sub', L.length, 'Finish it and you are back on track.', 'Finish them and you are back on track.') : fresh ? T('new-sub', 'Add your tasks and deadlines. This page then shows what is done and what is late.') : T('track-sub', 'Nothing is late.')) + '</p>';
    if (L.length) h += '<ul>' + (all ? L : L.slice(0, 5)).map(function (x) {
      var label = a.T('mark-done', 'Mark “{{t}}” done', { t: x.title });
      return '<li>' + (x.step ? '<button type="button" class="shq-check" role="checkbox" aria-checked="false" data-act="pg-step" data-id="' + E(x.id) + '" aria-label="' + E(label) + '"></button>' : a.checkbox('done', x.id, false, label, !S.itemsReady)) + '<span><b>' + E(x.step ? T('revise', 'Revise: {{t}}', { t: x.title }) : x.title) + '</b>' + (x.course ? '<small>' + E(x.course) + '</small>' : '') + '</span><em>' + E(N('days', x.days, '1 day late', '{{n}} days late')) + '</em></li>';
    }).join('') + '</ul>' + (L.length > 5 && !all ? '<button type="button" class="cp-btn" data-act="pg-all">' + E(T('all', 'Show all {{n}}', { n: L.length })) + '</button>' : '');
    else h += fresh ? a.addBtn('task', T('add-task', 'Add a task'), 'cp-btn pg-go') : '<a class="cp-btn" href="#/assignments">' + E(T('coming', 'See what is coming up')) + '</a>';
    h += '</section><section class="pg-card pg-side"><div><p>' + E(T('next', 'Next exam')) + '</p>';
    if (next) { var n = a.daysUntil(H.parseDay(next.exam_date)); h += '<h3>' + E(next.title) + '</h3><p>' + E(a.fmt(H.parseDay(next.exam_date), { day: 'numeric', month: 'long' }) + ', ' + (n === 0 ? T('today', 'today') : n === 1 ? T('tomorrow', 'tomorrow') : T('in', 'in {{n}} days', { n: n }))) + '</p>'; }
    else h += '<h3>' + E(T('no-exam', 'None added')) + '</h3><p><a href="exam-planner.html">' + E(T('add-exam', 'Add an exam')) + '</a></p>';
    h += '</div><div><p>' + E(T('week', 'This week')) + '</p><h3>' + E(N('did', done, '1 thing done', '{{n}} things done')) + '</h3><p>' + E(week.studyDays ? N('studied', week.studyDays, 'Studied on 1 day', 'Studied on {{n}} days') : T('studied-0', 'No study days yet')) + '</p></div></section></div>' + a.storageNotice();

    /* courses */
    h += '<section class="pg-card"><h2>' + E(T('courses', 'Your courses')) + '</h2>' + (m.rows.length ? '<ul class="pg-c">' + m.rows.map(function (r) {
      var k = L.filter(function (x) { return x.key === r.key; }).length;
      return '<li><a href="' + E(r.href) + '"><b>' + E(r.label) + '</b><i><s style="width:' + (r.p.pct || 0) + '%"></s></i><span>' + E(r.p.total ? T('of', '{{d}} of {{t}} done', { d: r.p.done, t: r.p.total }) : T('nothing', 'Nothing added')) + '</span><em class="' + (k ? 'late' : '') + '">' + E(k ? T('n-late', '{{n}} late', { n: k }) : r.p.total ? T('on', 'On track') : '') + '</em></a></li>';
    }).join('') + '</ul>' : '<p>' + E(T('no-courses', 'Add your courses to see each one here.')) + '</p><button type="button" class="cp-btn" data-act="add-course">' + a.ic('plus', 15) + E(a.T('add-course', 'Add a course')) + '</button>') + '</section>';

    /* further down: reflection, research and everything finished */
    var research, reflection, lr = m.daily.lastReflection;
    research = '<section class="pg-card"><header class="pg-wh"><h2>' + E(a.T('rs-h', 'My research')) + '</h2>' + a.addBtn('research', a.T('rs-add', 'Add research'), 'cp-btn') + '</header>' + (m.research.length ? '<ul class="pg-r">' + m.research.map(function (r) {
      return '<li><button type="button" data-act="edit" data-id="' + E(r.id) + '"><span><b>' + E(r.title) + '</b><small>' + E([r.course, N('src', r.sources, '1 source', '{{n}} sources')].filter(Boolean).join(' · ')) + '</small></span><em class="' + (r.done ? 'ok' : '') + '">' + E(r.done ? T('r-done', 'Finished') : T('r-open', 'Working on it')) + '</em></button></li>';
    }).join('') + '</ul>' : '<p class="pg-none">' + E(T('r-none', 'Keep a question, its sources and what you found together, for an essay or a thesis.')) + '</p>') + '</section>';
    reflection = '<section class="pg-card"><h2>' + E(a.T('last-reflect', 'Your last reflection')) + '</h2>' + (lr ? '<dl class="pg-rf">' + [['went', 'What went well?'], ['stuck', 'What is still stuck?'], ['aim', 'One aim for next week']].filter(function (q) { return lr[q[0]]; }).map(function (q) { return '<dt>' + E(a.T('rf.' + q[0], q[1])) + '</dt><dd>' + E(lr[q[0]]) + '</dd>'; }).join('') + '</dl>' : '<p class="pg-none">' + E(T('rf-none', 'Three short questions at the end of a week. Only you can read the answers.')) + '</p>') + '</section>';

    reflection = reflection.replace(/<\/section>$/, m.daily.ready ? '<div class="gd-acc"><button type="button" class="cp-btn" data-act="reflect">' + a.ic('edit', 15) + E(a.T('reflect-btn', 'Reflect on this week')) + '</button></div></section>' : '</section>');
    var fin = '<details class="pg-card pg-fin"><summary>' + E(T('fin', 'Everything you finished')) + '<span>' + m.done.length + '</span></summary>' + (m.done.length ? '<ul>' + m.done.map(function (e) {
      return '<li><span><b>' + E(e.type === 'lesson' ? T('lesson', 'Tutoring lesson: {{s}}', { s: e.title }) : e.title) + '</b>' + (e.course ? '<small>' + E(e.course) + '</small>' : '') + '</span><em>' + E(e.when) + '</em>' + (e.edit ? '<button type="button" class="pg-edit" data-act="edit" data-id="' + E(e.edit) + '" aria-label="' + E(a.T('edit', 'Edit')) + '">' + a.ic('edit', 15) + '</button>' : '') + '</li>';
    }).join('') + '</ul>' : '') + a.addBtn('achievement', T('add', 'Add something I did'), 'cp-btn') + '</details>';
    return h + '<div class="pg-two">' + reflection + research + '</div>' + fin + '</div>';
  }

  function act(b, a) {
    if (b.getAttribute('data-act') === 'pg-all') { all = true; a.render(); return; }
    b.disabled = true; // a revision step
    Promise.resolve(a.today.step(b.getAttribute('data-id'), true)).then(function () { a.render(); }, function () { a.toast(a.T('e.save', 'That didn’t save. Please try again.')); a.render(); });
  }

  root.StudyProgress = { late: late, view: view, act: act };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.StudyProgress;
})(typeof window !== 'undefined' ? window : globalThis);
