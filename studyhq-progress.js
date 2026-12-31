/* Study Campus, My progress (#/progress): completed work against the student's own plan.
 *
 * The plan is what the student entered: every task, assignment and revision step that has a date. The figure compares how many of
 * those were due by a day with how many were completed by then, for the whole semester and for each course. No score, no forecast, no AI.
 *   StudyProgress.plan(input)   the comparison    StudyProgress.weeks(input)  one week at a time    (both tested on their own)
 *   StudyProgress.view(api, model)  the page */
(function (root) {
  'use strict';
  var DAY = 86400000, pick = null, fig = null, api = null, ro = null;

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

  // input: { H, now, term, items, exams, tasksByExam }
  function plan(input) {
    var H = input.H, now = input.now || new Date(), today = H.startOfDay(now), t = input.term, all = [], undated = 0;
    (input.items || []).forEach(function (i) {
      if (i.kind !== 'task' && i.kind !== 'assignment') return; var due = H.dueOf(i); if (!due) { undated++; return; }
      all.push({ key: H.courseKey(i.course_label) || '', due: H.startOfDay(due), done: i.status === 'done' ? H.startOfDay(new Date(i.done_at || i.updated_at || due)) : null });
    });
    (input.exams || []).forEach(function (x) { ((input.tasksByExam || {})[x.id] || []).forEach(function (k) { if (k.day) all.push({ key: x.course_key || H.courseKey(x.course_code || x.title), due: H.parseDay(k.day), done: k.done_at ? H.startOfDay(new Date(k.done_at)) : null }); }); });
    var exams = (input.exams || []).map(function (x) { return { title: x.title, day: H.parseDay(x.exam_date) }; }).sort(function (a, b) { return a.day - b.day; }), from, to;
    if (t) { from = t.start; to = t.end; }
    else {
      from = H.startOfWeek(H.addDays(today, -21)); to = H.addDays(from, 55);
      all.forEach(function (w) { var d = w.done && w.done < w.due ? w.done : w.due; if (d < from && d >= H.addDays(today, -84)) from = H.startOfWeek(d); });
      all.concat(exams.map(function (x) { return { due: x.day }; })).forEach(function (w) { if (w.due > to && w.due <= H.addDays(today, 126)) to = H.addDays(H.startOfWeek(w.due), 6); });
    }
    all.forEach(function (w) { if (+w.due === +today && !w.done) w.due = H.addDays(today, 1); }); // due today and still open: not late yet
    var inside = all.filter(function (w) { return w.due >= from && w.due <= to; });
    function read(list) {
      function count(f, d) { return list.filter(function (w) { return w[f] && w[f] <= d; }).length; }
      var planned = count('due', today), done = count('done', today);
      return { total: list.length, planned: planned, done: done, gap: done - planned, due: list.map(function (w) { return w.due; }).sort(function (a, b) { return a - b; }), did: list.filter(function (w) { return w.done && w.done <= today; }).map(function (w) { return w.done < from ? from : w.done; }).sort(function (a, b) { return a - b; }) };
    }
    var by = {}; inside.forEach(function (w) { (by[w.key] = by[w.key] || []).push(w); }); Object.keys(by).forEach(function (k) { by[k] = read(by[k]); });
    // the figure starts a week before the first entry and ends a week after the last one: empty weeks say nothing
    var start = from, days = [today]; inside.forEach(function (w) { days.push(w.due); if (w.done) days.push(w.done); }); exams.forEach(function (x) { days.push(x.day); }); days = days.filter(function (d) { return d >= from && d <= to; }).sort(function (a, b) { return a - b; });
    if (days.length) { var lo = H.addDays(H.startOfWeek(days[0]), -7), hi = H.addDays(H.startOfWeek(days[days.length - 1]), 13); if ((hi - lo) / DAY < 48) hi = H.addDays(lo, 48); if (lo > from) from = lo; if (hi < to) to = hi; }
    return Object.assign(read(inside), { from: from, to: to, week: t ? Math.round((H.startOfWeek(from) - H.startOfWeek(start)) / DAY / 7) + 1 : null, today: today, exams: exams.filter(function (x) { return x.day >= from && x.day <= to; }), undated: undated, courses: by });
  }

  /* ---------------------------------------------------------------- the figure */
  function steps(days, x, y, end) { var p = 'M' + x(null) + ' ' + y(0), n = 0, last = null; days.forEach(function (d, i) { n++; if (i + 1 < days.length && +days[i + 1] === +d) return; p += 'H' + x(d).toFixed(1) + 'V' + y(n).toFixed(1); }); return p + 'H' + x(end).toFixed(1); }
  function T1(k, en, v) { return api.T('pg.' + k, en, v); }
  function draw(box, f) {
    var p = f.p, E = api.esc, w = box.clientWidth; if (!w) return; var small = w < 620, h = small ? 340 : 420, L = small ? 30 : 40, R = w - (small ? 10 : 26), T = small ? 66 : 74, B = h - 52, span = (p.to - p.from) / DAY + 1;
    function x(d) { return d ? L + (R - L) * Math.max(0, Math.min(1, ((d - p.from) / DAY + .5) / span)) : L; }
    var step = [1, 2, 5, 10, 20, 25, 50, 100].filter(function (k) { return p.total / k <= (small ? 4 : 5.5); })[0] || 200, top = Math.max(step * 2, Math.ceil(p.total * 1.04 / step) * step);
    function y(v) { return B - (B - T) * v / top; }
    function tx(cls, X, Y, s, anchor) { return '<text class="' + cls + '" x="' + X.toFixed(1) + '" y="' + Y.toFixed(1) + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '') + '>' + E(s) + '</text>'; }
    var g = '<defs><linearGradient id="pgA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s0"/><stop offset="1" class="s1"/></linearGradient></defs>', now = p.today < p.from ? p.from : p.today > p.to ? p.to : p.today, X = x(now), inTerm = p.today >= p.from && p.today <= p.to;
    if (X < R) g += '<rect class="ahead" x="' + X.toFixed(1) + '" y="' + T + '" width="' + (R - X).toFixed(1) + '" height="' + (B - T) + '"/>';
    for (var v = 0; v <= top; v += step) g += '<line class="' + (v ? 'grid' : 'base') + '" x1="' + L + '" x2="' + R + '" y1="' + Math.round(y(v)) + '.5" y2="' + Math.round(y(v)) + '.5"/>' + tx('tick', L - 10, y(v) + 4.5, String(v), 'end');
    // weeks, with the months under them
    var wk = 0, d = p.from, each = (R - L) / span * 7 < 24 ? 3 : (R - L) / span * 7 < 34 ? 2 : 1, mo = null, H = api.H;
    for (; d <= p.to; d = H.addDays(d, 7)) { wk++; var a = x(d) - (R - L) / span / 2, e = Math.min(R, a + (R - L) / span * 7), cur = p.today >= d && p.today < H.addDays(d, 7), m = api.fmt(d, { month: 'short' }), show = cur || (wk - 1) % each === 0; g += '<line class="notch" x1="' + a.toFixed(1) + '" x2="' + a.toFixed(1) + '" y1="' + B + '" y2="' + (B + 5) + '"/>' + (show ? tx('tick' + (cur ? ' cur' : ''), (a + e) / 2, B + 21, p.week ? wk === 1 && !small ? T1('week', 'Week {{n}}', { n: p.week }) : String(p.week + wk - 1) : api.fmt(d, { day: 'numeric' }), 'middle') : ''); if (m !== mo) { g += tx('month', a + 2, B + 41, m); mo = m; } }
    // exams on a rail above the figure
    var rows = [-1e9, -1e9];
    p.exams.forEach(function (q, i) {
      var ex = x(q.day), s = q.title + ', ' + api.fmt(q.day, { day: 'numeric', month: 'short' }), max = small ? 26 : 44; if (s.length > max) s = q.title.slice(0, max - 9).trim() + '…, ' + api.fmt(q.day, { day: 'numeric', month: 'short' });
      var wd = s.length * 6.9 + 12, end = ex + wd > R, l = end ? ex - wd : ex, row = l > rows[0] ? 0 : l > rows[1] ? 1 : -1, yy = row === 1 ? 40 : 16; if (row >= 0) rows[row] = l + wd + 10;
      g += '<line class="exam" x1="' + ex.toFixed(1) + '" x2="' + ex.toFixed(1) + '" y1="' + (row < 0 ? T : yy - 11) + '" y2="' + B + '"/>' + (row < 0 ? '' : tx('examt', end ? ex - 8 : ex + 8, yy, s, end ? 'end' : 'start')); });
    var done = steps(p.did, x, y, now);
    g += '<path class="area" d="' + done + 'V' + B + 'H' + L + 'Z"/><path class="plan" d="' + steps(p.due, x, y, p.to) + '"/><path class="done" d="' + done + '"/>';
    var yd = y(p.done), yp = y(p.planned), right = X < w * .72, side = right ? 'start' : 'end', off = right ? 12 : -12;
    if (inTerm) g += '<line class="today" x1="' + X.toFixed(1) + '" x2="' + X.toFixed(1) + '" y1="' + T + '" y2="' + B + '"/>';
    if (p.gap && inTerm) g += '<line class="gap" x1="' + X.toFixed(1) + '" x2="' + X.toFixed(1) + '" y1="' + yp.toFixed(1) + '" y2="' + yd.toFixed(1) + '"/>';
    g += '<circle class="pd" cx="' + X.toFixed(1) + '" cy="' + yp.toFixed(1) + '" r="4"/><circle class="dd" cx="' + X.toFixed(1) + '" cy="' + yd.toFixed(1) + '" r="6"/>';
    var close = Math.abs(yp - yd) < 22, up = p.gap > 0; // the two labels never touch
    g += tx('lp', right && !up ? X - 12 : X + off, (up ? yp + (close ? 20 : 5) : yp - 10), f.t.planned, right && !up ? 'end' : side) + tx('ld', X + off, up ? yd - 10 : yd + (close ? 22 : 6), f.t.done, side);
    if (X < R - 150) g += tx('lp', R, y(p.total) - 10, f.t.total, 'end');
    g += '<g class="cross" visibility="hidden"><line y1="' + T + '" y2="' + B + '"/><circle class="pd" r="4"/><circle class="dd" r="5"/></g>';
    box.innerHTML = '<svg width="' + w + '" height="' + h + '" role="img" aria-label="' + E(f.t.aria) + '">' + g + '</svg><div class="pg-tip" hidden></div>';
    var svg = box.firstChild, tip = box.lastChild, cr = svg.querySelector('.cross');
    function dayAt(ev) { var u = (ev.clientX - svg.getBoundingClientRect().left - L) / (R - L); return u < 0 || u > 1 ? null : H.addDays(p.from, Math.min(span - 1, Math.floor(u * span))); }
    function upto(l, q) { return l.filter(function (z) { return z <= q; }).length; }
    svg.addEventListener('pointermove', function (ev) {
      var q = dayAt(ev); if (!q) { cr.setAttribute('visibility', 'hidden'); tip.hidden = true; return; }
      var c = x(q), n1 = upto(p.due, q), n2 = q <= p.today ? upto(p.did, q) : null; cr.setAttribute('visibility', 'visible'); cr.children[0].setAttribute('x1', c); cr.children[0].setAttribute('x2', c); cr.children[1].setAttribute('cx', c); cr.children[1].setAttribute('cy', y(n1)); cr.children[2].setAttribute('cx', c); cr.children[2].setAttribute('cy', y(n2 || 0)); cr.children[2].style.display = n2 === null ? 'none' : '';
      tip.innerHTML = '<b>' + E(api.fmt(q, { weekday: 'short', day: 'numeric', month: 'long' })) + '</b>' + (n2 === null ? '' : '<span><i></i>' + E(f.t.c) + '<em>' + n2 + '</em></span>') + '<span><i class="p"></i>' + E(f.t.pl) + '<em>' + n1 + '</em></span>'; tip.hidden = false;
      tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, c + (c > w - 200 ? -tip.offsetWidth - 14 : 14))) + 'px'; tip.style.top = (T + 8) + 'px';
    });
    svg.addEventListener('pointerleave', function () { cr.setAttribute('visibility', 'hidden'); tip.hidden = true; });
    svg.addEventListener('click', function (ev) { var q = dayAt(ev); if (!q) return; pick = H.iso(H.startOfWeek(q)); var top = root.scrollY; api.render(); root.scrollTo(0, top); });
  }
  function attach() {
    if (ro) { ro.disconnect(); ro = null; } var box = document.querySelector('.pg-fig'); if (!box || !fig) return;
    var last = 0; draw(box, fig); if (root.ResizeObserver) { ro = new ResizeObserver(function () { if (box.clientWidth !== last) { last = box.clientWidth; draw(box, fig); } }); last = box.clientWidth; ro.observe(box); }
  }
  function mini(p, q) {
    var span = (p.to - p.from) / DAY + 1, x = function (d) { return d ? 240 * Math.max(0, Math.min(1, ((d - p.from) / DAY + .5) / span)) : 0; }, y = function (v) { return 70 - 62 * v / Math.max(1, q.total); }, now = p.today > p.to ? p.to : p.today < p.from ? p.from : p.today, d = steps(q.did, x, y, now);
    return '<svg viewBox="0 0 240 72" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="' + d + 'V70H0Z"/><line class="base" x1="0" x2="240" y1="70" y2="70"/><path class="plan" d="' + steps(q.due, x, y, p.to) + '"/><path class="done" d="' + d + '"/></svg>';
  }

  function view(a, m) {
    var H = a.H, S = a.S, E = a.esc, now = new Date(), term = a.term();
    function T(k, en, v) { return a.T('pg.' + k, en, v); }
    function N(k, n, one, many, v) { return T(k + (n === 1 ? '-1' : '-n'), n === 1 ? one : many, Object.assign({ n: n }, v)); }
    function col(e) { return e.course ? a.colorOf(H.courseKey(e.course)) : '#5B7FA6'; }
    function date(d, o) { return a.fmt(d, o || { day: 'numeric', month: 'short' }); }
    var inTerm = term && !term.before && !term.after, W = weeks({ H: H, now: now, term: term && !term.after ? term : null, items: S.items, exams: S.exams, tasksByExam: S.tasksByExam, sessions: S.sessions, log: S.log });
    var w = W.filter(function (x) { return x.key === pick; })[0] || W.filter(function (x) { return x.state === 'now'; })[0] || W[0], at = W.indexOf(w);
    var p = plan({ H: H, now: now, term: term && !term.after ? term : null, items: S.items, exams: S.exams, tasksByExam: S.tasksByExam });
    api = a; var research, reflection;

    /* completed work against the plan */
    var ended = p.gap < 0 ? N('behind', -p.gap, 'You are 1 piece of work behind your plan', 'You are {{n}} pieces of work behind your plan') : p.gap > 0 ? N('ahead', p.gap, 'You are 1 piece of work ahead of your plan', 'You are {{n}} pieces of work ahead of your plan') : p.planned ? T('on', 'You are on plan') : T('open', 'Nothing was due yet');
    var lead = p.total ? ended : T('none-h', 'Add a deadline to see your plan');
    var sub = p.total ? T('sub', '{{d}} completed, {{p}} due by today, {{t}} in the whole semester. The plan is your own deadlines and revision days.', { d: p.done, p: p.planned, t: p.total }) + (p.undated ? ' ' + N('undated', p.undated, '1 item without a date is not counted.', '{{n}} items without a date are not counted.') : '') : T('none', 'Tasks, assignments and revision days with a date become your plan. This page then shows whether you are on track.');
    var termBtn = term ? '' : '<button type="button" class="cp-btn" data-act="term">' + a.ic('cal', 15) + E(T('term', 'Add term dates')) + '</button>';
    fig = p.total ? { p: p, t: { planned: T('l-plan', '{{n}} due by today', { n: p.planned }), done: T('l-did', '{{n}} completed', { n: p.done }), total: T('l-total', '{{n}} planned', { n: p.total }), c: T('completed', 'Completed'), pl: T('planned', 'Due by then'), aria: lead + '. ' + sub } } : null;
    var h = '<div class="pg"><section class="pg-main-c"><header><div><h2>' + E(lead) + '</h2><p>' + E(sub) + '</p></div><div class="pg-acts">' + termBtn + (p.total ? '<a class="cp-btn" href="#/assignments">' + E(T('see', 'See open work')) + '</a>' : a.addBtn('assignment', T('first', 'Add a deadline'), 'cp-btn pg-go')) + '</div></header>';
    if (p.total) h += '<p class="pg-key"><span><i></i>' + E(T('completed', 'Completed')) + '</span><span><i class="p"></i>' + E(T('k-plan', 'Your plan')) + '</span>' + (p.exams.length ? '<span><i class="x"></i>' + E(T('k-exam', 'Exam')) + '</span>' : '') + '</p><div class="pg-fig"></div>' +
      '<ul class="pg-minis">' + m.rows.map(function (r) { var q = p.courses[r.key]; if (!q) return ''; return '<li><a href="' + E(r.href) + '"><b>' + E(r.label) + '</b>' + mini(p, q) + '<span>' + E(T('of', '{{d}} of {{t}}', { d: q.done, t: q.total })) + '<em class="' + (q.gap < 0 ? 'b' : '') + '">' + E(q.gap < 0 ? T('b', '{{n}} behind', { n: -q.gap }) : q.gap > 0 ? T('a', '{{n}} ahead', { n: q.gap }) : T('o', 'On plan')) + '</em></span></a></li>'; }).join('') + '</ul>';
    else if (m.rows.length) h += '<div class="pg-scroll"><table class="pg-t"><thead><tr><th>' + E(T('th-c', 'Course')) + '</th><th>' + E(T('th-w', 'Work completed')) + '</th><th>' + E(T('k-exam', 'Exam')) + '</th></tr></thead><tbody>' + m.rows.map(function (r) { var x = S.exams.filter(function (e) { return (e.course_key || H.courseKey(e.course_code || e.title)) === r.key && H.parseDay(e.exam_date) >= H.startOfDay(now); })[0]; return '<tr><td><a href="' + E(r.href) + '">' + E(r.label) + '</a></td><td>' + E(r.p.total ? T('of', '{{d}} of {{t}}', { d: r.p.done, t: r.p.total }) : T('no-work', 'No work added')) + '</td><td>' + E(x ? date(H.parseDay(x.exam_date), { day: 'numeric', month: 'long' }) : T('no-exam', 'Not set')) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    else h += '<button type="button" class="cp-btn" data-act="add-course">' + a.ic('plus', 15) + E(a.T('add-course', 'Add a course')) + '</button>';
    h += '</section>';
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
      (list ? '<ul class="pg-list">' + list + '</ul>' : '<p class="pg-none">' + E(w.state === 'ahead' ? T('n-ahead', 'Nothing has a date in this week yet.') : w.state === 'now' ? T('n-now', 'Nothing finished yet this week.') : T('n-past', 'Nothing was finished in this week.')) + '</p>') +
      '<div class="gd-acc">' + (w.state === 'now' && m.daily.ready ? '<button type="button" class="cp-btn" data-act="reflect">' + a.ic('edit', 15) + E(a.T('reflect-btn', 'Reflect on this week')) + '</button>' : '') + a.addBtn('achievement', T('add', 'Add something I did'), 'cp-btn') + '</div></section>';

    /* courses */
    /* research and reflection */
    var lr = m.daily.lastReflection;
    research = '<section class="pg-card"><header class="pg-wh"><h2>' + E(a.T('rs-h', 'My research')) + '</h2>' + a.addBtn('research', a.T('rs-add', 'Add research'), 'cp-btn') + '</header>' + (m.research.length ? '<ul class="pg-r">' + m.research.map(function (r) {
      return '<li><button type="button" data-act="edit" data-id="' + E(r.id) + '"><span><b>' + E(r.title) + '</b><small>' + E([r.course, N('src', r.sources, '1 source', '{{n}} sources')].filter(Boolean).join(' · ')) + '</small></span><em class="' + (r.done ? 'ok' : '') + '">' + E(r.done ? T('r-done', 'Finished') : T('r-open', 'Working on it')) + '</em></button></li>';
    }).join('') + '</ul>' : '<p class="pg-none">' + E(T('r-none', 'Keep a question, its sources and what you found together, for an essay or a thesis.')) + '</p>') + '</section>';
    reflection = '<section class="pg-card"><h2>' + E(a.T('last-reflect', 'Your last reflection')) + '</h2>' + (lr ? '<dl class="pg-rf">' + [['went', 'What went well?'], ['stuck', 'What is still stuck?'], ['aim', 'One aim for next week']].filter(function (q) { return lr[q[0]]; }).map(function (q) { return '<dt>' + E(a.T('rf.' + q[0], q[1])) + '</dt><dd>' + E(lr[q[0]]) + '</dd>'; }).join('') + '</dl>' : '<p class="pg-none">' + E(T('rf-none', 'Three short questions at the end of a week. Only you can read the answers.')) + '</p>') + '</section>';
    return h + '</div><div>' + reflection + research + '</div></div></div>';
  }

  function act(b, a) { api = a; pick = b.getAttribute('data-v') || null; a.render(); }

  root.StudyProgress = { plan: plan, weeks: weeks, view: view, act: act };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.StudyProgress;
})(typeof window !== 'undefined' ? window : globalThis);
