/* Study Campus, My courses (#/courses): the semester as a solar system.
 *
 * The sun is the semester, every course is a planet and every open deadline or exam is one of its moons.
 *   planet ring   share of the course's work that is done
 *   moon          a deadline (small) or an exam (large, amber); closer when sooner, touching and red when late
 *   nearest orbit the course that needs the student most
 * Choosing the sun or a planet fills the panel next to it. Cards and List show the same courses without 3D, and take
 * over by themselves where 3D is not available. The rules live in studyhq-courses-logic.js; nothing here uses AI.
 * Data and saving belong to studyhq.js (api.semesters); three.js is loaded only for the Universe view. */
(function (root) {
  'use strict';
  var L = root.StudyCoursesLogic, api = null, S = null, H = null, sky = null, three = null, flat = false, list = [], noFlight = root.matchMedia('(prefers-reduced-motion: reduce)');
  var st = { view: null, filter: 'all', sel: null, term: 'now' };
  function T(k, en, v) { return api.T('uc.' + k, en, v); }
  function E(s) { return api.esc(s == null ? '' : s); }
  function N(k, n, one, many) { return T(k + (n === 1 ? '-1' : '-n'), n === 1 ? one : many, { n: n }); }
  function phone() { return root.innerWidth <= 760; }
  var ICON = {
    universe: '<circle cx="12" cy="12" r="3.4"/><ellipse cx="12" cy="12" rx="10" ry="4.6" transform="rotate(-24 12 12)"/>',
    cards: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    list: '<path d="M8.5 6h12M8.5 12h12M8.5 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    box: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>'
  };
  function own(n, s) { return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[n] + '</svg>'; }

  /* ---------------------------------------------------------------- the student's courses, read by the rules */
  function gather() {
    var q = api.lib && api.lib.recall('quiz:' + (S.uid || 'demo')), syl = root.StudySyllabus && root.StudySyllabus.rows ? root.StudySyllabus.rows() : [];
    var input = { now: new Date(), files: S.files, cardStates: S.cardStates, tasksByExam: S.tasksByExam, dailyMinutes: api.ui.capacity, quizzes: q && q.sessions };
    function read(c, archived) {
      return L.course(Object.assign({}, c, { archived: archived, color: api.colorOf(c.key), href: api.courseHref(c.key), syllabus: syl.filter(function (r) { return r.course_key === c.key; })[0] }), input);
    }
    var old = api.semesters.courses(st.term === 'now' ? null : st.term).map(function (c) { return read(c, true); });
    return { now: L.order(S.courses.list.map(function (c) { return read(c, false); })), old: L.order(old) };
  }

  /* ---------------------------------------------------------------- wording */
  function inDays(n) { return n < 0 ? N('late', -n, '1 day late', '{{n}} days late') : n === 0 ? T('today', 'today') : n === 1 ? T('tomorrow', 'tomorrow') : T('in', 'in {{n}} days', { n: n }); }
  function stateText(k) { return { now: T('s-now', 'Needs attention'), behind: T('s-behind', 'Falling behind'), ok: T('s-ok', 'On track'), 'new': T('s-new', 'Nothing to track yet'), done: T('s-done', 'Completed') }[k]; }
  function chip(k) { return '<span class="uc-st ' + k + '">' + api.ic({ now: 'alert', behind: 'clock', ok: 'tick', 'new': 'plus', done: 'seal' }[k], 13) + E(stateText(k)) + '</span>'; }
  function why(r) {
    switch (r.k) {
      case 'late': return r.days < 1 ? T('w-late0', '“{{t}}” was due earlier today', { t: r.title }) : T(r.days === 1 ? 'w-late1' : 'w-late', r.days === 1 ? '“{{t}}” is 1 day late' : '“{{t}}” is {{n}} days late', { t: r.title, n: r.days });
      case 'tight': return T('w-tight', '“{{t}}” needs about {{m}} and is due {{d}}', { t: r.title, m: api.mins(r.minutes), d: inDays(r.days) });
      case 'unstarted': return T('w-unst', '“{{t}}” is due {{d}} and not started', { t: r.title, d: inDays(r.days) });
      case 'missed': return T(r.n === 1 ? 'w-miss1' : 'w-miss', r.n === 1 ? '1 revision step for {{t}} has slipped' : '{{n}} revision steps for {{t}} have slipped', { t: r.title, n: r.n });
      case 'no_plan': return T('w-plan', '{{t}} is {{d}} and has no revision plan', { t: r.title, d: inDays(r.days) });
      case 'exam_low': return T('w-low', '{{t}} is {{d}} and readiness is {{n}}%', { t: r.title, d: inDays(r.days), n: r.score });
    }
    return '';
  }
  function nextText(c) { var d = c.deadlines[0]; return d ? d.title + ', ' + inDays(d.days) : c.archived ? T('archived', 'Archived') : T('no-dates', 'No dates coming up'); }
  function pctText(p) { return p.total ? T('done-of', '{{d}} of {{t}} done', { d: p.done, t: p.total }) : T('no-work', 'No work added yet'); }

  /* ---------------------------------------------------------------- shared pieces */
  function bar(pct, label, mark) { return '<span class="uc-bar" role="img" aria-label="' + E(label) + '"><i style="width:' + (pct || 0) + '%"></i>' + (mark == null ? '' : '<b style="inset-inline-start:' + mark + '%"></b>') + '</span>'; }
  function resumeText(r) {
    if (r.k === 'file') return r.pages ? T('r-file', '{{t}}, page {{p}} of {{n}}', { t: r.title, p: r.page, n: r.pages }) : r.title;
    if (r.k === 'quiz') return T('r-quiz', 'Your quiz, question {{p}} of {{n}}', { p: Math.min(r.n + 1, r.of), n: r.of });
    return r.title;
  }
  // The button goes to what was open last; a course with nothing open yet starts with its first unread file.
  function go(c, full) {
    var r = c.resume, fresh = !r && S.files.filter(function (f) { return f.mime === 'application/pdf' && (f.course_key || H.courseKey(f.course_label)) === c.key; })[0];
    if (!r && !fresh) return full ? '<a class="cp-btn pri uc-go" href="' + E(c.href) + '">' + api.ic('arrow', 16) + '<span>' + E(T('open', 'Open course')) + '</span></a>' : '';
    var k = r ? r.k : 'file', id = r ? r.id || c.key : fresh.id, text = r ? resumeText(r) : String(fresh.name).replace(/\.pdf$/i, '');
    return '<button type="button" class="cp-btn ' + (full ? 'pri ' : '') + 'uc-go" data-act="uc-go" data-id="' + E(c.key + '|' + k + '|' + id + '|' + (r && r.page || 1)) + '" title="' + E(text) + '">' + api.ic('play', 14) + '<span>' + (full ? '<b>' + E(r ? T('continue', 'Continue studying') : T('start', 'Start reading')) + '</b><small>' + E(text) + '</small>' : E(r ? T('cont', 'Continue') : T('start-s', 'Start'))) + '</span></button>';
  }
  function dlRow(d, c) {
    var box = d.exam || !c ? '<i class="uc-dot' + (d.exam ? ' exam' : '') + (d.late ? ' late' : '') + '"></i>' : api.checkbox('done', d.id, false, api.T('mark-done', 'Mark “{{t}}” done', { t: d.title }), !S.itemsReady);
    var sub = [d.exam ? T('exam', 'Exam') : null, d.weight ? T('weight', '{{n}}% of the grade', { n: d.weight }) : null, d.course].filter(Boolean).join(' · ');
    return '<li' + (d.late ? ' class="late"' : '') + '>' + box + '<span><b>' + E(d.title) + '</b>' + (sub ? '<small>' + E(sub) + '</small>' : '') + '</span><em>' + E(inDays(d.days)) + '</em></li>';
  }

  /* ---------------------------------------------------------------- panel: one course */
  function readyBlock(c) {
    var R = c.readiness, line = {
      quiz: function (p) { return p.pct == null ? (p.n ? T('q-few', '{{n}} answers so far, counts from {{m}}', { n: p.n, m: L.MIN_ANSWERS }) : T('q-none', 'No quiz answers yet')) : T('q-line', '{{r}} of {{n}} answers right', { r: p.right, n: p.n }); },
      revision: function (p) { return p.pct == null ? T('v-none', 'No revision plan yet') : T('v-line', '{{r}} of {{n}} steps done', { r: p.right, n: p.n }); },
      topics: function (p) { return p.pct == null ? T('t-none', 'No syllabus yet') : T('t-line', '{{r}} of {{n}} topics covered', { r: p.right, n: p.n }); }
    }, name = { quiz: T('p-quiz', 'Quiz answers'), revision: T('p-rev', 'Revision plan'), topics: T('p-top', 'Syllabus') };
    return '<details class="uc-ready"><summary><span>' + E(T('readiness', 'Readiness')) + '</span><strong>' + (R.score == null ? E(T('not-yet', 'Not enough yet')) : R.score + '%') + '</strong>' + bar(R.score, T('readiness', 'Readiness') + ' ' + (R.score || 0) + '%') + '</summary><dl>' +
      R.parts.map(function (p) { return '<div><dt>' + E(name[p.k]) + '</dt><dd>' + E(line[p.k](p)) + '</dd><dd class="n">' + (p.pct == null ? '–' : p.pct + '%') + '</dd></div>'; }).join('') + '</dl><p>' +
      E(R.score == null ? T('ready-need', 'Shown once two of these three have something in them.') : T('ready-how', 'Quiz answers count 40%, revision 30% and syllabus 30%. A topic is covered when you have a note, a file or a finished revision step on it. It describes your preparation and does not predict a grade.')) + '</p></details>';
  }
  function coursePanel(c) {
    var p = c.progress, rs = c.health.reasons, dl = c.deadlines.slice(0, 4), more = c.deadlines.length - dl.length, lesson = p.nextLesson;
    return '<header><span class="uc-pl" style="--c:' + c.color + '"></span><div><h2>' + E(c.label) + '</h2>' + chip(c.health.state) + '</div><button type="button" class="uc-x" data-act="uc-sel" data-id="" aria-label="' + E(T('back-sem', 'Back to the semester')) + '">×</button></header>' +
      (rs.length ? '<ul class="uc-why">' + rs.slice(0, 3).map(function (r) { return '<li class="' + r.level + '">' + E(why(r)) + '</li>'; }).join('') + '</ul>' : '') +
      go(c, true) +
      '<div class="uc-meter"><span>' + E(T('work', 'Work done')) + '</span><strong>' + E(pctText(p)) + '</strong>' + bar(p.pct, T('work', 'Work done') + ' ' + (p.pct || 0) + '%') + '</div>' + (c.archived ? '' : readyBlock(c)) +
      (c.archived ? '<button type="button" class="cp-btn" data-act="uc-restore" data-id="' + E(c.followId) + '">' + E(T('restore', 'Bring back to this semester')) + '</button>'
        : '<h3>' + E(T('coming', 'Deadlines and exams')) + '</h3>' + (dl.length ? '<ul class="uc-dl">' + dl.map(function (d) { return dlRow(d, c); }).join('') + '</ul>' : '<p class="uc-mu">' + E(T('no-dates', 'No dates coming up')) + '</p>') +
          (more > 0 ? '<a class="uc-a" href="' + E(c.href) + '">' + E(N('more', more, '1 more', '{{n}} more')) + '</a>' : '')) +
      '<nav class="uc-to" aria-label="' + E(c.label) + '"><a href="' + E(c.href) + '">' + api.ic('book', 17) + E(T('course', 'Course')) + '</a>' +
        '<button type="button" data-act="lib-course" data-id="' + E(c.key) + '">' + api.ic('books', 17) + E(T('library', 'Library')) + '</button>' +
        (c.archived ? '' : '<button type="button" data-act="uc-quiz" data-id="' + E(c.key) + '">' + api.ic('brain', 17) + E(T('quiz', 'Quiz me')) + '</button>' +
          '<a href="exam-planner.html?course=' + encodeURIComponent(c.label) + '">' + api.ic('cal', 17) + E(T('plan', 'Revision plan')) + '</a>' +
          (lesson ? '<a href="#/sessions">' + api.ic('cap', 17) + E(T('lesson', 'Lesson {{d}}', { d: api.relDay(lesson.at) })) + '</a>' : '<a href="find-tutors.html?q=' + encodeURIComponent(c.label) + '">' + api.ic('cap', 17) + E(T('tutor', 'Find a tutor')) + '</a>')) + '</nav>';
  }

  /* ---------------------------------------------------------------- panel: the semester */
  function termLine(t) { return !t ? '' : t.before ? T('t-before', 'Starts {{d}}', { d: api.fmt(t.start, { day: 'numeric', month: 'long' }) }) : t.after ? T('t-after', 'Ended {{d}}', { d: api.fmt(t.end, { day: 'numeric', month: 'long' }) }) : T('t-week', 'Week {{w}} of {{n}}, {{d}} days left', { w: t.week, n: t.weeks, d: t.daysLeft }); }
  function semesterPanel(courses, past) {
    var o = L.overall(courses), t = past ? null : api.term(), look = courses.filter(function (c) { return c.health.state === 'now' || c.health.state === 'behind'; });
    var next = courses.reduce(function (a, c) { return a.concat(c.deadlines.map(function (d) { return Object.assign({ course: c.label }, d); })); }, []).sort(function (a, b) { return a.when - b.when; }).slice(0, 4);
    return '<header><span class="uc-pl sun"></span><div><h2>' + E(past ? past.name : t ? t.name : T('this', 'This semester')) + '</h2><p class="uc-mu">' + E(past ? T('p-dates', '{{a}} to {{b}}', { a: api.fmt(H.parseDay(past.start), { month: 'short', year: 'numeric' }), b: api.fmt(H.parseDay(past.end), { month: 'short', year: 'numeric' }) }) : t ? termLine(t) : T('no-term', 'Add your term dates to see how far along you are.')) + '</p></div></header>' +
      (past || t ? '' : '<button type="button" class="cp-btn" data-act="term">' + api.ic('cal', 15) + E(T('add-term', 'Add term dates')) + '</button>') +
      '<div class="uc-meter"><span>' + E(T('work', 'Work done')) + '</span><strong>' + (o.all ? E(T('sum', '{{p}}% ({{d}} of {{t}})', { p: o.pct, d: o.done, t: o.all })) : E(T('no-work', 'No work added yet'))) + '</strong>' + bar(o.pct, T('work', 'Work done') + ' ' + (o.pct || 0) + '%', t && !t.before && !t.after ? t.pct : null) +
      (t && !t.before && !t.after ? '<small>' + E(T('gone', 'The marker shows how much of the term has passed: {{n}}%.', { n: t.pct })) + '</small>' : '') + '</div>' +
      (past ? '<p class="uc-mu">' + E(T('past-how', 'Choose a planet to open that course, its notes and its files.')) + '</p>' : (look.length ? '<h3>' + E(T('look', 'Where to look first')) + '</h3><ul class="uc-look">' + look.slice(0, 3).map(function (c) { return '<li><button type="button" data-act="uc-sel" data-id="' + E(c.key) + '"><span class="uc-pl" style="--c:' + c.color + '"></span><span><b>' + E(c.label) + '</b><small>' + E(why(c.health.reasons[0])) + '</small></span></button></li>'; }).join('') + '</ul>'
        : courses.some(function (c) { return c.health.state === 'ok'; }) ? '<p class="uc-good">' + api.ic('tick', 16) + E(T('all-good', 'Nothing needs your attention right now.')) + '</p>'
        : courses.length ? '<p class="uc-mu">' + E(T('all-new', 'Add a deadline or an exam date to a course. It then appears here as a moon, and this panel shows where to look first.')) + '</p>' : '') +
        (next.length ? '<h3>' + E(T('next', 'Next across all courses')) + '</h3><ul class="uc-dl">' + next.map(function (d) { return dlRow(d, null); }).join('') + '</ul>' : '') +
        '<div class="uc-foot"><a class="uc-a" href="#/progress">' + E(T('progress', 'My progress')) + '</a>' + (S.follows.length ? '<button type="button" class="uc-a" data-act="uc-archive">' + E(T('archive', 'Archive this semester')) + '</button>' : '') + '</div>');
  }

  /* ---------------------------------------------------------------- cards and list */
  function cards(l) {
    return '<div class="uc-cards">' + l.map(function (c) {
      var d = c.deadlines[0], r = c.readiness.score;
      return '<article class="uc-card"><header><span class="uc-pl" style="--c:' + c.color + '"></span><h3><a href="' + E(c.href) + '">' + E(c.label) + '</a></h3>' + chip(c.health.state) + '</header>' +
        '<p class="uc-one">' + E(c.health.reasons.length ? why(c.health.reasons[0]) : nextText(c)) + '</p>' +
        '<div class="uc-meter"><span>' + E(T('work', 'Work done')) + '</span><strong>' + E(pctText(c.progress)) + '</strong>' + bar(c.progress.pct, T('work', 'Work done') + ' ' + (c.progress.pct || 0) + '%') + '</div>' +
        '<div class="uc-two"><span>' + E(T('readiness', 'Readiness')) + '<b>' + (r == null ? '–' : r + '%') + '</b></span><span>' + E(d ? d.exam ? T('next-exam', 'Next exam') : T('next-due', 'Next deadline') : T('next-due', 'Next deadline')) + '<b' + (d && d.late ? ' class="late"' : '') + '>' + E(d ? inDays(d.days) : '–') + '</b></span></div>' +
        '<footer>' + (c.archived ? '<button type="button" class="cp-btn" data-act="uc-restore" data-id="' + E(c.followId) + '">' + E(T('restore-s', 'Bring back')) + '</button>' : go(c, true)) + '</footer></article>';
    }).join('') + '</div>';
  }
  function table(l) {
    return '<div class="uc-tab"><table><thead><tr><th>' + E(T('course', 'Course')) + '</th><th>' + E(T('status', 'Status')) + '</th><th>' + E(T('work', 'Work done')) + '</th><th>' + E(T('readiness', 'Readiness')) + '</th><th>' + E(T('up-next', 'Next up')) + '</th><th><span class="sr">' + E(T('cont', 'Continue')) + '</span></th></tr></thead><tbody>' + l.map(function (c) {
      return '<tr><th scope="row"><a href="' + E(c.href) + '"><span class="uc-pl" style="--c:' + c.color + '"></span>' + E(c.label) + '</a></th><td>' + chip(c.health.state) + '</td><td class="w" data-l="' + E(T('work', 'Work done')) + '">' + (c.progress.total ? c.progress.done + '/' + c.progress.total : '–') + bar(c.progress.pct, pctText(c.progress)) + '</td><td class="r" data-l="' + E(T('readiness', 'Readiness')) + '">' + (c.readiness.score == null ? '–' : c.readiness.score + '%') + '</td><td class="x">' + E(nextText(c)) + '</td><td class="g">' + (c.archived ? '<button type="button" class="cp-btn" data-act="uc-restore" data-id="' + E(c.followId) + '">' + E(T('restore-s', 'Bring back')) + '</button>' : go(c)) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }

  /* ---------------------------------------------------------------- the page */
  function view(a, m) {
    api = a; S = a.S; H = a.H;
    var terms = api.semesters.list(), past = terms.filter(function (t) { return t.id === st.term; })[0]; if (!past) st.term = 'now';
    var g = gather(), mine = past ? g.old : g.now, all = past ? g.old : g.now.concat(g.old);
    if (!st.view) st.view = (api.lib && api.lib.recall('courses-view')) || (phone() && g.now.length > 8 ? 'cards' : 'universe');
    if (st.filter !== 'all' && past) st.filter = 'all';
    var shown = past ? mine : st.filter === 'all' ? g.now : all.filter(L.FILTERS[st.filter]), mode = flat && st.view === 'universe' ? 'cards' : st.view;
    // Completed courses have left the sky of this semester, so that filter brings them into it.
    list = st.filter === 'done' ? shown : mine;
    if (st.sel && !list.some(function (c) { return c.key === st.sel; })) st.sel = null;
    var sel = list.filter(function (c) { return c.key === st.sel; })[0];
    var names = [['all', T('f-all', 'All courses')], ['late', T('f-late', 'Overdue')], ['due', T('f-due', 'Due in 14 days')], ['exam', T('f-exam', 'Exam ahead')], ['done', T('f-done', 'Completed')]];
    var head = '<div class="uc-top"><div class="uc-sem">' + (terms.length ? '<label><span class="sr">' + E(T('semester', 'Semester')) + '</span><select data-act="uc-term"><option value="now">' + E((api.term() || {}).name || T('this', 'This semester')) + '</option>' + terms.map(function (t) { return '<option value="' + E(t.id) + '"' + (t.id === st.term ? ' selected' : '') + '>' + E(t.name) + '</option>'; }).join('') + '</select></label>' : api.term() ? '<b>' + E(api.term().name) + '</b>' : '') + '</div>' +
      '<button type="button" class="cp-btn" data-act="ical"' + a.storageOff() + '>' + a.ic('cal', 16) + E(a.T('import-tt', 'Import timetable')) + '</button><button type="button" class="cp-btn pri" data-act="add-course">' + a.ic('plus', 16) + E(a.T('add-course', 'Add a course')) + '</button></div>';
    if (!g.now.length && !g.old.length) return '<div id="ucRoot">' + head + '<section class="uc-empty"><div class="uc-stage" data-uc-stage></div><div><h2>' + E(T('empty-h', 'Your semester starts here')) + '</h2><p>' + E(T('empty', 'Import your timetable or add a course. Each one becomes a planet, and its deadlines and exams circle it as moons.')) + '</p></div></section>' + suggest(m) + '</div>';
    var tools = '<div class="uc-tools"><div class="uc-f" role="group" aria-label="' + E(T('filter', 'Show')) + '">' + (past ? '<p class="uc-mu">' + E(T('past-note', 'An earlier semester. Its notes and files are still in your library.')) + '</p>' : names.map(function (n) { var k = n[0], num = k === 'all' ? g.now.length : all.filter(L.FILTERS[k]).length; return '<button type="button" data-act="uc-filter" data-v="' + k + '" aria-pressed="' + (st.filter === k) + '">' + E(n[1]) + '<b' + (k === 'late' && num ? ' class="late"' : '') + '>' + num + '</b></button>'; }).join('')) + '</div>' +
      '<div class="uc-v" role="group" aria-label="' + E(T('view', 'View')) + '">' + [['universe', T('v-uni', 'Universe')], ['cards', T('v-cards', 'Cards')], ['list', T('v-list', 'List')]].map(function (v) { return '<button type="button" data-act="uc-view" data-v="' + v[0] + '" aria-pressed="' + (mode === v[0]) + '"' + (flat && v[0] === 'universe' ? ' disabled title="' + E(T('no-3d', 'This device can’t draw the 3D view.')) + '"' : '') + '>' + own(v[0], 17) + '<span>' + E(v[1]) + '</span></button>'; }).join('') + '</div></div>';
    var none = shown.length ? '' : '<p class="uc-none">' + E({ late: T('n-late', 'Nothing is overdue.'), due: T('n-due', 'Nothing is due in the next 14 days.'), exam: T('n-exam', 'No exam dates ahead. Add one on the course page.'), done: T('n-done', 'No completed courses yet. A course moves here when its exam has passed and nothing is open, or when you archive it.') }[st.filter] || T('n-all', 'No courses in this semester.')) + '</p>';
    var body = mode === 'universe'
      ? '<section class="uc-sys" aria-label="' + E(T('sys', 'Your semester')) + '"><div class="uc-stage" data-uc-stage></div>' + (sel ? '<button type="button" class="uc-back" data-act="uc-sel" data-id="">' + api.ic('arrow', 17) + E(T('back-all', 'All courses')) + '</button>' : '') + '<div class="uc-panel" aria-live="polite">' + (none && st.filter !== 'all' ? none : '') + (sel ? coursePanel(sel) : semesterPanel(mine, past)) + '</div></section><p class="uc-key"><span><i class="k-ring"></i>' + E(T('k-ring', 'Ring: work done')) + '</span><span><i class="k-moon"></i>' + E(T('k-moon', 'Moon: a deadline, closer when sooner')) + '</span><span><i class="k-exam"></i>' + E(T('k-exam', 'Large moon: an exam')) + '</span><span><i class="k-late"></i>' + E(T('k-late', 'Red: overdue')) + '</span></p>'
      : none || (mode === 'cards' ? cards(shown) : table(shown));
    return '<div id="ucRoot">' + head + tools + body + (past ? '' : suggest(m)) + '</div>';
  }
  function suggest(m) {
    return m.suggestions.length ? '<div class="cp-panel uc-sug"><h2>' + E(api.T('from-lessons', 'From your lessons')) + '</h2>' + m.suggestions.slice(0, 5).map(function (s) { return '<button type="button" class="cp-btn" data-act="follow" data-label="' + E(s.label) + '">' + api.ic('plus', 14) + E(s.label) + '</button>'; }).join('') + '</div>' : '';
  }

  /* ---------------------------------------------------------------- keeping the sky alive while the page redraws */
  function webgl() { try { var c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch (e) { return false; } }
  function after() {
    var slot = document.querySelector('[data-uc-stage]');
    if (!slot) { leave(); return; }
    if (flat) return;
    if (!sky && (!webgl() || (navigator.connection && navigator.connection.saveData))) return giveUp();
    if (sky) { slot.replaceWith(sky.el); sky.set(scene()); return; }
    three = three || Promise.all([import('./vendor/three/0.170.0/three.module.min.js'), root.StudyUniverse || load('studyhq-universe.js?v=2')]);
    three.then(function (r) {
      var now = document.querySelector('[data-uc-stage]'); if (!now || sky) return;
      sky = root.StudyUniverse(r[0], { pick: pick, reduce: noFlight, lost: giveUp }); now.replaceWith(sky.el); sky.set(scene());
    }).catch(function () { three = null; giveUp(); });
  }
  function load(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  function giveUp() { flat = true; leave(); redraw(); }
  function leave() { if (sky) { sky.stop(); sky = null; } }
  function scene() {
    var o = L.overall(list), f = st.filter;
    return { sel: st.sel, sun: { pct: o.pct, aria: T('sun-a', 'Semester overview') + (o.pct == null ? '' : ', ' + T('work', 'Work done') + ' ' + o.pct + '%') },
      courses: list.map(function (c) {
        return { key: c.key, label: c.label, color: c.color, pct: c.progress.pct || 0, state: c.health.state, note: c.health.state === 'now' || c.health.state === 'behind' ? stateText(c.health.state) : '', dim: f !== 'all' && f !== 'done' && !L.FILTERS[f](c),
          moons: c.deadlines.slice(0, 5).map(function (d) { return { at: L.moonAt(d.days), late: d.late, exam: d.exam, title: d.title, when: inDays(d.days) }; }) };
      }) };
  }
  function redraw(keep) {
    var r = document.getElementById('ucRoot'); if (!r || !api) return;
    var f = document.activeElement, sig = f && r.contains(f) && f.getAttribute('data-act') ? '[data-act="' + f.getAttribute('data-act') + '"]' + ['data-id', 'data-v'].map(function (k) { return f.hasAttribute(k) ? '[' + k + '="' + CSS.escape(f.getAttribute(k)) + '"]' : ''; }).join('') : null;
    var box = document.createElement('div'); if (sky) sky.el.remove();
    box.innerHTML = view(api, { suggestions: S.courses.suggestions }); r.replaceWith(box.firstChild); after();
    var again = keep || sig && document.querySelector('#ucRoot ' + sig); if (again && again.focus) again.focus({ preventScroll: true });
  }
  function pick(key, el) { st.sel = key || null; redraw(el); }

  /* ---------------------------------------------------------------- what the buttons do */
  function act(b) {
    var a = b.getAttribute('data-act'), id = b.getAttribute('data-id');
    if (a === 'uc-sel') { pick(id); return; }
    if (a === 'uc-filter') { st.filter = b.getAttribute('data-v'); st.sel = null; redraw(); return; }
    if (a === 'uc-view') { st.view = b.getAttribute('data-v'); if (api.lib) api.lib.remember('courses-view', st.view); if (st.view !== 'universe') leave(); redraw(); return; }
    if (a === 'uc-quiz') { quiz(id); return; }
    if (a === 'uc-archive') { api.semesters.archive(); return; }
    if (a === 'uc-restore') { b.disabled = true; api.semesters.restore(id); return; }
    if (a === 'uc-go') {
      var p = id.split('|'), page = +p.pop(), file = p.slice(2).join('|');
      if (p[1] === 'quiz') quiz(p[0]);
      else if (p[1] === 'file') {
        var it = root.StudyLibrary.items(api).filter(function (i) { return i.file && String(i.file.id) === file; })[0];
        if (!it || !root.StudyLibrary.openAt(api, it.key, page)) location.hash = '#/library';
      } else if (p[1] === 'note') api.lib.edit(file);
      else location.hash = api.courseHref(p[0]);
    }
  }
  function quiz(key) { api.lib.remember('quizcourse', key); location.hash = '#/learn'; }
  document.addEventListener('change', function (e) { if (e.target.matches && e.target.matches('select[data-act="uc-term"]')) { st.term = e.target.value; st.sel = null; st.filter = 'all'; redraw(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && st.sel && document.getElementById('ucRoot') && !document.querySelector('dialog[open]')) pick(null); });

  root.StudyCourses = { view: view, after: after, leave: leave, act: act, show: function (t) { st.term = t || 'now'; st.sel = null; st.filter = 'all'; } };
})(window);
