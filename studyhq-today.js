/* Study Campus, Today (#/today): one thing to do now at the left, the day in time order at the right, the next two weeks below.
 * Tap anything in the day and the left side explains it: why it is there, what the student already has for it (files at the
 * saved page, notes, quiz questions, tutoring) and the button that starts it. Everything comes from the student's own rows
 * (studyhq.js, S). The order is the score of studyhq-logic.js whatNext() inside deadline tiers, so work due by tomorrow can
 * never be pushed out by a longer plan. No AI. Nothing here writes to the database itself: that goes through api.today.
 *   StudyToday.view(api)  .act(button, api)  .form(date) + .wire(api) + .read(api) for Quick add   styles: studyhq-today.css */
window.StudyToday = (function () {
  'use strict';
  const T = (k, en, v) => window.I18N ? window.I18N.t('studyhq.js.td.' + k, en, v) : en.replace(/\{\{(\w+)\}\}/g, (m, x) => v && x in v ? v[x] : m);
  let a, H, S, day = null, cur = null, asking = null, undo = null, named = false, busy = false, timer = 0, hideAt = 0;
  const esc = s => a.esc(s);
  const ICON = {
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', down: '<path d="M6 9l6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14"/>', file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>', note: '<path d="M5 19l1-4L16 5l3 3L9 18zM14 7l3 3"/>', quiz: '<path d="M9 9.5a3 3 0 114 2.800c-1 .4-1 1-1 1.900M12 17.500v.1"/><circle cx="12" cy="12" r="9"/>', cap: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', late: '<path d="M12 4l9 16H3zM12 10v4.5M12 17.2v.1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>', cal: '<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7"/>', later: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'
  };
  const ic = (k, s) => '<svg class="i' + (k === 'left' || k === 'right' || k === 'arrow' ? ' flip-rtl' : '') + '" width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" aria-hidden="true">' + ICON[k] + '</svg>';

  /* ---------- dates and words ---------- */
  const now = () => a && a.clock ? a.clock() : new Date(), today = () => H.startOfDay(now()), sel = () => day ? H.parseDay(day) : today();
  const days = d => Math.round((H.startOfDay(d) - today()) / 864e5), isToday = d => days(d) === 0;
  const pad = n => String(n).padStart(2, '0'), clock = d => pad(d.getHours()) + ':' + pad(d.getMinutes()), hm = s => { const p = s.split(':'); return +p[0] * 60 + +p[1]; }, at = m => pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const rel = d => { const x = days(d); return x === 0 ? T('today', 'today') : x === 1 ? T('tomorrow', 'tomorrow') : x === -1 ? T('yesterday', 'yesterday') : x > 1 && x < 7 ? a.fmt(d, { weekday: 'long' }) : a.fmt(d, { day: 'numeric', month: 'short' }); };
  const inDays = x => x === 0 ? T('today', 'today') : x === 1 ? T('tomorrow', 'tomorrow') : T('in-days', 'in {{n}} days', { n: x });
  const dot = c => '<i class="dot" style="background:' + esc(c) + '"></i>';
  const work = () => S.items.filter(i => i.kind === 'assignment' || i.kind === 'task');
  const revision = () => S.exams.flatMap(x => (S.tasksByExam[x.id] || []).map(t => ({ t, x })));
  const stepName = (kind, topic) => kind === 'practice' ? topic : T('revise', 'Revise: {{t}}', { t: topic });

  /* ---------- what to do first ---------- */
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

  /* ---------- the plan: today's work in the free time around classes and lessons ---------- */
  const PER = () => +a.ui.capacity || 120, END = 1350;
  function plan(list) {
    const m = dayModel(today()), start = Math.max(480, Math.ceil(m.min / 5) * 5), busy_ = m.rows.filter(r => r.b > r.a).map(r => [r.a - 10, r.b + 10]).sort((x, y) => x[0] - y[0]), gaps = [], blocks = [], rest = [];
    let at_ = start, left = PER() - focusedToday();
    busy_.concat([[END, END]]).forEach(([x, y]) => { if (x - at_ >= 20) gaps.push([at_, Math.min(x, END)]); at_ = Math.max(at_, y); });
    list.filter(s => s.tier < 3).forEach(s => {
      const must = s.tier === 0 && s.type !== 'exam_task', want = Math.max(15, s.minutes);
      if (!must && (m.min >= 1260 || left < 15)) return rest.push(s);
      let g = gaps.find(x => x[1] - x[0] >= want) || gaps.slice().sort((x, y) => y[1] - y[0] - (x[1] - x[0]))[0], n = g ? Math.min(want, g[1] - g[0]) : 0;
      if (!must) n = Math.min(n, left); n = Math.floor(n / 5) * 5;
      if (n < 15) return rest.push(s);
      blocks.push({ s, a: g[0], b: g[0] + n, part: n < s.minutes }); g[0] += n + 10; left -= n;
    });
    return { blocks, rest, m, minutes: blocks.reduce((n, b) => n + b.b - b.a, 0) };
  }
  const focusedToday = () => { const id = H.iso(new Date()); return (S.log || []).reduce((n, l) => n + (l.type === 'focus' && H.iso(new Date(l.at)) === id ? +l.minutes || 0 : 0), 0); };
  /* Work in each of the next 14 days: revision on its day, planned tasks on theirs, open work spread evenly up to its deadline. */
  function weeks() {
    const out = []; for (let i = 0; i < 14; i++) out.push({ i, d: H.addDays(today(), i), n: 0, due: [], exams: [] });
    work().filter(i => i.status !== 'done' && i.status !== 'blocked').forEach(i => { const d = H.dueOf(i), x = d ? days(d) : null, est = i.estimate_min || H.DEFAULT_EST[i.kind] || 60; if (x == null || x < -30) return; if (i.due_at && x >= 0 && x < 14) out[x].due.push(i); if (!i.due_at) { if (x < 14) out[Math.max(0, x)].n += est; return; } const last = Math.max(0, Math.min(13, new Date(i.due_at).getHours() < 12 ? x - 1 : x)); for (let k = 0; k <= last; k++) out[k].n += est / (Math.max(0, x) + 1); });
    revision().forEach(({ t: q }) => { const x = days(H.parseDay(q.day)); if (!q.done_at && x < 14) out[Math.max(0, x)].n += H.DEFAULT_EST.exam || 45; });
    S.exams.forEach(x => { const n = days(H.parseDay(x.exam_date)); if (n >= 0 && n < 14) out[n].exams.push(x); });
    return out;
  }

  /* ---------- drawing ---------- */
  const tick = (id, title, done, step) => '<button type="button" class="tick" role="checkbox" aria-checked="' + !!done + '" data-act="td-done" data-id="' + esc(id) + '"' + (step ? ' data-step="1"' : '') + ' aria-label="' + esc(done ? T('reopen-x', 'Reopen “{{t}}”', { t: title }) : a.T('mark-done', 'Mark “{{t}}” done', { t: title })) + '">' + ic('check', 16) + '</button>';
  const short = t => { const x = String(t).split(':')[0]; return x.length > 3 ? x : t; };
  const examName = t => /exam|midterm|final|quiz|test|klausur|prüfung/i.test(t) ? t : T('exam-name', '{{t}} exam', { t });
  const link = (kind, icon, title, sub, attr) => '<li><' + (/^href/.test(attr) ? 'a ' : 'button type="button" ') + attr + ' data-kind="' + kind + '">' + ic(icon, 20) + '<span><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></span>' + ic('right', 18) + '</' + (/^href/.test(attr) ? 'a' : 'button') + '></li>';
  /* What the student already has for this piece of work. Files and notes that share words with its title come first. */
  function material(s) {
    const ck = H.courseKey(s.course), w = String(s.title + ' ' + (s.label || '')).toLowerCase().split(/[^a-zà-ž0-9]+/i).filter(x => x.length > 3), hit = t => { const l = String(t).toLowerCase(); return w.filter(x => l.includes(x)).length; }, out = [];
    if (!ck) return '';
    const files = S.files.filter(f => (f.course_key || H.courseKey(f.course_label)) === ck && /pdf/.test(f.mime || '')).map(f => ({ f, l: f.library || {}, n: hit(f.name) * 4 + ((f.library || {}).page > 0 && f.library.page < (f.pages || 1e9) ? 3 : 0) + (/slides|lecture/i.test(f.name) ? 2 : 0) })).sort((x, y) => y.n - x.n || String(y.l.opened || '').localeCompare(String(x.l.opened || '')));
    files.slice(0, 2).forEach(({ f, l }) => out.push(link('file', 'file', String(f.name || '').replace(/\.pdf$/i, '').replace(/^.*? · /, ''), l.page > 0 && l.page >= (f.pages || 1e9) ? T('read-all', 'Read to the end') : l.page > 0 && f.pages ? T('at-page', 'Continue on page {{p}} of {{n}}', { p: l.page, n: f.pages }) : f.pages ? T('n-pages', '{{n}} pages, not opened yet', { n: f.pages }) : T('in-lib', 'In your library'), 'data-act="lib-open" data-id="file:' + esc(f.id) + '"')));
    const notes = S.items.filter(i => i.kind === 'note' && (i.course_key || H.courseKey(i.course_label)) === ck).map(i => ({ i, n: hit(i.title) })).sort((x, y) => y.n - x.n || String(y.i.created_at).localeCompare(String(x.i.created_at)));
    notes.slice(0, 1).forEach(({ i }) => out.push(link('note', 'note', String(i.title).replace(/\s*#\S+/g, ''), T('your-note', 'Your note'), 'data-act="lib-open" data-id="note:' + esc(i.id) + '"')));
    const cards = S.dailyReady ? a.today.cards(ck) : [];
    if (cards.length) out.push(link('quiz', 'quiz', cards.length === 1 ? T('q-one', '1 quiz question') : T('q-many', '{{n}} quiz questions', { n: cards.length }), T('q-from', 'Made from your own notes'), 'data-act="td-quiz" data-id="' + esc(ck) + '"'));
    const ses = S.sessions.map(x => ({ x, d: H.sessionStart(x) })).filter(o => o.d && o.d > now() && o.x.status === 'confirmed' && H.courseKey(o.x.subject) === ck).sort((x, y) => x.d - y.d)[0], tu = ((S.help || {}).tutorsByKey || {})[ck] || [];
    if (ses) out.push(link('tutor', 'cap', T('les-with', 'Tutoring with {{t}}', { t: ses.x.tutor_name || a.T('your-tutor', 'your tutor') }), cap(rel(ses.d)) + ', ' + clock(ses.d), 'href="#/sessions"'));
    else if (tu.length) out.push(link('tutor', 'cap', T('can-help', '{{t}} can help', { t: tu[0].name }), T('passed', 'Passed {{c}}', { c: s.course }) + (tu[0].verified ? ', ' + T('verified', 'university verified') : ''), 'href="' + esc(a.tutorHref(ck)) + '"'));
    return out.length ? '<section class="mat"><h3>' + esc(T('ready', 'Ready for this')) + '</h3><ul>' + out.join('') + '</ul></section>' : '<section class="mat"><h3>' + esc(T('ready', 'Ready for this')) + '</h3><p>' + esc(T('no-mat', 'Nothing saved for {{c}} yet.', { c: s.course })) + ' <button type="button" class="ln" data-act="td-upload" data-id="' + esc(s.course) + '">' + esc(T('add-mat', 'Add lecture slides')) + '</button></p></section>';
  }
  const room = s => '<button type="button" class="rm" data-act="td-room"' + (s ? ' data-id="' + esc(s.id) + '"' : '') + '><img src="study-room/img/tokyo-s.webp" alt="" loading="lazy" width="1500" height="844"><span><b>' + esc(T('room', 'Study in a room')) + '</b>' + esc(T('room-s', 'Rain, music and a quiet timer')) + '</span></button>';

  /* the left side */
  const when = d => { const x = days(d); return x >= -1 && x < 2 ? T('w-at', '{{d}} at {{h}}', { d: rel(d), h: clock(d) }) : x > 1 && x < 7 ? T('w-on', 'on {{d}}', { d: rel(d) }) : a.fmt(d, { day: 'numeric', month: 'long' }); };
  function headline(s) {
    if (s.type === 'exam_task') return T('h-exam', 'Your {{e}} is {{d}}.', { e: examName(s.examTitle), d: inDays(days(s.due)) });
    if (s.ref.due_at) return s.due < now() ? T('h-late', '{{t}} was due {{d}}.', { t: short(s.title), d: when(s.due) }) : T('h-due', '{{t}} is due {{d}}.', { t: short(s.title), d: when(s.due) });
    return s.label;
  }
  function lead(s) {
    const o = [], left = s.ref.estimate_min || s.minutes;
    if (s.type === 'exam_task') { o.push(T('l-next', 'Next step: {{t}}.', { t: s.kind === 'practice' ? s.title : T('l-revise', 'revise {{t}}', { t: s.title.charAt(0).toLowerCase() + s.title.slice(1) }) })); if (days(H.parseDay(s.ref.day)) < 0) o.push(T('l-slip', 'It was planned for {{d}}.', { d: rel(H.parseDay(s.ref.day)) })); if (s.ref.unsure) o.push(T('l-unsure', 'You marked it as difficult.')); }
    else { if (!s.ref.due_at) o.push(s.due ? T('l-plan', 'You planned this for {{d}}.', { d: rel(s.due) }) : T('no-date', 'No date yet') + '.'); if (s.ref.weight_pct) o.push(T('l-weight', 'It counts for {{n}}% of your grade.', { n: Number(s.ref.weight_pct) })); o.push(left > s.minutes ? T('l-left', 'About {{t}} of work left, {{m}} of it today.', { t: a.mins(left), m: a.mins(s.minutes) }) : T('l-short', 'About {{m}} of work.', { m: a.mins(left) })); }
    return o.join(' ');
  }
  const mmss = n => { n = Math.max(0, Math.ceil(n)); return Math.floor(n / 60) + ':' + pad(n % 60); };
  function studying(f, s) {
    return '<p class="kick">' + esc(T('studying', 'Studying now')) + '</p><h1 id="tdFocus" tabindex="-1">' + esc(f.title) + '</h1><p class="clk" id="tdClock" role="timer">' + mmss(a.focus.left()) + '</p><div class="acts"><button type="button" class="btn big" data-act="td-stop">' + ic('check') + esc(T('finish', 'Finish')) + '</button><button type="button" class="btn two big" data-act="td-hold">' + ic(f.held != null ? 'play' : 'pause') + esc(f.held != null ? T('go-on', 'Continue') : T('hold', 'Pause')) + '</button></div>' + (s ? material(s) : '') + room(s);
  }
  function askHow() {
    const k = asking, step = k.step; return '<h1 id="tdFocus" tabindex="-1">' + esc(T('how-far', 'How far did you get?')) + '</h1><p class="ld">' + esc(k.min ? T('did', 'You studied {{m}}.', { m: a.mins(k.min) }) + ' ' : '') + esc(T('ans', 'Your answer updates your plan.')) + '</p><div class="acts"><button type="button" class="btn big" data-act="td-fin">' + ic('check') + esc(T('it-done', 'It is finished')) + '</button></div>' + (step ? '<p><button type="button" class="ln" data-act="td-still" data-id="0">' + esc(T('not-yet', 'Not finished yet')) + '</button></p>' : '<p class="ld sm">' + esc(T('or-left', 'Or it still needs about')) + '</p><div class="chips">' + [15, 30, 60, 120].map(n => '<button type="button" data-act="td-still" data-id="' + n + '">' + esc(a.mins(n)) + '</button>').join('') + '</div>');
  }
  const doneList = () => { const id = H.iso(new Date()), is = t => t && H.iso(new Date(t)) === id; return work().filter(i => i.status === 'done' && is(i.done_at)).map(i => ({ id: i.id, title: i.title })).concat(revision().filter(q => is(q.t.done_at)).map(q => ({ id: q.t.id, title: stepName(q.t.kind, q.t.topic), step: 1 }))); };

  /* an exam: its steps on a path, or the one question that makes the plan */
  function examPath(x) {
    const d = H.parseDay(x.exam_date), st = (S.tasksByExam[x.id] || []).slice().sort((p, q) => String(p.day) < String(q.day) ? -1 : 1), dn = st.filter(q => q.done_at).length, nx = st.find(q => !q.done_at);
    return '<section class="path"><h3>' + esc(examName(x.title)) + '</h3><p>' + esc(cap(inDays(days(d))) + ', ' + a.fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }) + '. ' + (st.length ? T('steps', '{{d}} of {{t}} revision steps done', { d: dn, t: st.length }) + '.' : '')) + '</p>' +
      (st.length ? '<ol>' + st.map(q => '<li class="' + (q.done_at ? 'dn' : q === nx ? 'nx' : '') + '" data-row="' + esc(q.id) + '">' + tick(q.id, stepName(q.kind, q.topic), q.done_at, 1) + '<b>' + esc(stepName(q.kind, q.topic)) + '</b><span>' + esc(q.done_at ? T('done-w', 'Done') : days(H.parseDay(q.day)) < 0 ? T('slipped', 'Moved to today') : cap(days(H.parseDay(q.day)) < 2 ? rel(H.parseDay(q.day)) : a.fmt(H.parseDay(q.day), { weekday: 'short', day: 'numeric', month: 'short' }))) + '</span></li>').join('') + '</ol>'
        : days(d) < 1 ? '<p>' + esc(T('good-luck', 'Good luck.')) + '</p>' : '<form data-td-plan="' + esc(x.id) + '"><label for="tdTopics">' + esc(T('which', 'Which topics will it cover?')) + '</label><textarea id="tdTopics" rows="2" maxlength="1500" placeholder="' + esc(T('which-p', 'Probability, regression, hypothesis tests')) + '"></textarea><p>' + esc(T('which-s', 'Put a comma between topics. The steps are spread over the days you have, with reviews before the exam.')) + '</p><fieldset><legend>' + esc(T('study-days', 'Days you can study')) + '</legend>' + [1, 2, 3, 4, 5, 6, 7].map(n => '<label><input type="checkbox" value="' + n + '" checked><span>' + esc(a.fmt(new Date(2024, 0, n), { weekday: 'short' })) + '</span></label>').join('') + '</fieldset><p class="err" role="alert"></p><button class="btn big">' + esc(T('make-plan', 'Make a revision plan')) + '</button></form>') + '</section>';
  }

  /* the right side: one day in time order */
  const high = m => Math.round(Math.min(104, 54 + Math.max(0, m - 45) * .42));
  function rowOf(r, sel_) {
    const t = '<time>' + at(r.a) + '</time>';
    if (r.kind === 'due') return '<li class="dl ' + r.state + '">' + t + '<div><b>' + esc(r.title) + '</b><small>' + esc(r.sub) + '</small></div></li>';
    const href = r.kind === 'lesson' ? '#/sessions' : a.courseHref(r.key), sub = [r.sub, T('until', 'until {{h}}', { h: at(r.b) })].filter(Boolean).join(', ');
    return '<li class="fx ' + (r.kind === 'lesson' ? 'tu ' : '') + r.state + '" style="--h:' + high(r.b - r.a) + 'px">' + t + '<a href="' + esc(href) + '"><b>' + esc(r.title) + '</b><small>' + esc(sub) + '</small></a></li>';
  }
  function dayCol(list, p, main) {
    const d = sel(), t = isToday(d), m = t ? p.m : dayModel(d), x = days(d), mark = '<li class="nw"><time>' + clock(now()) + '</time><span>' + esc(a.T('cp.now', 'Now')) + '</span></li>', out = []; let h = '';
    m.rows.forEach(r => out.push([r.a, r.b, rowOf(r)]));
    if (t) p.blocks.forEach(b => out.push([b.a, b.b, '<li class="st' + (main && b.s.id === main.id ? ' on' : '') + '" style="--h:' + high(b.b - b.a) + 'px" data-row="' + esc(b.s.id) + '"><time>' + at(b.a) + '</time><div><button type="button" class="tx" data-act="td-cur" data-id="' + esc(b.s.id) + '" aria-pressed="' + !!(main && b.s.id === main.id) + '"><b>' + esc(b.s.label) + '</b><small>' + esc([b.s.course, a.mins(b.b - b.a), b.s.tier === 1 && T('overdue', 'overdue')].filter(Boolean).join(', ')) + '</small></button>' + tick(b.s.id, b.s.label, false, b.s.type === 'exam_task') + '</div></li>']));
    out.sort((q, w) => q[0] - w[0] || q[1] - w[1]);
    let put = !t, at_ = null; out.forEach(o => { if (!put && o[0] >= m.min) { h += mark; put = true; at_ = m.min; } if (at_ != null && o[0] - at_ >= 40) h += '<li class="gap"><time></time><span>' + esc(T('free', '{{m}} free', { m: a.mins(o[0] - at_) })) + '</span></li>'; h += o[2]; if (at_ != null || !t) at_ = Math.max(at_ || 0, o[1]); }); if (!put) h += mark;
    const name = t ? T('your-day', 'Your day') : cap(x === 1 || x === -1 ? rel(d) : a.fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })), dn = t ? doneList() : [];
    return '<section class="day" id="tdDay" tabindex="-1" aria-label="' + esc(name) + '"><header><div><h2>' + esc(name) + '</h2>' + (t ? '<p>' + esc(p.minutes ? T('fits', '{{m}} of study planned', { m: a.mins(p.minutes) }) : T('no-study', 'No study planned')) + '</p>' : '') + '</div><div class="steps">' + (t ? '' : '<button type="button" class="ln" data-act="td-day" data-id="0">' + esc(T('back-today', 'Back to today')) + '</button>') + '<button type="button" data-act="td-day" data-id="-1" aria-label="' + esc(T('prev', 'Previous day')) + '">' + ic('left') + '</button><button type="button" data-act="td-day" data-id="1" aria-label="' + esc(T('next', 'Next day')) + '">' + ic('right') + '</button></div></header>' +
      m.exams.map(examPath).join('') + (h ? '<ol class="tl">' + h + '</ol>' : '') + (!m.rows.length && !(t && p.blocks.length) && !m.exams.length && !(!t && m.any.length) ? '<p class="nope">' + esc(t ? T('ag-free', 'Nothing has a fixed time today.') : T('ag-none', 'Nothing planned on this day.')) + '</p>' : '') +
      (!t && m.any.length ? '<h3>' + esc(T('any-time', 'To study, at any time')) + '</h3><ul class="anyl">' + m.any.map(i => '<li data-row="' + esc(i.id) + '" class="' + (i.done ? 'done' : '') + '">' + tick(i.id, i.title, i.done, i.step) + '<span>' + esc(i.title) + '</span></li>').join('') + '</ul>' : '') +
      (t && p.rest.length ? '<h3>' + esc(m.min >= 1260 ? T('late-h', 'Left for tomorrow, because it is late') : T('nofit', 'More than fits today')) + '</h3><ul class="anyl">' + p.rest.map(s => '<li data-row="' + esc(s.id) + '">' + tick(s.id, s.label, false, s.type === 'exam_task') + '<button type="button" class="tx" data-act="td-cur" data-id="' + esc(s.id) + '"><b>' + esc(s.label) + '</b><small>' + esc([s.course, a.mins(s.minutes)].filter(Boolean).join(', ')) + '</small></button></li>').join('') + '</ul>' : '') +
      (t && (p.rest.length || p.blocks.length) ? '<p class="capy"><label for="tdCap">' + esc(T('cap-l', 'Study time per day')) + '</label> <select id="tdCap" data-act="capacity">' + [60, 90, 120, 180, 240, 300].map(n => '<option value="' + n + '"' + (n === PER() ? ' selected' : '') + '>' + esc(a.mins(n)) + '</option>').join('') + '</select></p>' : '') +
      (dn.length ? '<h3>' + esc(T('done-today-h', 'Done today')) + '</h3><ul class="anyl">' + dn.map(i => '<li data-row="' + esc(i.id) + '" class="done">' + tick(i.id, i.title, true, i.step) + '<span>' + esc(i.title) + '</span></li>').join('') + '</ul>' : '') +
      (!t && x > 0 ? '<button type="button" class="ln" data-act="td-add" data-id="' + H.iso(d) + '">' + ic('plus', 16) + esc(T('add-day', 'Add something on this day')) + '</button>' : '') + '</section>';
  }
  function strip() {
    const l = weeks(), top = Math.max(PER() * 1.5, 180), over = l.some(d => d.n > PER() + 10), later = upcoming().filter(e => e.kind !== 'session' && days(e.d) >= 14).slice(0, 4);
    return '<section class="wks"><header><h2>' + esc(T('two-weeks', 'The next two weeks')) + '</h2><a class="ln" href="#/assignments">' + esc(T('all-dates', 'All deadlines and exams')) + '</a></header><div class="strip">' + l.map(d => { const x = d.exams[0], lab = x ? examName(x.title) : d.due.length ? short(d.due[0].title) + (d.due.length > 1 ? T('and-n', ' and {{n}} more', { n: d.due.length - 1 }) : '') : '', on = H.iso(sel()) === H.iso(d.d); return '<button type="button" data-act="td-go" data-id="' + H.iso(d.d) + '" aria-pressed="' + on + '" class="' + (x ? 'xm' : '') + (d.n > PER() + 10 ? ' full' : '') + '"><span>' + esc(d.i ? a.fmt(d.d, { weekday: 'short' }) : a.T('nav.today', 'Today')) + '</span><b>' + d.d.getDate() + '</b><i aria-hidden="true"><u style="height:' + Math.round(Math.min(1, d.n / top) * 100) + '%"></u></i><em>' + esc(lab) + '</em><span class="sr">' + esc(T('work-n', 'about {{m}} of work', { m: a.mins(Math.round(d.n / 5) * 5) })) + '</span></button>'; }).join('') + '</div><p class="key">' + esc(T('bars', 'Bars show how much work each day holds.')) + (over ? ' ' + esc(T('bars-o', 'Orange is more than your study time per day.')) : '') + '</p>' +
      (later.length ? '<p class="lt2">' + esc(T('later', 'Later')) + ' ' + later.map(e => '<button type="button" class="ln" data-act="td-go" data-id="' + H.iso(e.d) + '">' + esc((e.kind === 'exam' ? examName(e.title) : short(e.title)) + ', ' + a.fmt(e.d, { day: 'numeric', month: 'long' })) + '</button>').join('') + '</p>' : '') + '</section>';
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
  let last = null;   // what the page was drawn from, for the minute clock
  function view(api) {
    a = api; H = a.H; S = a.S; clearInterval(timer); timer = setInterval(clockTick, 1000);
    const list = ranked(), cs = S.courses.list, fresh = !work().length && !S.exams.length, first = String(S.user.full_name || '').trim().split(/\s+/)[0], per = H.skyPeriod(now().getHours()), t = a.term(), f = a.focus.get();
    const greet = per === 'morning' ? a.T('morning', 'Good morning') : per === 'afternoon' ? a.T('afternoon', 'Good afternoon') : a.T('evening', 'Good evening');
    const line = list.filter(s => !a.ui.skipped.includes(String(s.id))).concat(list.filter(s => a.ui.skipped.includes(String(s.id)))), p = plan(line), pressing = line.filter(s => s.tier < 3), main = line.find(s => String(s.id) === cur) || pressing[0] || null, soon = line.find(s => s.tier > 2 && s.due), dn = doneList().length;
    const ahead = S.exams.filter(x => days(H.parseDay(x.exam_date)) >= 0).sort((x, y) => H.parseDay(x.exam_date) - H.parseDay(y.exam_date))[0], nxStep = revision().filter(q => !q.t.done_at && days(H.parseDay(q.t.day)) > 0).sort((x, y) => String(x.t.day) < String(y.t.day) ? -1 : 1)[0];
    const wk = t && !t.before && !t.after ? ', ' + a.T('week-of-n', 'Week {{w}} of {{n}}', { w: t.week, n: t.weeks }) : '';
    const head = '<p class="dt"><b>' + esc(greet + (first ? ', ' + first : '') + '.') + '</b> ' + esc(a.fmt(now(), { weekday: 'long', day: 'numeric', month: 'long' }) + wk) + '</p>';
    let left;
    if (f && !asking) left = studying(f, list.find(s => String(s.id) === String(f.id)));
    else if (asking) left = askHow();
    else if (fresh) left = '<h1 id="tdFocus" tabindex="-1">' + esc(T('fresh', 'Let’s set up your week.')) + '</h1><p class="ld">' + esc(T('fresh-s', 'Three short steps. After that, this page tells you what to do each day.')) + '</p>' + setup();
    else if (main) left = '<h1 id="tdFocus" tabindex="-1">' + esc(headline(main)) + '</h1><p class="ld">' + esc(lead(main)) + '</p><div class="acts"><button type="button" class="btn big" data-act="td-start" data-id="' + esc(main.id) + '">' + ic('play') + esc(T('start-m', 'Start, {{m}}', { m: a.mins(Math.min(50, main.minutes)) })) + '</button><button type="button" class="btn two big" data-act="td-done" data-id="' + esc(main.id) + '"' + (main.type === 'exam_task' ? ' data-step="1"' : '') + '>' + ic('check') + esc(T('mark', 'Mark as done')) + '</button>' + (line.length > 1 ? '<button type="button" class="ln" data-act="td-later" data-id="' + esc(main.id) + '">' + esc(T('not-now', 'Not now')) + '</button>' : '') + '</div>' + material(main) + room(main);
    else left = '<h1 id="tdFocus" tabindex="-1">' + esc(dn ? T('done-h', 'You are done for today.') : T('clear', 'Nothing is due today.')) + '</h1><p class="ld">' + esc(ahead ? T('ah', 'Your {{e}} is {{d}}.', { e: examName(ahead.title), d: inDays(days(H.parseDay(ahead.exam_date))) }) + (!(S.tasksByExam[ahead.id] || []).length ? ' ' + T('ah-no', 'It has no revision plan yet.') : '') : soon ? headline(soon) : T('rest-s', 'A good day to read ahead or rest.')) + '</p><div class="acts">' +
      (ahead && days(H.parseDay(ahead.exam_date)) > 0 && !(S.tasksByExam[ahead.id] || []).length ? '<button type="button" class="btn big" data-act="td-go" data-id="' + String(ahead.exam_date).slice(0, 10) + '">' + esc(T('make-plan', 'Make a revision plan')) + '</button>' : nxStep ? '<button type="button" class="btn big" data-act="td-ahead" data-id="' + esc(nxStep.t.id) + '">' + ic('play') + esc(T('get-ahead', 'Get ahead: {{t}}', { t: nxStep.t.topic })) + '</button>' : soon ? '<button type="button" class="btn big" data-act="td-cur" data-id="' + esc(soon.id) + '">' + esc(T('look', 'Look at it now')) + '</button>' : '') + '<button type="button" class="btn two big" data-act="td-add" data-id="">' + ic('plus') + esc(T('add-some', 'Add something')) + '</button></div>' + room(null);
    last = { line, p, main };
    return '<div class="tdy' + (f ? ' run' : '') + '">' + head + '<div class="split"><section class="lead">' + left + '</section>' + (fresh ? '<section class="day"><header><div><h2>' + esc(T('then', 'Then this page does the rest')) + '</h2></div></header><ul class="what"><li>' + ic('sun', 22) + '<b>' + esc(T('w1', 'One thing to do now')) + '</b><span>' + esc(T('w1s', 'Chosen by deadline, grade and your exam dates.')) + '</span></li><li>' + ic('cal', 22) + '<b>' + esc(T('w2', 'Your day in order')) + '</b><span>' + esc(T('w2s', 'Study time is placed between your classes.')) + '</span></li><li>' + ic('file', 22) + '<b>' + esc(T('w3', 'What you need, already open')) + '</b><span>' + esc(T('w3s', 'Slides, notes and quiz questions for each task.')) + '</span></li></ul></section>' : dayCol(line, p, f ? null : main)) + '</div>' + (fresh ? '' : strip()) +
      (cs.length && !fresh ? '<section class="crs"><header><h2>' + esc(T('courses', 'Your courses')) + '</h2><a class="ln" href="#/courses">' + esc(T('all-courses', 'All courses')) + '</a></header><ul>' + cs.map(c => { const n = H.courseProgress(c, S.tasksByExam, now()).next; return '<li><a href="' + esc(a.courseHref(c.key)) + '"><b>' + dot(a.colorOf(c.key)) + esc(c.label) + '</b><small>' + esc(n ? n.title + ', ' + rel(n.when) : T('no-dates', 'No dates yet')) + '</small></a>' + (n ? '' : '<button type="button" class="ln" data-act="td-add" data-id="">' + esc(T('add-date', 'Add a date')) + '</button>') + '</li>'; }).join('') + '</ul></section>' : '') + '</div>';
  }

  /* ---------- the clock: the "Now" line moves by itself; at a new day or time of day the page is drawn again ---------- */
  let seen = '';
  function clockTick() {
    const g = document.getElementById('tdDay'); if (!document.querySelector('.tdy')) { clearInterval(timer); return; }
    const c = document.getElementById('tdClock'); if (c && a.focus.get()) c.textContent = mmss(a.focus.left());
    const k = H.iso(now()) + clock(now()); if (k === seen) return; const old = seen; seen = k; if (!old || !g || !last) return;
    if (document.hidden || document.querySelector('dialog[open]') || g.contains(document.activeElement) || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName)) { seen = old; return; }
    if (old.slice(0, 10) !== k.slice(0, 10)) { a.render(); return; }
    g.outerHTML = dayCol(last.line, plan(last.line), a.focus.get() ? null : last.main);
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
      if (cur === id) cur = null; if (a.focus.get() && String(a.focus.get().id) === id) a.focus.drop();
      a.render(); say(was ? T('reopened', 'Reopened: {{t}}', { t: title }) : T('finished', 'Done: {{t}}', { t: title }), () => r ? a.today.step(id, was) : a.today.item(id, { status: before }));
      if (!document.activeElement || document.activeElement === document.body) { const h = document.getElementById('tdFocus'); if (h) h.focus({ preventScroll: true }); }
    } catch (e) { if (box) box.classList.remove('going'); say(a.T('e.save', 'That didn’t save. Please try again.')); }
    busy = false;
  }
  function act(b, api) {
    a = api; H = a.H; S = a.S; const id = b.dataset.id;
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
    const focus = () => { const h = document.getElementById('tdFocus'); if (h) { h.focus({ preventScroll: true }); const q = h.getBoundingClientRect(); if (q.top < 70 || q.bottom > innerHeight) h.scrollIntoView({ block: 'center', behavior: calm }); } };
    const toDay = () => { const h = document.getElementById('tdDay'); if (h) { h.focus({ preventScroll: true }); const q = h.getBoundingClientRect(); if (q.top < 60 || q.top > innerHeight * .5) window.scrollTo({ top: scrollY + q.top - 90, behavior: calm }); } };
    const task = x => ranked().find(s => String(s.id) === String(x)), begin = s => { a.focus.start(Math.min(50, s.minutes), s.label, s.id, s.type === 'exam_task'); asking = null; day = null; cur = String(s.id); };
    switch (b.dataset.act) {
      case 'td-done': return complete(b);
      case 'td-cur': cur = id; asking = null; a.render(); return focus();
      case 'td-later': cur = null; if (!a.ui.skipped.includes(id)) a.ui.skipped.push(id); else { a.ui.skipped.splice(a.ui.skipped.indexOf(id), 1); a.ui.skipped.push(id); }
        try { localStorage.setItem('shq_skip_' + H.iso(now()), JSON.stringify(a.ui.skipped)); } catch (e) { /* storage off */ } a.render(); focus(); return say(T('moved', 'Moved down your list for today'), async () => { a.ui.skipped.splice(a.ui.skipped.indexOf(id), 1); });
      case 'td-day': { const n = +id; day = n ? H.iso(H.addDays(sel(), n)) : null; if (day === H.iso(today())) day = null; return a.render(); }
      case 'td-go': day = id === H.iso(today()) ? null : id; a.render(); return toDay();
      case 'td-add': return a.today.open(id || null);
      case 'td-start': { const s = task(id); if (!s) return; begin(s); a.render(); return focus(); }
      case 'td-hold': a.focus.hold(); a.render(); return;
      case 'td-stop': return stop();
      case 'td-fin': case 'td-still': return answer(b.dataset.act === 'td-fin' ? -1 : +id);
      case 'td-quiz': return a.reviewCards(a.today.cards(id).map(c => c.id));
      case 'td-upload': return a.upload('pdf', id);
      case 'td-ahead': { const q = revision().find(x => String(x.t.id) === id); if (!q) return; a.focus.start(45, stepName(q.t.kind, q.t.topic), q.t.id, true); a.render(); return focus(); }
      case 'td-room': { const s = id && task(id), f = a.focus.get(); if (!f && s) begin(s); else if (!f) a.focus.start(45, T('free-study', 'Free study'), null, false); a.render(); return a.today.room(); }
    }
  }
  /* The end of a session: the minutes are saved, then one question keeps the plan true. */
  async function stop() {
    const f = a.focus.get(); if (!f) return; const min = await a.focus.stop();
    if (f.id == null) { a.render(); return say(min ? T('did', 'You studied {{m}}.', { m: a.mins(min) }) : T('ended', 'Session ended')); }
    asking = { id: String(f.id), min, step: f.step, title: f.title }; if (location.hash !== '#/today') location.hash = '#/today'; else a.render();
    setTimeout(() => { const h = document.getElementById('tdFocus'); if (h) { h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'center' }); } }, 60);
  }
  async function answer(n) {
    if (busy || !asking) return; busy = true; const k = asking, it = k.step ? null : S.items.find(x => String(x.id) === k.id), was = it && { status: it.status, estimate_min: it.estimate_min };
    try {
      if (n < 0) { if (k.step) await a.today.step(k.id, true); else await a.today.item(it.id, { status: 'done' }, it.kind); } else if (n && it) await a.today.item(it.id, { status: 'doing', estimate_min: n });
      asking = null; cur = null; a.render(); say(n < 0 ? T('finished', 'Done: {{t}}', { t: k.title }) : n ? T('left-n', 'Saved. {{m}} left on this.', { m: a.mins(n) }) : T('kept', 'It stays in your plan.'), n < 0 || n ? () => k.step ? a.today.step(k.id, false) : a.today.item(it.id, was) : null);
      const h = document.getElementById('tdFocus'); if (h) h.focus({ preventScroll: true });
    } catch (e) { say(a.T('e.save', 'That didn’t save. Please try again.')); }
    busy = false;
  }
  document.addEventListener('submit', async e => {
    const fm = e.target; if (!fm.matches || !fm.matches('[data-td-plan]')) return; e.preventDefault(); if (busy) return;
    const x = S.exams.find(q => String(q.id) === fm.dataset.tdPlan), err = fm.querySelector('.err'), topics = fm.querySelector('textarea').value.split(/[,;\n]+/).map(q => q.trim()).filter(Boolean).map(cap), on = [...fm.querySelectorAll('input:checked')].map(i => +i.value);
    if (!topics.length) { err.textContent = T('need-topic', 'Write at least one topic.'); fm.querySelector('textarea').focus(); return; }
    busy = true; const go = fm.querySelector('button.btn'); go.disabled = true;
    try { const back = await a.today.plan(x, topics, on); a.render(); const h = document.getElementById('tdDay'); if (h) h.focus({ preventScroll: true }); say(T('plan-ok', 'Your revision plan is ready.'), back); } catch (q) { go.disabled = false; err.textContent = q && q.plan ? q.plan : a.T('e.save', 'That didn’t save. Please try again.'); }
    busy = false;
  });
  document.addEventListener('submit', async e => {
    if (!e.target.matches || !e.target.matches('[data-td-course]')) return; e.preventDefault();
    const i = document.getElementById('tdCourse'), label = i.value.trim(); if (!label || !H.courseKey(label) || busy) { i.focus(); return; }
    if (S.follows.some(f => (f.course_key || H.courseKey(f.course_code)) === H.courseKey(label))) return say(a.T('e.dup', 'That course is already in your list.'));
    busy = true; try { await a.today.follow(label); a.render(); say(T('added-c', '{{c}} added', { c: label })); const n = document.getElementById('tdCourse'); if (n) n.focus(); } catch (x) { say(a.T('e.save', 'That didn’t save. Please try again.')); } busy = false;
  });

  /* ---------- Quick add on Today: one line, read by the same parser as the deadlines page ---------- */
  let pick = {};
  function form(api, date) {
    a = api; H = a.H; S = a.S; pick = { date: date || null };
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
    el('tdText').oninput = () => { pick.kind = null; read(); }; el('tdDate').onchange = e => { pick.date = e.target.value || null; read(); }; el('tdCourseSel').onchange = e => { pick.course = e.target.value; read(); };
    document.querySelectorAll('.td-seg button').forEach(b => { b.onclick = () => { pick.kind = b.dataset.k; read(); }; }); read();
  }
  return { view: view, act: act, stop: api => { a = api; H = a.H; S = a.S; return stop(); }, form: form, wire: wire, read: read, say: say, ranked: api => { a = api; H = a.H; S = a.S; return ranked(); } };
})();
