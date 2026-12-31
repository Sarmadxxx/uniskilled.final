/* Study Campus, Today (#/today): the reading room. A short briefing, one task at a time, the rest in deadline order,
 * and the day's agenda beside a library picture that follows the time of day.
 * Everything shown comes from the student's own rows (studyhq.js, S). The order is the score of studyhq-logic.js whatNext(),
 * inside deadline tiers, so work due by tomorrow can never be pushed out by a longer plan. Nothing here writes to the
 * database itself: ticking, adding and undoing go through api.today (studyhq.js).
 *   StudyToday.view(api)  .act(button, api)  .form(date) + .wire(api) + .read(api) for Quick add   styles: studyhq-today.css */
window.StudyToday = (function () {
  'use strict';
  const T = (k, en, v) => window.I18N ? window.I18N.t('studyhq.js.td.' + k, en, v) : en.replace(/\{\{(\w+)\}\}/g, (m, x) => v && x in v ? v[x] : m);
  let a, H, S, day = null, cur = null, all = false, undo = null, named = false, busy = false, timer = 0, hideAt = 0;
  const shut = new Set();
  const esc = s => a.esc(s);
  const ICON = {
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', down: '<path d="M6 9l6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', late: '<path d="M12 4l9 16H3zM12 10v4.5M12 17.2v.1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>', cal: '<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7"/>', later: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'
  };
  const ic = (k, s) => '<svg class="i' + (k === 'left' || k === 'right' || k === 'arrow' ? ' flip-rtl' : '') + '" width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" aria-hidden="true">' + ICON[k] + '</svg>';

  /* ---------- dates and words ---------- */
  const now = () => new Date(), today = () => H.startOfDay(now()), sel = () => day ? H.parseDay(day) : today();
  const days = d => Math.round((H.startOfDay(d) - today()) / 864e5), isToday = d => days(d) === 0;
  const pad = n => String(n).padStart(2, '0'), clock = d => pad(d.getHours()) + ':' + pad(d.getMinutes()), hm = s => { const p = s.split(':'); return +p[0] * 60 + +p[1]; }, at = m => pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const rel = d => { const x = days(d); return x === 0 ? T('today', 'today') : x === 1 ? T('tomorrow', 'tomorrow') : x === -1 ? T('yesterday', 'yesterday') : x > 1 && x < 7 ? a.fmt(d, { weekday: 'long' }) : a.fmt(d, { day: 'numeric', month: 'short' }); };
  const inDays = x => x === 0 ? T('today', 'today') : x === 1 ? T('tomorrow', 'tomorrow') : T('in-days', 'in {{n}} days', { n: x });
  const tasksN = x => x === 1 ? T('task-1', '1 task') : T('task-n', '{{n}} tasks', { n: x });
  const dot = c => '<i class="dot" style="background:' + esc(c) + '"></i>';
  const work = () => S.items.filter(i => i.kind === 'assignment' || i.kind === 'task');
  const revision = () => S.exams.flatMap(x => (S.tasksByExam[x.id] || []).map(t => ({ t, x })));
  const stepName = (kind, topic) => kind === 'practice' ? topic : T('revise', 'Revise: {{t}}', { t: topic });

  /* ---------- what to do first ---------- */
  const TIERS = () => [T('t0', 'Due by tomorrow'), T('t1', 'Overdue'), T('t2', 'Planned for today'), T('t3', 'Due this week'), T('t4', 'Later')];
  const TIPS = () => [T('p0', 'Finish these before anything else'), T('p1', 'Past the date, still open'), T('p2', 'Your plan for the day'), T('p3', 'Good to start early'), T('p4', 'No rush yet')];
  const TICONS = ['bolt', 'late', 'sun', 'cal', 'later'];
  function ranked() {
    const t = now(), got = {}, out = [], old = H.addDays(today(), -30);
    const warn = H.earlyWarning({ items: S.items, exams: S.exams, tasksByExam: S.tasksByExam, now: t });
    for (let i = 0; i < 30; i++) {
      const tbe = {}; for (const k in S.tasksByExam) tbe[k] = S.tasksByExam[k].filter(x => !got[x.id]);
      const r = H.whatNext({ items: S.items.filter(x => !got[x.id]), exams: S.exams, tasksByExam: tbe, minutesFree: 120, dailyMinutes: a.ui.capacity || 120, now: t, pin: warn && warn.firstId });
      if (!r.pick) break;
      got[r.pick.id] = 1; out.push(r.pick);
    }
    // what the score leaves out (nothing pressing, or more than a week late) follows in plain due order; a month late is on the deadlines page
    work().filter(i => { const d = H.dueOf(i); return i.status !== 'done' && i.status !== 'blocked' && !got[i.id] && !(d && d < old); }).sort((x, y) => (H.dueOf(x) || 9e15) - (H.dueOf(y) || 9e15))
      .forEach(i => out.push({ type: i.kind, id: String(i.id), title: i.title, course: i.course_label, due: H.dueOf(i), minutes: Math.min(120, i.estimate_min || H.DEFAULT_EST[i.kind]), ref: i }));
    return out.map((p, i) => {
      const s = Object.assign({}, p, { order: i, color: a.colorOf(H.courseKey(p.course)) }), d = p.due, x = d ? days(d) : null, real = p.ref.due_at, w = [];
      s.tier = p.type === 'exam_task' ? (x <= 1 ? 0 : 2) : real && d < t ? 1 : real && x <= 1 ? 0 : !real && d && x <= 0 ? 2 : d && x <= 7 ? 3 : 4;
      s.label = p.type === 'exam_task' ? stepName(p.kind, p.title) : p.title;
      if (p.type === 'exam_task') { w.push(T('exam-when', '{{e}} {{d}}', { e: p.examTitle, d: inDays(x) })); if (days(H.parseDay(p.ref.day)) < 0) w.push(T('step-late', 'revision day has passed')); else if (p.ref.unsure) w.push(T('unsure', 'you marked it unsure')); }
      else if (real) w.push(d < t ? T('was-due', 'Was due {{d}}', { d: rel(d) }) : T('due', 'Due {{d}}', { d: rel(d) + (x < 7 ? ', ' + clock(d) : '') }));
      else if (d) w.push(T('planned', 'Planned for {{d}}', { d: rel(d) }));
      else w.push(T('no-date', 'No date yet'));
      if (p.ref.weight_pct) w.push(a.T('weight', '{{n}}% of grade', { n: Number(p.ref.weight_pct) }));
      if (p.ref.status === 'doing') w.push(T('started', 'already started'));
      s.why = w; s.late = s.tier === 1;
      return s;
    }).sort((x, y) => x.tier - y.tier || x.order - y.order);
  }
  const doneToday = () => { const id = H.iso(today()), is = t => t && H.iso(new Date(t)) === id; return work().filter(i => i.status === 'done' && is(i.done_at)).length + revision().filter(r => is(r.t.done_at)).length; };

  /* ---------- one day ---------- */
  function dayModel(d) {
    const id = H.iso(d), t = now(), m = t.getHours() * 60 + t.getMinutes(), p = days(d), rows = [], any = [];
    S.timetable.filter(c => +c.weekday === (d.getDay() + 6) % 7 + 1).forEach(c => rows.push({ kind: 'class', a: hm(c.start), b: hm(c.end), title: c.course_label, sub: [c.kind, c.room].filter(Boolean).join(', '), key: H.courseKey(c.course_label) }));
    S.sessions.forEach(s => { const x = H.sessionStart(s); if (x && (s.status === 'confirmed' || s.status === 'completed') && H.iso(x) === id) { const b = x.getHours() * 60 + x.getMinutes(); rows.push({ kind: 'lesson', a: b, b: b + (s.duration_minutes || 60), title: lesson(s), sub: T('online', 'Online tutoring'), key: H.courseKey(s.subject) }); } });
    work().forEach(i => {
      if (i.due_at) { const x = new Date(i.due_at); if (H.iso(x) === id) { const b = x.getHours() * 60 + x.getMinutes(); rows.push({ kind: 'due', a: b, b: b, title: T('x-due', '{{t}} due', { t: i.title }), sub: i.course_label || '', key: a.keyOf(i), done: i.status === 'done' }); } }
      else if (i.planned_for === id) any.push({ id: i.id, title: i.title, done: i.status === 'done' });
    });
    revision().forEach(({ t: q }) => { if (String(q.day).slice(0, 10) === id) any.push({ id: q.id, step: 1, title: stepName(q.kind, q.topic), done: !!q.done_at }); });
    rows.sort((x, y) => x.a - y.a).forEach(r => { r.color = a.colorOf(r.key); r.state = r.done || p < 0 || (p === 0 && r.b < m) ? 'past' : p === 0 && r.a <= m && r.b > m ? 'now' : 'next'; });
    return { d, rows, any, min: m, exams: S.exams.filter(x => H.iso(H.parseDay(x.exam_date)) === id) };
  }
  const lesson = s => T('lesson', '{{s}} with {{t}}', { s: s.subject || a.T('lesson', 'Lesson'), t: s.tutor_name || a.T('your-tutor', 'your tutor') });
  function upcoming() {
    const t = now(), out = [];
    S.exams.forEach(x => { const d = H.parseDay(x.exam_date), p = S.tasksByExam[x.id] || []; if (d >= today()) out.push({ kind: 'exam', d, title: x.title, sub: [x.course_code !== x.title && x.course_code, p.length && T('steps', '{{d}} of {{t}} revision steps done', { d: p.filter(q => q.done_at).length, t: p.length })].filter(Boolean).join(', '), key: a.keyOf(x) }); });
    work().forEach(i => { if (i.kind === 'assignment' && i.status !== 'done' && i.due_at && new Date(i.due_at) > t) out.push({ kind: 'assignment', d: new Date(i.due_at), time: 1, title: i.title, sub: [i.course_label, i.weight_pct && a.T('weight', '{{n}}% of grade', { n: Number(i.weight_pct) })].filter(Boolean).join(', '), key: a.keyOf(i) }); });
    S.sessions.forEach(s => { const x = H.sessionStart(s); if (x && x > t && s.status === 'confirmed') out.push({ kind: 'session', d: x, time: 1, title: lesson(s), sub: T('len', '{{m}} online', { m: a.mins(s.duration_minutes || 60) }), key: H.courseKey(s.subject) }); });
    return out.sort((x, y) => x.d - y.d);
  }
  /* Continue studying: only books and papers with a reading position saved by the library's reader. */
  const resume = () => S.files.filter(f => f.library && f.library.page > 0 && f.library.opened && f.library.page < (f.pages || 1e9)).map(f => ({ id: f.id, title: String(f.name || '').replace(/\.pdf$/i, ''), at: new Date(f.library.opened), line: f.pages ? T('page-of', 'Page {{p}} of {{n}}', { p: f.library.page, n: f.pages }) : T('page', 'Page {{p}}', { p: f.library.page }) }))
    .sort((x, y) => y.at - x.at).slice(0, 3);
  const soonest = c => { const x = H.courseProgress(c, S.tasksByExam, now()).next; return x ? x.title + ', ' + rel(x.when) : T('nothing-dated', 'Nothing dated yet'); };

  /* The briefing is put together from the rows above, sentence by sentence. */
  function briefing(list, q) {
    const d = dayModel(today()), out = [], left = d.rows.filter(r => r.kind !== 'due' && r.state !== 'past'), urgent = list.filter(s => s.tier < 3), m = urgent.reduce((x, s) => x + s.minutes, 0), exam = upcoming().find(e => e.kind === 'exam' && days(e.d) <= 21);
    out.push(esc(urgent.length === 1 ? T('b-1', '1 thing to do today, about {{m}}.', { m: a.mins(m) }) : urgent.length ? T('b-n', '{{n}} things to do today, about {{m}}.', { n: urgent.length, m: a.mins(m) }) : list.length ? T('b-calm', 'Nothing is pressing today.') : T('b-done', 'You are up to date.')));
    if (left.length) out.push(esc(left[0].state === 'now' ? T('b-now', '{{t}} is on until {{h}}.', { t: left[0].title, h: at(left[0].b) }) : T('b-next', '{{t}} starts at {{h}}.', { t: left[0].title + (left[0].kind === 'class' && left[0].sub ? ' (' + left[0].sub + ')' : ''), h: at(left[0].a) })));
    else if (d.rows.some(r => r.kind === 'class')) out.push(esc(T('b-over', 'Classes are over for today.')));
    if (exam) out.push(esc(T('b-exam', '{{e}} is {{d}}.', { e: exam.title, d: inDays(days(exam.d)) })));
    if (q.total) out.push('<a href="#/learn">' + esc(q.total === 1 ? T('b-q1', '1 quiz question is ready') : T('b-qn', '{{n}} quiz questions are ready', { n: q.total })) + '</a>.');
    return out.join(' ');
  }

  /* ---------- drawing ---------- */
  const tick = (id, title, done, step) => '<button type="button" class="tick" role="checkbox" aria-checked="' + !!done + '" data-act="td-done" data-id="' + esc(id) + '"' + (step ? ' data-step="1"' : '') + ' aria-label="' + esc(done ? T('reopen-x', 'Reopen “{{t}}”', { t: title }) : a.T('mark-done', 'Mark “{{t}}” done', { t: title })) + '">' + ic('check', 16) + '</button>';
  const row = s => '<li data-row="' + esc(s.id) + '">' + tick(s.id, s.label, false, s.type === 'exam_task') + '<button type="button" class="tx" data-act="td-cur" data-id="' + esc(s.id) + '"><b>' + esc(s.label) + '</b><small>' + dot(s.color) + esc([s.course].concat(s.late ? s.why.slice(1) : s.why).filter(Boolean).join(' · ')) + '</small></button>' +
    (s.late ? '<span class="lt">' + esc(-days(s.due) > 1 ? T('late-n', '{{n}} days late', { n: -days(s.due) }) : -days(s.due) === 1 ? T('late-1', '1 day late') : T('late-0', 'late')) + '</span>' : '') + '<span class="mn">' + esc(a.mins(s.minutes)) + '</span></li>';
  const group = (rows, i) => { const open = !shut.has(i); return '<section class="grp g' + i + '"><h3><button type="button" data-act="td-fold" data-id="' + i + '" aria-expanded="' + open + '"><i class="gi">' + ic(TICONS[i], 20) + '</i><span class="gt">' + esc(TIERS()[i]) + '<small>' + esc(TIPS()[i]) + '</small></span><span class="gn">' + esc(tasksN(rows.length)) + '<small>' + esc(a.mins(rows.reduce((x, s) => x + s.minutes, 0))) + '</small></span>' + ic('down') + '</button></h3>' + (open ? '<ul>' + rows.map(row).join('') + '</ul>' : '') + '</section>'; };
  function progress(list, done) {
    const left = list.filter(s => s.tier < 3), n = left.length + done, m = left.reduce((x, s) => x + s.minutes, 0); if (!n) return '';
    return '<div class="prog"><p><b>' + esc(T('of', '{{d}} of {{n}}', { d: done, n: n })) + '</b> ' + esc(T('done-today', 'done today')) + '<span>' + esc(left.length ? T('left', 'about {{m}} left', { m: a.mins(m) }) : T('all-done', 'all finished')) + '</span></p><div class="track" role="progressbar" aria-label="' + esc(T('prog-aria', 'Tasks done today')) + '" aria-valuemin="0" aria-valuemax="' + n + '" aria-valuenow="' + done + '"><i style="width:' + done / n * 100 + '%"></i></div></div>';
  }
  function agenda(empty) {
    const d = sel(), m = dayModel(d), t = isToday(d), out = [], x = days(d), mark = '<li class="nw"><time>' + clock(now()) + '</time><span>' + esc(a.T('cp.now', 'Now')) + '</span></li>'; let put = !t;
    m.rows.forEach(r => { if (!put && r.a > m.min) { out.push(mark); put = true; } out.push('<li class="' + r.state + (r.done ? ' done' : '') + '" style="--c:' + esc(r.color) + '"><time>' + at(r.a) + '</time><div><b>' + esc(r.title) + '</b><small>' + esc([r.b > r.a && T('until', 'until {{h}}', { h: at(r.b) }), r.sub].filter(Boolean).join(', ')) + '</small></div></li>'); });
    if (!put) out.push(mark);
    const name = t ? a.T('nav.today', 'Today') : x === 1 || x === -1 ? cap(rel(d)) : a.fmt(d, { weekday: 'long', day: 'numeric', month: 'long' });
    return '<div class="ag"><div class="agh"><h2 aria-live="polite">' + esc(name) + '</h2><div class="steps"><button type="button" data-act="td-day" data-id="-1" aria-label="' + esc(T('prev', 'Previous day')) + '">' + ic('left') + '</button><button type="button" data-act="td-day" data-id="0"' + (t ? ' disabled' : '') + '>' + esc(a.T('nav.today', 'Today')) + '</button><button type="button" data-act="td-day" data-id="1" aria-label="' + esc(T('next', 'Next day')) + '">' + ic('right') + '</button></div></div>' +
      m.exams.map(e => '<p class="exd">' + esc(T('exam-day', '{{e}} is on this day', { e: e.title })) + '</p>').join('') + '<ol>' + out.join('') + '</ol>' +
      (m.rows.length ? '' : '<p class="nope">' + esc(empty ? T('ag-empty', 'Classes, tutoring and deadlines will be listed here in order.') : T('ag-none', 'No classes, tutoring or deadlines.')) + '</p>') +
      (!t && m.any.length ? '<ul class="anyl">' + m.any.map(i => '<li data-row="' + esc(i.id) + '" class="' + (i.done ? 'done' : '') + '">' + tick(i.id, i.title, i.done, i.step) + '<span>' + esc(i.title) + '</span></li>').join('') + '</ul>' : '') +
      (!t && x > 0 ? '<button type="button" class="more" data-act="td-add" data-id="' + H.iso(d) + '">' + ic('plus', 16) + esc(T('add-day', 'Add something on this day')) + '</button>' : '') + '</div>';
  }
  /* New students: three first steps, each ticked by the data itself. */
  function setup() {
    const cs = S.courses.list, steps = [
      [T('s1', 'Add the courses you take'), cs.length > 0, cs.length ? cs.map(c => c.label).join(', ') : T('s1t', 'Your deadlines, notes and tutors are grouped by course.'), '<form class="addc" data-td-course><label class="sr" for="tdCourse">' + esc(T('s1l', 'Course name or code')) + '</label><input id="tdCourse" placeholder="' + esc(T('s1p', 'e.g. STAT 201')) + '" autocomplete="off" maxlength="120"><button class="btn">' + esc(T('s1b', 'Add course')) + '</button></form>'],
      [T('s2', 'Add your next exam or deadline'), work().length + S.exams.length > 0, T('s2t', 'One line is enough. Today then tells you what to do first.'), '<button type="button" class="btn" data-act="td-add" data-id="">' + esc(T('s2b', 'Add a deadline')) + '</button>'],
      [T('s3', 'Import your timetable'), S.timetable.length > 0, T('s3t', 'Classes from your university calendar appear in your day.'), '<button type="button" class="btn two" data-act="ical">' + esc(a.T('import-tt', 'Import timetable')) + '</button>']
    ], next = steps.findIndex(s => !s[1]);
    return '<ol class="setup">' + steps.map((s, i) => '<li class="' + (s[1] ? 'ok' : i === next ? 'on' : '') + '"><span class="num" aria-hidden="true">' + (s[1] ? ic('check', 16) : i + 1) + '</span><div><h3>' + esc(s[0]) + (s[1] ? '<span class="sr"> (' + esc(T('done', 'done')) + ')</span>' : '') + '</h3><p>' + esc(s[2]) + '</p>' + (!s[1] || i === 0 ? s[3] : '') + '</div></li>').join('') + '</ol>';
  }
  function focusCard(s, more) {
    const est = s.ref.estimate_min;
    return '<section class="focus" data-row="' + esc(s.id) + '" aria-labelledby="tdFocus"><p class="why">' + esc(TIERS()[s.tier]) + '</p><h2 id="tdFocus" tabindex="-1">' + esc(s.label) + '</h2><p class="fx">' + dot(s.color) + esc([s.course].concat(s.why).filter(Boolean).join(' · ')) + '</p><p class="fx">' + esc(est > s.minutes ? T('aside-of', 'Set aside about {{m}} today, of {{t}} in total.', { m: a.mins(s.minutes), t: a.mins(est) }) : T('aside', 'Set aside about {{m}}.', { m: a.mins(s.minutes) })) + '</p><div class="acts"><button type="button" class="btn big" data-act="td-studio" data-id="' + esc(s.id) + '">' + ic('arrow') + esc(T('start-focus', 'Start focus')) + '</button><button type="button" class="btn two big" data-act="td-done" data-id="' + esc(s.id) + '"' + (s.type === 'exam_task' ? ' data-step="1"' : '') + '>' + ic('check') + esc(T('mark', 'Mark as done')) + '</button>' + (more ? '<button type="button" class="btn two big" data-act="td-later" data-id="' + esc(s.id) + '">' + esc(T('not-now', 'Not now')) + '</button>' : '') + '</div></section>';
  }
  /* No task is open, but an exam is ahead: never "nothing is waiting". Says where revision stands and leads to the Exam planner. */
  const planUrl = x => 'exam-planner.html?course=' + encodeURIComponent(x.course_code || x.title) + '&date=' + String(x.exam_date).slice(0, 10);
  function examCard(x, done) {
    const d = H.parseDay(x.exam_date), plan = S.tasksByExam[x.id] || [], next = plan.filter(q => !q.done_at).sort((p, q) => String(p.day) < String(q.day) ? -1 : 1)[0];
    return '<section class="focus" aria-labelledby="tdFocus"><p class="why">' + esc(done ? T('next-exam-done', 'Done for today. Your next exam') : T('next-exam', 'Your next exam')) + '</p><h2 id="tdFocus" tabindex="-1">' + esc(x.title) + '</h2><p class="fx">' + dot(a.colorOf(a.keyOf(x))) + esc(cap(inDays(days(d))) + ' · ' + a.fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })) + '</p><p class="fx">' +
      esc(next ? T('next-step', 'Next step: {{t}}, {{d}}.', { t: stepName(next.kind, next.topic), d: rel(H.parseDay(next.day)) }) : plan.length ? T('plan-done', 'All your revision steps are done.') : days(d) < 1 ? T('good-luck', 'Good luck.') : T('no-plan', 'No revision plan yet. List your topics and each day’s revision will appear here.')) + '</p><div class="acts">' +
      (days(d) < 1 ? '' : '<a class="btn big" href="' + esc(plan.length ? 'exam-planner.html' : planUrl(x)) + '">' + esc(plan.length ? T('open-plan', 'Open revision plan') : T('make-plan', 'Make a revision plan')) + '</a>') + '<button type="button" class="btn two big" data-act="td-add" data-id="">' + esc(T('add-some', 'Add something')) + '</button></div></section>';
  }
  const col = (title, rows, none) => '<div><h2>' + esc(title) + '</h2>' + (rows.length ? '<ul>' + rows.slice(0, 4).map(e => '<li><b>' + esc(e.title) + '</b><small>' + esc((days(e.d) > 6 ? a.fmt(e.d, { weekday: 'short', day: 'numeric', month: 'short' }) : cap(rel(e.d))) + (e.time ? ', ' + clock(e.d) : '')) + '</small>' + (e.sub ? '<small>' + dot(a.colorOf(e.key)) + esc(e.sub) + '</small>' : '') + '</li>').join('') + '</ul>' : '<p class="calm">' + none + '</p>') + '</div>';

  // V3 lives exclusively inside the existing Study Campus view; nothing here owns the shell.
  let studioScene = 'forest', studioTimer = 0, studioEnd = 0, studioLeft = 25 * 60, studioDuration = 25;
  function preference(key, value) {
    try { if (value !== undefined) localStorage.setItem('shq_today_v3_' + key, value); return localStorage.getItem('shq_today_v3_' + key); } catch (e) { return null; }
  }
  studioScene = preference('scene') === 'tokyo' ? 'tokyo' : 'forest';
  const campusPeriod = () => { const p = H.skyPeriod(now().getHours()); return p === 'morning' ? 'morning' : p === 'afternoon' ? 'afternoon' : 'night'; };
  const campusImage = p => 'media/today/v3-campus' + (p === 'morning' ? '' : '-' + p) + '.webp';
  const sceneName = () => studioScene === 'forest' ? T('forest', 'Forest Pavilion') : T('city', 'City Library');
  const btn = (act, label, cls, id = '') => '<button type="button" class="' + cls + '" data-act="' + act + '" data-id="' + esc(id) + '">' + label + '</button>';
  function welcome(list, q, first, greet, wk, fresh) {
    const period = campusPeriod(), upcomingClass = dayModel(today()).rows.find(r => r.kind !== 'due' && r.state !== 'past');
    return '<section class="td-welcome" aria-label="' + esc(T('welcome', 'Campus welcome')) + '"><img class="td-campus-image" src="' + campusImage(period) + '" alt="" fetchpriority="high" decoding="async"><div class="td-welcome-copy"><p class="dt">' + esc(a.fmt(now(), {weekday:'long',day:'numeric',month:'long'}) + wk) + '</p><h1>' + esc(greet + (first ? ', ' + first : '') + '.') + '</h1><p class="brief">' + (fresh ? esc(T('b-new', 'Your briefing is written from your own courses and dates. Add a few and it starts here.')) : briefing(list, q)) + '</p><div class="acts">' + btn('td-plan', esc(T('study-plan', 'My study plan')), 'btn td-white') + btn('td-studio', ic('arrow') + esc(T('studio', 'Focus Studio')), 'btn td-glass') + btn('td-add', ic('plus') + esc(T('quick-add', 'Quick add')), 'btn td-glass') + '</div></div>' +
      '<div class="td-sky"><span class="td-time">' + esc(clock(now())) + ' · ' + esc(T('sky-'+period, cap(period))) + '</span></div>' +
      (upcomingClass ? '<div class="td-next-class"><small>' + esc(upcomingClass.state === 'now' ? T('on-now','Happening now') : T('next-class','Next in your day')) + '</small><b>' + esc(upcomingClass.title) + '</b><small>' + esc(at(upcomingClass.a) + '–' + at(upcomingClass.b)) + '</small></div>' : '') + '</section>';
  }
  /* Uni is a deterministic guide, not the separate AI Companion. No new reads or writes. */
  const uniHidden = new Map();
  function uniKey() { return 'shq_uni_collapsed_' + (a.demo ? 'demo' : S.uid); }
  function uniCollapsed(value) {
    const key = uniKey();
    if (value !== undefined) {
      uniHidden.set(key, value);
      try { localStorage.setItem(key, value ? '1' : '0'); } catch (e) { /* storage disabled */ }
    }
    if (uniHidden.has(key)) return uniHidden.get(key);
    try { return localStorage.getItem(key) === '1'; } catch (e) { return false; }
  }
  function uniRobot() {
    return '<span class="td-uni-robot" aria-hidden="true"><span class="td-uni-shadow"></span><span class="td-uni-bot"><span class="td-uni-antenna"></span><span class="td-uni-head"><span class="td-uni-visor"><i></i><i></i><em></em></span></span><span class="td-uni-body"><i></i></span></span></span>';
  }
  function uniGuide(list, q) {
    const hasCourse = S.courses.list.length > 0, events = upcoming(), hasDates = work().some(i => i.due_at || i.planned_for) || S.exams.length > 0;
    const starting = !hasCourse || !hasDates;
    const due = list.find(x => x.tier < 3), exam = events.find(x => x.kind === 'exam' && days(x.d) <= 7);
    const course = btn('add-course', ic('plus', 17) + esc(T('uni-course', 'Add a course')), 'td-uni-action');
    const addExam = btn('td-uni-add', ic('cal', 17) + esc(T('uni-exam', 'Add an exam')), 'td-uni-action', 'exam');
    const essay = btn('td-uni-add', ic('check', 17) + esc(T('uni-assignment', 'Add an assignment')), 'td-uni-action', 'assignment');
    const quiz = '<a class="td-uni-action" href="#/learn">' + ic('bolt', 17) + esc(T('uni-quiz', 'Practice a quiz')) + '</a>';
    const title = starting ? (!hasCourse ? T('uni-welcome', 'Hi, I’m Uni! Let’s get you started.') : T('uni-next', 'Your course is in. What’s coming up?')) : T('uni-today', 'A little guidance from Uni');
    const copy = !hasCourse ? T('uni-first', 'Start with a course, exam, essay deadline or practice quiz.') : !hasDates ? T('uni-dates', 'Add an exam or assignment to start building your study plan.') : due ? T('uni-due', 'Your next task is ready in your study plan.') : exam ? T('uni-exam-soon', 'An exam is coming up this week. Review your deadlines and prepare early.') : q.total ? T('uni-review', 'You have quiz questions ready to practice.') : T('uni-clear', 'You’re all caught up for today. Add something or keep practicing.');
    const next = due ? btn('td-plan', ic('arrow', 17) + esc(T('study-plan', 'My study plan')), 'td-uni-action') : exam ? '<a class="td-uni-action" href="#/assignments">' + ic('cal', 17) + esc(T('uni-review-exams', 'Review exams')) + '</a>' : q.total ? quiz : essay + quiz;
    const collapsed = uniCollapsed();
    if (collapsed) return '<section class="td-uni td-uni-mini" aria-label="Uni">' + uniRobot() + '<span>' + esc(T('uni-hidden', 'Uni is here if you need a hand.')) + '</span>' + btn('td-uni-show', esc(T('uni-show', 'Show guidance')), 'td-uni-toggle') + '</section>';
    return '<section class="td-uni' + (starting ? ' td-uni-start' : '') + '" aria-labelledby="tdUniTitle">' + uniRobot() +
      '<div class="td-uni-copy"><h2 id="tdUniTitle">' + esc(title) + '</h2><p>' + esc(copy) + '</p><div class="td-uni-actions">' + (starting ? (hasCourse ? addExam + essay + quiz + course : course + addExam + essay + quiz) : next) + '</div></div>' +
      btn('td-uni-hide', esc(T('uni-hide', 'Maybe later')), 'td-uni-toggle') + '</section>';
  }
  function metrics(list, done) {
    const pending = list.filter(s => s.tier < 3), minutes = pending.reduce((n,s) => n+s.minutes,0), total = done + pending.length, late = work().filter(i => i.status !== 'done' && i.due_at && new Date(i.due_at) < now()).length;
    return '<section class="td-metrics" aria-label="' + esc(T('summary','Today’s progress')) + '">' +
      [['later','blue', T('remain','Study remaining'), a.mins(minutes), T('estimate','Estimated from your tasks')], ['check','green',T('completed','Tasks completed'), done + ' / ' + total,T('done-today','done today')], ['late','amber',T('overdue','Overdue tasks'), String(late), late ? T('review-overdue','Review your deadlines') : T('no-overdue','You’re up to date')]].map(m => '<div class="td-metric"><span class="td-metric-icon '+m[1]+'">' + ic(m[0],22) + '</span><div><small>' + esc(m[2]) + '</small><strong>' + esc(m[3]) + '</strong><small>' + esc(m[4]) + '</small></div></div>').join('') + '</section>';
  }
  function studioBanner() {
    return '<section class="td-studio-banner" data-scene="' + studioScene + '"><div><p class="td-studio-eyebrow">' + esc(T('studio','Focus Studio')) + '</p><h2>' + esc(T('quiet','Your quiet study room')) + '</h2><p>' + esc(T('quiet-sub','Forest or city — choose your view.')) + '</p><div class="acts">' + btn('td-studio',ic('arrow')+esc(T('enter','Enter studio')),'btn td-white') + btn('td-scene',esc(T('change-view','Change view')),'btn td-glass') + '</div></div><span class="td-scene-label">' + esc(sceneName()) + '</span></section>';
  }
  function studioOpen(id) {
    const d = document.getElementById('tdStudio'); if (!d || d.open) return;
    const task = ranked().find(s => String(s.id) === id); studioDuration = 25; studioLeft = studioDuration*60; studioEnd = 0; clearInterval(studioTimer);
    d.dataset.scene = studioScene;
    d.innerHTML = '<header class="td-studio-top">' + btn('td-studio-close',ic('left') + esc(T('back-today','Back to Today')),'btn td-glass') + '<div><small>' + esc(T('studio','Focus Studio')) + '</small><b>' + esc(task ? task.label : T('free-study','Free study')) + '</b></div><a class="btn td-glass" href="#/library">' + esc(T('materials','Materials')) + '</a></header><div class="td-studio-center"><div id="tdTimer" class="td-timer" role="timer">25:00</div><p id="tdTimerStatus">' + esc(T('ready-focus','Ready to focus')) + '</p><div class="td-time-choices">' + [25,50,90].map(n=> '<button type="button" class="btn td-glass" data-act="td-duration" data-id="'+n+'" aria-pressed="'+(n===25)+'">'+n+' min</button>').join('') + '</div></div><div class="td-studio-actions">' + btn('td-play',esc(T('start','Start')),'btn td-white') + btn('td-scene-in',esc(T('change-view','Change view')),'btn td-glass') + btn('td-rain',esc(T('rain','Rain')),'btn td-glass') + btn('td-studio-close',esc(T('finish','Finish')),'btn td-glass') + '</div><div class="td-rain" hidden aria-hidden="true"></div>';
    d.addEventListener('close', studioStop, { once:true }); d.showModal(); studioTimer = setInterval(studioUpdate,250);
  }
  function studioStop(){clearInterval(studioTimer); studioEnd=0;}
  function studioUpdate(){
    const d=document.getElementById('tdStudio'); if(!d || !d.open){studioStop();return;}
    if(studioEnd) {studioLeft=Math.max(0, Math.ceil((studioEnd-Date.now())/1000)); if(!studioLeft) studioEnd=0;}
    d.querySelector('#tdTimer').textContent=pad(Math.floor(studioLeft/60))+':'+pad(studioLeft%60);
    d.querySelector('#tdTimerStatus').textContent=studioEnd ? T('focusing','Time to focus') : studioLeft===0 ? T('session-complete','Session complete') : studioLeft===studioDuration*60 ? T('ready-focus','Ready to focus') : T('paused','Paused');
    d.querySelector('[data-act="td-play"]').textContent=studioEnd ? T('pause','Pause') : studioLeft===0 ? T('restart','Restart') : T('start','Start');
  }
  function studioAction(act,id,b) {
    const d=document.getElementById('tdStudio');
    if(act==='td-studio') return studioOpen(id);
    if(!d || !d.open)return;
    if(act==='td-studio-close'){ d.close(); return; }
    if(act==='td-play'){if(studioEnd){studioLeft=Math.max(0,Math.ceil((studioEnd-Date.now())/1000)); studioEnd=0;}else{if(!studioLeft)studioLeft=studioDuration*60;studioEnd=Date.now()+studioLeft*1000;}}
    if(act==='td-duration'){studioDuration=Number(id);studioLeft=studioDuration*60;studioEnd=0;d.querySelectorAll('[data-act="td-duration"]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.id===id)));}
    if(act==='td-scene-in'){studioScene=studioScene==='forest'?'tokyo':'forest'; preference('scene',studioScene); d.dataset.scene=studioScene; const banner=document.querySelector('.td-studio-banner'); if(banner){banner.dataset.scene=studioScene; banner.querySelector('.td-scene-label').textContent=sceneName();}}
    if(act==='td-rain'){const rain=d.querySelector('.td-rain');rain.hidden=!rain.hidden;b.setAttribute('aria-pressed',String(!rain.hidden));}
    studioUpdate();
  }
  function view(api) {
    a = api; H = a.H; S = a.S; clearInterval(timer); timer = setInterval(clockTick, 60000); seen=H.iso(now())+H.skyPeriod(now().getHours());
    const list = ranked(), q = S.dailyReady ? a.today.queue() : { total: 0, minutes: 0 }, cs = S.courses.list, empty = !cs.length && !work().length && !S.exams.length, fresh = !work().length && !S.exams.length, first = String(S.user.full_name || '').trim().split(/\s+/)[0], per = H.skyPeriod(now().getHours());
    const greet = per === 'morning' ? a.T('morning', 'Good morning') : per === 'afternoon' ? a.T('afternoon', 'Good afternoon') : a.T('evening', 'Good evening');
    const line = list.filter(s => !a.ui.skipped.includes(String(s.id))).concat(list.filter(s => a.ui.skipped.includes(String(s.id)))), main = line.find(s => String(s.id) === cur) || line[0], rest = line.filter(s => s !== main).sort((x, y) => x.tier - y.tier), done = doneToday(), near = rest.filter(s => s.tier < 3), shown = all || !near.length ? rest : near, up = upcoming(), res = resume(), t = a.term(), ahead = S.exams.filter(x => days(H.parseDay(x.exam_date)) >= 0).sort((x, y) => H.parseDay(x.exam_date) - H.parseDay(y.exam_date))[0];
    const groups = [0,1,2,3,4].map(i=>[shown.filter(s=>s.tier===i), i]).filter(g=>g[0].length);
    const wk = t && !t.before && !t.after ? ' · ' + a.T('week-of-n', 'Week {{w}} of {{n}}', { w: t.week, n: t.weeks }) : '';
    const quiz = q.total ? '<a class="qz" href="#/learn"><i>' + ic('arrow', 16) + '</i><span><b>' + esc(a.T('review-n', 'Quiz me: {{n}} questions', { n: q.total })) + '</b><small>' + esc(T('quiz-sub', 'Short practice from your own notes')) + '</small></span><span class="mn">' + esc(a.mins(q.minutes)) + '</span></a>' : '';
    const courses = '<section class="td-panel td-courses"><div class="td-panel-head"><h2>' + esc(T('courses','Your courses')) + '</h2><a href="#/courses">' + esc(T('all-courses','All courses')) + '</a></div>' + (cs.length ? '<ul>' + cs.map(c=>'<li><a href="'+esc(a.courseHref(c.key))+'"><span class="td-course-icon" style="--course:'+esc(a.colorOf(c.key))+'">'+ic('cal')+'</span><span><b>'+esc(c.label)+'</b><small>'+esc(soonest(c))+'</small></span>'+ic('right')+'</a></li>').join('')+'</ul>' : '<p class="calm">'+esc(T('s1','Add the courses you take'))+'</p>') + '</section>';
    return '<div class="tdy td-v3">' + welcome(list,q,first,greet,wk,fresh) + (window.StudyUni ? window.StudyUni.view(api) : uniGuide(list,q)) + metrics(list,done) + '<div class="td-columns"><div class="td-stack"><section class="td-panel" id="tdPlan" tabindex="-1"><div class="td-panel-head"><div><h2>' + esc(T('your-next','Your next step')) + '</h2><p>'+esc(T('based-on','Based on your deadlines and workload'))+'</p></div>' + (rest.length ? btn('td-all',esc(all?T('only-today','Show only today'):T('all-tasks','See all')),'more') : '') + '</div>' +
      (fresh ? setup() : main ? focusCard(main,rest.length) : ahead ? examCard(ahead, done) : '<div class="focus"><h2>'+esc(done ? T('last','That was the last one.') : T('clear','Your list is clear.'))+'</h2><p class="fx">'+esc(T('last-s','Nothing is waiting for you.'))+'</p>'+btn('td-add',esc(T('add-some','Add something')),'btn')+'</div>') +
      '<section class="then">' + groups.map(g=>group(g[0],g[1])).join('') + quiz + '</section></section>' + studioBanner() +
      '<section class="td-panel td-upcoming"><div class="td-panel-head"><h2>' + esc(a.T('coming-up','Coming up')) + '</h2><a href="#/planner">'+esc(T('view-planner','View planner'))+'</a></div>' +
      (up.length ? '<ul>'+up.slice(0,6).map(e=>'<li><time>'+esc(a.fmt(e.d,{day:'numeric',month:'short'}))+'</time><div><b>'+esc(e.title)+'</b><small>'+esc([days(e.d) > 6 ? a.fmt(e.d,{weekday:'long'}) : cap(rel(e.d)),e.time?clock(e.d):'',e.sub].filter(Boolean).join(' · '))+'</small></div></li>').join('')+'</ul>' : '<p class="calm">'+esc(T('no-events','No upcoming exams, assignments or tutoring sessions.'))+'</p>')+'</section></div>'+
      '<div class="td-stack"><section class="td-panel td-timeline"><div class="td-panel-head"><div><h2>'+esc(T('your-timeline','Your timeline'))+'</h2><p>'+esc(T('fixed-events','Classes, tutoring and deadlines'))+'</p></div></div>'+agenda(empty)+'<div class="td-capacity"><div><b>'+esc(T('daily-goal','Daily study goal'))+'</b><b>'+esc(a.mins(a.ui.capacity||120))+'</b></div><div class="track"><i style="width:'+Math.min(100,list.filter(s=>s.tier<3).reduce((n,s)=>n+s.minutes,0)/(a.ui.capacity||120)*100)+'%"></i></div><p>'+esc(T('est-planned','Estimated task time compared with your goal.'))+'</p><a class="btn two" href="#/planner">'+esc(T('adjust-day','Adjust my day'))+'</a></div></section>'+courses+
      (res.length ? '<section class="td-panel td-courses"><div class="td-panel-head"><h2>'+esc(T('continue','Continue studying'))+'</h2></div><ul>'+res.map(r=>'<li><button type="button" data-act="lib-open" data-id="file:'+esc(r.id)+'"><span><b>'+esc(r.title)+'</b><small>'+esc(r.line)+'</small></span>'+ic('right')+'</button></li>').join('')+'</ul></section>' : '')+'</div></div><dialog class="td-studio-dialog" id="tdStudio" aria-label="'+esc(T('studio','Focus Studio'))+'"></dialog></div>';
  }

  /* ---------- the clock: the "Now" line moves by itself; at a new day or time of day the page is drawn again ---------- */
  let seen = '';
  document.addEventListener('visibilitychange', () => { if (!document.hidden && document.querySelector('.tdy .ag')) clockTick(); });
  function clockTick() {
    const g = document.querySelector('.tdy .ag'); if (!g) { clearInterval(timer); return; }
    if (document.hidden || document.querySelector('dialog[open]') || g.contains(document.activeElement) || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName)) return;
    const k = H.iso(now()) + H.skyPeriod(now().getHours()); if (seen && k !== seen) { seen = k; a.render(); return; } seen = k;
    const label=document.querySelector('.tdy .td-time'); if(label) label.textContent=clock(now())+' · '+T('sky-'+campusPeriod(),cap(campusPeriod()));
    g.outerHTML = agenda(!S.courses.list.length && !work().length && !S.exams.length);
  }

  /* ---------- a message with Undo ---------- */
  function say(text, back, label) { // label: another word for the button, e.g. "Open it"; then nothing is undone
    undo = back || null; named = !!label; let t = document.getElementById('tdToast');
    if (!t) { t = document.createElement('div'); t.id = 'tdToast'; t.setAttribute('role', 'status'); t.innerHTML = '<span></span><button type="button"></button>'; document.body.appendChild(t); t.lastChild.onclick = async () => { const u = undo; undo = null; t.classList.remove('on'); if (!u) return; if (named) return u(); try { await u(); a.render(); say(T('undone', 'Undone')); } catch (e) { say(a.T('e.generic', 'Something went wrong. Please try again.')); } }; }
    t.firstChild.textContent = text; t.lastChild.textContent = label || T('undo', 'Undo'); t.lastChild.hidden = !undo; t.classList.add('on'); clearTimeout(hideAt); hideAt = setTimeout(() => t.classList.remove('on'), 6000);
  }
  async function complete(b) {
    if (busy) return; busy = true;
    const id = b.dataset.id, step = !!b.dataset.step, r = step ? revision().find(x => String(x.t.id) === id) : null, it = step ? null : S.items.find(x => String(x.id) === id), title = r ? stepName(r.t.kind, r.t.topic) : it && it.title, was = r ? !!r.t.done_at : it && it.status === 'done', before = it && it.status;
    if (!r && !it) { busy = false; return; }
    const box = b.closest('[data-row]'); if (box && !was) box.classList.add('going');
    try {
      if (r) await a.today.step(id, !was); else await a.today.item(id, { status: was ? 'todo' : 'done' }, !was && it.kind);
      if (cur === id) cur = null;
      a.render(); say(was ? T('reopened', 'Reopened: {{t}}', { t: title }) : T('finished', 'Done: {{t}}', { t: title }), () => r ? a.today.step(id, was) : a.today.item(id, { status: before }));
      if (!document.activeElement || document.activeElement === document.body) { const h = document.getElementById('tdFocus'); if (h) h.focus({ preventScroll: true }); }
    } catch (e) { if (box) box.classList.remove('going'); say(a.T('e.save', 'That didn’t save. Please try again.')); }
    busy = false;
  }
  function act(b, api) {
    a = api; H = a.H; S = a.S; const id = b.dataset.id;
    const focus = () => { const h = document.getElementById('tdFocus'); if (h) { h.focus({ preventScroll: true }); const r = h.getBoundingClientRect(); if (r.top < 80 || r.bottom > innerHeight) h.closest('.focus').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } };
    switch (b.dataset.act) {
      case 'td-uni-hide': case 'td-uni-show': {
        const hide = b.dataset.act === 'td-uni-hide';
        uniCollapsed(hide); a.render();
        const toggle = document.querySelector('[data-act="td-uni-' + (hide ? 'show' : 'hide') + '"]');
        if (toggle) toggle.focus({preventScroll:true});
        return;
      }
      case 'td-uni-add': return a.today.open(null, id);
      case 'td-plan': { const p=document.getElementById('tdPlan'); if(p){p.focus({preventScroll:true});p.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});} return; }
      case 'td-scene': studioScene=studioScene==='forest'?'tokyo':'forest';preference('scene',studioScene);return a.render();
      case 'td-studio': case 'td-studio-close': case 'td-play': case 'td-duration': case 'td-scene-in': case 'td-rain': return studioAction(b.dataset.act,id,b);
      case 'td-done': return complete(b);
      case 'td-cur': cur = id; a.render(); return focus();
      case 'td-later': cur = null; if (!a.ui.skipped.includes(id)) a.ui.skipped.push(id); else { a.ui.skipped.splice(a.ui.skipped.indexOf(id), 1); a.ui.skipped.push(id); }
        try { localStorage.setItem('shq_skip_' + H.iso(now()), JSON.stringify(a.ui.skipped)); } catch (e) { /* storage off */ } a.render(); focus(); return say(T('moved', 'Moved down your list for today'));
      case 'td-fold': if (shut.has(+id)) shut.delete(+id); else shut.add(+id); return a.render();
      case 'td-all': all = !all; return a.render();
      case 'td-day': { const n = +id; day = n ? H.iso(H.addDays(sel(), n)) : null; if (day === H.iso(today())) day = null; return a.render(); }
      case 'td-add': return a.today.open(id || null);
    }
  }
  document.addEventListener('submit', async e => {
    if (!e.target.matches || !e.target.matches('[data-td-course]')) return; e.preventDefault();
    const i = document.getElementById('tdCourse'), label = i.value.trim(); if (!label || !H.courseKey(label) || busy) { i.focus(); return; }
    if (S.follows.some(f => (f.course_key || H.courseKey(f.course_code)) === H.courseKey(label))) return say(a.T('e.dup', 'That course is already in your list.'));
    busy = true; try { await a.today.follow(label); a.render(); say(T('added-c', '{{c}} added', { c: label })); const n = document.getElementById('tdCourse'); if (n) n.focus(); } catch (x) { say(a.T('e.save', 'That didn’t save. Please try again.')); } busy = false;
  });

  /* ---------- Quick add on Today: one line, read by the same parser as the deadlines page ---------- */
  let pick = {};
  function form(api, date, kind) {
    a = api; H = a.H; S = a.S; pick = { date: date || null, kind: kind || null, preset: !!kind };
    return '<div class="td-form"><label class="sr" for="tdText">' + esc(T('q-l', 'What do you need to do?')) + '</label><input id="tdText" maxlength="200" autocomplete="off" placeholder="' + esc(T('q-p', 'STAT essay due 15 Jan 20%')) + '"><p id="tdSay" role="status"></p>' +
      '<div class="td-seg" role="group" aria-label="' + esc(T('q-type', 'Type')) + '">' + [['assignment', T('k-a', 'Assignment')], ['task', T('k-t', 'Task')], ['exam', T('k-e', 'Exam')]].map(k => '<button type="button" data-k="' + k[0] + '">' + esc(k[1]) + '</button>').join('') + '</div>' +
      '<div class="f2"><div class="f"><label for="tdDate" id="tdDateL"></label><input id="tdDate" type="date"></div><div class="f"><label for="tdCourseSel">' + esc(a.T('f.course', 'Course')) + '</label><select id="tdCourseSel"></select></div></div>' +
      '<div class="td-or" id="tdOr"><span>' + esc(T('q-or', 'Or save something else')) + '</span><button type="button" data-qc="note">' + esc(a.T('cap-note', 'Note')) + '</button><button type="button" data-qc="photo">' + esc(a.T('cap-photo', 'Slide photo')) + '</button><button type="button" data-qc="pdf">' + esc(a.T('cap-pdf', 'PDF')) + '</button></div></div>';
  }
  function read() {
    const el = id => document.getElementById(id), text = el('tdText').value, p = H.parseQuickAdd(text, { now: now(), courses: S.courses.list.map(c => c.label) });
    const o = { kind: pick.kind || p.kind, date: pick.date || p.date, course: pick.course != null ? pick.course : p.course_label || '', title: p.title, time: p.time, weight: p.weight_pct };
    // an exam belongs to a course: the one chosen, or what is left of the line without the word "exam"
    o.label = o.course || o.title.replace(/(^|\s)(oral exam|exams?|klausur|prüfung|midterm|finals?|test)(?=\s|$)/gi, ' ').trim().replace(/^(in|of|for|my|the)\s+/i, '').replace(/^./, c => c.toUpperCase());
    el('tdOr').hidden = !!text.trim();   // once a line is typed, a tap here would throw it away
    document.querySelectorAll('.td-seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === o.kind));
    el('tdDate').value = o.date || ''; el('tdDateL').textContent = o.kind === 'task' ? T('d-t', 'Do it on') : o.kind === 'exam' ? T('d-e', 'Exam date') : T('d-a', 'Due on');
    const list = S.courses.list.map(c => c.label); if (o.course && !list.includes(o.course)) list.push(o.course);
    el('tdCourseSel').innerHTML = '<option value="">' + esc(T('no-course', 'No course')) + '</option>' + list.map(c => '<option' + (c === o.course ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
    const has = text.trim(), nameless = o.kind === 'exam' && !H.courseKey(o.label), d = o.date && H.parseDay(o.date), mine = o.kind === 'exam' && S.follows.find(f => (f.course_key || H.courseKey(f.course_code)) === H.courseKey(o.label)), kinds = { assignment: T('k-a', 'Assignment'), task: T('k-t', 'Task'), exam: T('k-e', 'Exam') };
    el('tdSay').textContent = !has ? T('q-0', 'Type it the way you would say it.') : !o.title ? T('q-1', 'Give it a title.') : nameless ? T('q-3', 'Which exam is it? Type its name or choose the course.') : !o.date ? T('q-2', 'Choose a date to save it.') :
      kinds[o.kind] + ': ' + [o.kind === 'exam' ? o.label : o.title, rel(d) + (o.time && o.kind === 'assignment' ? ', ' + o.time : ''), o.weight != null && o.kind === 'assignment' && a.T('weight', '{{n}}% of grade', { n: o.weight })].filter(Boolean).join(', ') +
      (mine && mine.exam_date && mine.exam_date !== o.date ? '. ' + T('q-replace', 'This replaces the exam date you saved for {{c}} ({{d}}).', { c: mine.course_code, d: a.fmt(H.parseDay(mine.exam_date), { day: 'numeric', month: 'short' }) }) : '');
    el('tdSay').classList.toggle('need', !!has && (!o.title || nameless || !o.date)); el('tdDate').classList.toggle('need', !!has && !o.date);
    o.ok = !!(has && o.title && !nameless && o.date); document.getElementById('dlgSave').disabled = !o.ok;
    return o;
  }
  function wire() {
    const el = id => document.getElementById(id);
    el('tdText').oninput = () => { if (!pick.preset) pick.kind = null; read(); }; el('tdDate').onchange = e => { pick.date = e.target.value || null; read(); }; el('tdCourseSel').onchange = e => { pick.course = e.target.value; read(); };
    document.querySelectorAll('.td-seg button').forEach(b => { b.onclick = () => { pick.kind = b.dataset.k; read(); }; }); read();
  }
  return { view: view, act: act, form: form, wire: wire, read: read, say: say, ranked: api => { a = api; H = a.H; S = a.S; return ranked(); } };
})();
