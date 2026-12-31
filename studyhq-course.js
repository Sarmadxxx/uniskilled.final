/* Study Campus, one course (#/course/<key>): what to do now, the exam, the course's library shelf, notes and the next lesson.
 *   StudyCourse.todo(input)  the order of the list (tested on its own)      StudyCourse.view(api, model)  the page */
(function (root) {
  'use strict';
  var DAY = 86400000, FIRST = 4, open = {};

  // Open work and revision steps in one list: late first (oldest first), then by date, then work without a date.
  // input: { H, now, work, exams: [{ x, tasks }] }    Steps of an exam that is over are left out.
  function todo(input) {
    var H = input.H, today = H.startOfDay(input.now || new Date()), out = [];
    function days(due) { return due ? Math.round((H.startOfDay(due) - today) / DAY) : null; }
    (input.work || []).forEach(function (i) { if (i.status !== 'done') out.push({ id: i.id, item: i, title: i.title, days: days(H.dueOf(i)), due: H.dueOf(i) }); });
    (input.exams || []).forEach(function (e) {
      if (H.parseDay(e.x.exam_date) < today) return;
      e.tasks.forEach(function (t) { if (!t.done_at) { var d = t.day ? H.parseDay(t.day) : null; out.push({ id: t.id, step: true, title: t.topic, exam: e.x.title, days: days(d), due: d }); } });
    });
    return out.map(function (o, n) { return [o, n]; }).sort(function (a, b) { var p = a[0].days, q = b[0].days; return (p === null) - (q === null) || p - q || a[1] - b[1]; }).map(function (o) { return o[0]; });
  }

  function view(a, m) {
    var H = a.H, S = a.S, E = a.esc, p = m.p, now = new Date(), today = H.startOfDay(now), forCourse = ' data-course="' + E(m.label) + '"';
    function T(k, en, v) { return a.T('pc.' + k, en, v); }
    function N(k, n, one, many) { return T(k + (n === 1 ? '-1' : '-n'), n === 1 ? one : many, { n: n }); }
    var list = todo({ H: H, now: now, work: m.work, exams: m.exams }), late = list.filter(function (o) { return o.days !== null && o.days < 0; }).length, done = m.work.filter(function (i) { return i.status === 'done'; });

    /* name, one bar, two buttons */
    var h = '<div class="pg pc"><section class="pg-card pc-head"><div class="pc-top"><div><h2>' + E(m.label) + '</h2><p>' + E(m.followed ? S.profile.university || '' : T('not-in', 'Not in your courses yet')) + '</p></div><div class="pc-acts">' +
      (m.followed ? '' : '<button type="button" class="cp-btn" data-act="follow" data-label="' + E(m.label) + '">' + E(a.T('add-to-courses', 'Add to my courses')) + '</button>') + a.addBtn('assignment', T('add', 'Add work'), 'cp-btn pg-go', forCourse) + '<a class="cp-btn" href="' + E(m.tutorHref) + '">' + E(a.T('find-tutor', 'Find a tutor')) + '</a></div></div>' +
      (p.total ? '<div class="pc-bar"><i><s style="width:' + (p.pct || 0) + '%"></s></i><span>' + E(T('of', '{{d}} of {{t}} done', { d: p.done, t: p.total })) + '</span><em class="' + (late ? 'late' : '') + '">' + E(late ? T('late', '{{n}} late', { n: late }) : T('on', 'On track')) + '</em></div>' : '') + '</section>' + a.storageNotice();

    /* what to do now */
    var all = !!open[m.key], shown = all ? list : list.slice(0, FIRST);
    h += '<div class="pg-top"><section class="pg-card pg-late pc-now"><h2>' + E(T('now', 'What to do now')) + '</h2>';
    if (list.length) h += '<ul>' + shown.map(function (o) {
      var i = o.item, label = a.T('mark-done', 'Mark “{{t}}” done', { t: o.title }), sub = o.step ? T('for', 'For {{e}}', { e: o.exam }) : [i.weight != null ? T('grade', '{{n}}% of your grade', { n: i.weight }) : '', i.estimate_min ? T('about', 'about {{t}}', { t: a.mins(i.estimate_min) }) : '', i.status === 'doing' ? T('doing', 'In progress') : ''].filter(Boolean).join(', ');
      var when = o.days === null ? '' : o.days < 0 ? N('days', -o.days, '1 day late', '{{n}} days late') : o.days === 0 ? T('today', 'Today') : o.days === 1 ? T('tomorrow', 'Tomorrow') : o.days < 7 ? a.fmt(o.due, { weekday: 'long' }) : a.fmt(o.due, { day: 'numeric', month: 'long' });
      return '<li>' + (o.step ? '<button type="button" class="shq-check" role="checkbox" aria-checked="false" data-act="pg-step" data-id="' + E(o.id) + '" aria-label="' + E(label) + '"></button>' : a.checkbox('done', o.id, false, label, !S.itemsReady)) +
        '<span><b>' + E(o.step ? T('revise', 'Revise: {{t}}', { t: o.title }) : o.title) + '</b>' + (sub ? '<small>' + E(sub) + '</small>' : '') + '</span><em class="' + (o.days !== null && o.days < 0 ? '' : 'calm') + '">' + E(when) + '</em>' + (o.step ? shown.some(function (z) { return !z.step; }) ? '<u></u>' : '' : edit(o.item)) + '</li>';
    }).join('') + '</ul>' + (list.length > FIRST ? '<button type="button" class="pc-more" data-act="pc-more" data-id="' + E(m.key) + '" aria-expanded="' + all + '">' + E(all ? T('less', 'Show fewer') : T('more', 'Show {{n}} more', { n: list.length - FIRST })) + '</button>' : '');
    else h += '<p>' + E(p.total ? T('clear', 'Everything is done.') : T('empty', 'Add an assignment or a task and it appears here, the most urgent first.')) + '</p>';
    if (done.length) h += '<details class="pc-done"><summary>' + E(T('done', 'Done ({{n}})', { n: done.length })) + '</summary><ul>' + done.map(function (i) { return '<li>' + a.checkbox('done', i.id, true, a.T('mark-open', 'Mark “{{t}}” as not done', { t: i.title }), !S.itemsReady) + '<span><b>' + E(i.title) + '</b></span>' + edit(i) + '</li>'; }).join('') + '</ul></details>';
    function edit(i) { return '<button type="button" class="pg-edit" data-act="edit" data-id="' + E(i.id) + '" aria-label="' + E(a.T('edit', 'Edit {{t}}', { t: i.title })) + '">' + a.ic('edit', 15) + '</button>'; }

    /* the exam */
    var ahead = m.exams.filter(function (e) { return e.daysLeft >= 0; }), x = ahead[0], unsure = x ? x.topics.filter(function (t) { return t.state === 'unsure'; }) : [], set = m.followed && S.itemsReady ? '<button type="button" class="pc-link" data-act="exam" data-id="' + E(m.followId) + '">' + E(m.examDate ? a.T('change-date', 'Change date') : a.T('set-exam', 'Set exam date')) + '</button>' : '';
    function left(e) { return a.fmt(e.date, { day: 'numeric', month: 'long' }) + ', ' + (e.daysLeft === 0 ? T('l-today', 'today') : e.daysLeft === 1 ? T('l-tomorrow', 'tomorrow') : T('in', 'in {{n}} days', { n: e.daysLeft })); }
    h += '</section><section class="pg-card pg-side pc-exam"><div><p>' + E(a.T('exam-h', 'Exam')) + '</p><h3>' + E(x ? x.title : T('no-exam', 'No date yet')) + '</h3>' + (x ? '<p>' + E(left(x)) + '</p>' : '') +
      ahead.slice(1).map(function (e) { return '<p>' + E(e.title + ': ' + left(e)) + '</p>'; }).join('') + set + (x && x.total ? '<a class="pc-link" href="' + E(m.planHref) + '">' + E(T('plan', 'Revision plan')) + '</a>' : '') + '</div><div>' +
      (unsure.length ? '<p>' + E(T('unsure', 'You marked as unsure')) + '</p><h3 class="small">' + unsure.slice(0, 4).map(function (t) { return E(t.topic); }).join('<br>') + '</h3>' : '<p>' + E(T('quiz-p', 'Test what you know from your notes and files.')) + '</p>') +
      '<button type="button" class="cp-btn" data-act="pc-quiz" data-id="' + E(m.key) + '">' + a.ic('brain', 17) + E(T('quiz', 'Quiz me')) + '</button></div></section></div>';

    /* library, notes, lesson */
    var lib = root.StudyLibrary, notes = m.notes.filter(function (o) { return !lib || o.n.kind === 'note'; });
    var soon = m.lessons.filter(function (l) { return l.at && l.at >= now && ['confirmed', 'awaiting_payment', 'pending'].indexOf(l.s.status) >= 0; }).pop(), last = m.lessons.filter(function (l) { return l.done; })[0], les = soon || last;
    h += '<div class="pg-top pc-low"><div class="pc-lib">' + (lib ? lib.courseShelf(a, m) : '<section class="pg-card"><h2>' + E(a.T('files', 'Files')) + '</h2>' + a.filesBlock(m) + '</section>') + '</div><section class="pg-card pc-notes"><header class="pg-wh"><h2>' + E(a.T('notes-h', 'Notes')) + '</h2>' + '<button type="button" class="cp-btn" data-act="add" data-kind="note"' + forCourse + a.storageOff() + '>' + a.ic('pen', 14) + E(a.T('cap-note', 'Note')) + '</button></header>' +
      (notes.length ? '<ul>' + notes.map(function (o) { return '<li><button type="button" data-act="edit" data-id="' + E(o.n.id) + '">' + E(o.n.title.replace(/\s*#[\p{L}\p{N}_-]+/gu, '').trim() || o.n.title) + '</button></li>'; }).join('') + '</ul>' : '<p>' + E(T('no-notes', 'Write down what the lecturer stressed. Quiz me can ask you about it later.')) + '</p>') +
      '<h2 class="pc-les">' + E(soon ? T('next-les', 'Next lesson') : last ? T('last-les', 'Last lesson') : a.T('tutoring', 'Tutoring')) + '</h2>' + (les ? '<a class="pc-lesson" href="#/sessions"><b>' + E(les.tutor) + '</b><span>' + E(les.at ? a.fmt(les.at, { day: 'numeric', month: 'long' }) + ', ' + a.fmtTime(les.at) : '') + '</span></a>' : '<p>' + E(T('no-les', 'No lessons for this course yet.')) + '</p>') + '</section></div>';

    /* class times and leaving the course */
    var cls = m.classes.map(function (c) { return a.fmt(new Date(2024, 0, c.weekday), { weekday: 'short' }) + ' ' + c.start + (c.room ? ' (' + c.room + ')' : ''); }).join(', ');
    if (cls || m.followed) h += '<footer class="pc-foot">' + (cls ? '<p>' + E(T('classes', 'Classes: {{c}}', { c: cls })) + '</p>' : '') + (m.followed ? '<button type="button" class="cp-btn" data-act="unfollow" data-id="' + E(m.followId) + '">' + E(a.T('remove-course', 'Remove from my courses')) + '</button>' : '') + '</footer>';
    return h + '</div>';
  }

  function act(b, a) {
    var k = b.getAttribute('data-act'), id = b.getAttribute('data-id');
    if (k === 'pc-more') { open[id] = !open[id]; a.render(); return; }
    if (k === 'pc-quiz') { a.lib.remember('quizcourse', id); location.hash = '#/learn'; }
  }

  root.StudyCourse = { todo: todo, view: view, act: act };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.StudyCourse;
})(typeof window !== 'undefined' ? window : globalThis);
