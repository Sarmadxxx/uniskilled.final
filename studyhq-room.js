/* Study Campus, the study room (opened from Today). One full-page picture of a desk above a city, with a slim menu floating on it:
 * timer with breaks, today's tasks, files in the PDF reader, quiz cards, notes and sound, and a summary at the end.
 * The light follows the sun where the student is (worked out from the device's time zone; no location is asked for).
 * Everything shown is the student's own data (studyhq.js, S). Saving goes through the same functions as the rest of Study Campus:
 * api.today (tasks, focus minutes), api.lib (notes, card answers) and StudyLibrary (files). Nothing is invented and no AI is used.
 *   StudyRoom.open(api, taskId)   .close()   .isOpen()   .light(date, zone)      styles: studyhq-room.css   sound: study-room/sound.js */
window.StudyRoom = (function () {
  'use strict';
  const T = (k, en, v) => window.I18N ? window.I18N.t('studyhq.js.room.' + k, en, v) : en.replace(/\{\{(\w+)\}\}/g, (m, x) => v && x in v ? v[x] : m);
  const P = {
    left: '<path d="M15 5l-7 7 7 7"/>', tasks: '<path d="M4 7l2 2 3-4M4 16l2 2 3-4M13 7h7M13 17h7"/>', files: '<path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h5"/>', quiz: '<path d="M4 5h12v10H4zM8 19h12V9"/><path d="M8.5 9.5h3"/>',
    notes: '<path d="M5 20l1-4L16.5 5.5l3 3L9 19z"/>', sound: '<path d="M5 9.5v5h3.5L13 18V6L8.5 9.5zM16.500 9a4 4 0 010 6M19 6.500a8 8 0 010 11"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', open: '<path d="M9 5l7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', room: '<path d="M4 20V9l8-5 8 5v11M4 20h16M9 20v-6h6v6"/>', plus: '<path d="M12 5v14M5 12h14"/>'
  };
  const ic = (k, s) => '<svg class="' + (k === 'left' || k === 'open' ? 'flip-rtl' : '') + '" width="' + (s || 20) + '" height="' + (s || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[k] + '</svg>';
  const VIEWS = ['day', 'sunset', 'night'], WHO = ['woman', 'man'], TABS = ['tasks', 'files', 'quiz', 'notes', 'sound'];
  const tabName = k => ({ tasks: T('tasks', 'Tasks'), files: T('files', 'Files'), quiz: T('quiz', 'Quiz'), notes: T('notes', 'Notes'), sound: T('sound', 'Sound') })[k];
  const viewName = k => ({ day: T('day', 'Day'), sunset: T('sunset', 'Sunset'), night: T('night', 'Night') })[k];
  const MUSIC = () => [['piano', T('piano', 'Piano')], ['lofi', T('lofi', 'Lo-fi beat')], ['ambient', T('ambient', 'Calm tones')]], AROUND = () => [['library', T('library', 'Library')], ['city', T('city', 'Distant city')]];
  let a, S, box = null, before = null, tick = 0, st = null, quiz = null, busy = false;
  let sound = null, pump = 0, mix = { music: '', library: 0, city: 0, vol: .7 };
  const $ = s => box.querySelector(s), esc = s => a.esc(s), pad = n => String(n).padStart(2, '0');
  const keep = (k, v) => { try { if (v !== undefined) localStorage.setItem('shq_room_' + k, v); return localStorage.getItem('shq_room_' + k); } catch (e) { return null; } };
  const btn = (act, label, cls, id, more) => '<button type="button" class="' + cls + '" data-room="' + act + '"' + (id != null ? ' data-id="' + esc(id) + '"' : '') + (more || '') + '>' + label + '</button>';
  const failed = () => said(a.T('e.save', 'That didn’t save. Please try again.'));

  /* ---------- the picture and its light ---------- */
  // Latitude and longitude of a large city per time zone; others fall back to their region and clock offset.
  const CITY = { 'Europe/Berlin': [52.5, 13.4], 'Europe/London': [51.5, -.1], 'Europe/Paris': [48.9, 2.4], 'Europe/Madrid': [40.4, -3.7], 'Europe/Rome': [41.9, 12.5], 'Europe/Vienna': [48.2, 16.4], 'Europe/Zurich': [47.4, 8.5], 'Europe/Amsterdam': [52.4, 4.9], 'Europe/Copenhagen': [55.7, 12.6], 'Europe/Stockholm': [59.3, 18.1], 'Europe/Warsaw': [52.2, 21], 'Europe/Istanbul': [41, 29], 'Europe/Moscow': [55.8, 37.6],
    'Asia/Qatar': [25.3, 51.5], 'Asia/Dubai': [25.2, 55.3], 'Asia/Riyadh': [24.7, 46.7], 'Asia/Kuwait': [29.4, 48], 'Asia/Bahrain': [26.2, 50.6], 'Asia/Muscat': [23.6, 58.4], 'Asia/Baghdad': [33.3, 44.4], 'Asia/Amman': [31.9, 35.9], 'Asia/Beirut': [33.9, 35.5], 'Asia/Tehran': [35.7, 51.4], 'Asia/Karachi': [24.9, 67], 'Asia/Kolkata': [22.6, 77.2], 'Asia/Calcutta': [22.6, 77.2], 'Asia/Shanghai': [31.2, 121.5], 'Asia/Tokyo': [35.7, 139.7], 'Asia/Singapore': [1.3, 103.8],
    'Africa/Cairo': [30, 31.2], 'Africa/Casablanca': [33.6, -7.6], 'Africa/Lagos': [6.5, 3.4], 'Africa/Johannesburg': [-26.2, 28], 'America/New_York': [40.7, -74], 'America/Chicago': [41.9, -87.6], 'America/Denver': [39.7, -105], 'America/Los_Angeles': [34, -118.2], 'America/Toronto': [43.7, -79.4], 'America/Mexico_City': [19.4, -99.1], 'America/Sao_Paulo': [-23.6, -46.6], 'Australia/Sydney': [-33.9, 151.2], 'Pacific/Auckland': [-36.8, 174.8] };
  const REGION = { Europe: 50, Asia: 28, Africa: 8, America: 36, Australia: -32, Atlantic: 30, Indian: -10, Pacific: -15 };
  function light(d, zone) {
    let z = zone; if (!z) try { z = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { z = ''; }
    const at = CITY[z] || [REGION[String(z || '').split('/')[0]] || 40, -d.getTimezoneOffset() / 4], rad = Math.PI / 180;
    // height of the sun above the horizon, in degrees (good to about one degree)
    const n = d / 864e5 - 10957.5, L = 280.46 + .9856474 * n, g = (357.528 + .9856003 * n) * rad, l = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad, e = 23.439 * rad;
    const dec = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), ha = ((18.697375 + 24.065709825 * n) * 15 + at[1]) * rad - ra;
    const h = Math.asin(Math.sin(at[0] * rad) * Math.sin(dec) + Math.cos(at[0] * rad) * Math.cos(dec) * Math.cos(ha)) / rad;
    return h > 6 ? 'day' : h > -5 ? 'sunset' : 'night';
  }
  let want = '', pinned = ''; // a light chosen by hand counts for this visit only; the next visit follows the sun again
  const view = () => pinned || light(new Date()), who = () => WHO.includes(keep('who')) ? keep('who') : 'woman';
  const src = (n, w) => 'study-room/img/' + n + '-' + w + '.webp?v=2';
  function picture() {
    const v = view(), n = who() + '-' + v, mark = () => { box.classList.toggle('dim', v !== 'day'); box.querySelectorAll('[data-room="view"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === pinned))); box.querySelectorAll('[data-room="who"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === who()))); };
    mark(); if (want === n) return; want = n;
    const i = new Image(); i.alt = who() === 'man' ? T('pic-man', 'A young man studies at an oak desk beside tall windows, high above a city.') : T('pic-woman', 'A young woman studies at an oak desk beside tall windows, high above a city.');
    i.dataset.v = n; i.sizes = 'max(100vw, 178vh)'; i.srcset = [1280, 1920, 2880, 3840].map(w => src(n, w) + ' ' + w + 'w').join(', '); i.src = src(n, 1920);
    const show = () => { if (!box || i.dataset.v !== who() + '-' + view()) return; const rest = Array.from($('.st-pic').children); $('.st-pic').appendChild(i); requestAnimationFrame(() => i.classList.add('on')); setTimeout(() => rest.forEach(x => x.remove()), 1300); };
    (i.decode ? i.decode() : Promise.resolve()).then(show, show);
  }
  function roomView() {
    const chips = (kind, l, on) => '<div class="st-chips">' + l.map(x => btn(kind, esc(x[1]), 'st-chip', x[0], ' aria-pressed="' + (x[0] === on) + '"')).join('') + '</div>';
    return '<h2>' + esc(T('r-h', 'Your room')) + '</h2><h3>' + esc(T('r-who', 'Student')) + '</h3>' + chips('who', [['woman', T('woman', 'Woman')], ['man', T('man', 'Man')]], who()) + '<h3>' + esc(T('r-light', 'Light')) + '</h3>' + chips('view', [['', T('auto', 'Follow my time')]].concat(VIEWS.map(v => [v, viewName(v)])), pinned) + '<p class="st-hint">' + esc(T('r-hint', 'The light changes with the sun in your time zone.')) + '</p>';
  }

  /* ---------- the timer: it counts by the clock, so a sleeping tab stays right ---------- */
  const fresh = id => ({ task: id || null, len: 25, mode: 'focus', left: 25 * 60, end: 0, from: 0, secs: 0, logged: 0, done: [], asked: 0, right: 0, notes: 0, tab: '' });
  const spent = () => st.secs + (st.from && st.mode === 'focus' ? Math.max(0, (Math.min(Date.now(), st.end) - st.from) / 1000) : 0);
  function halt() { if (!st.end) return; const t = Math.min(Date.now(), st.end); if (st.mode === 'focus') st.secs += Math.max(0, (t - st.from) / 1000); st.left = Math.max(0, Math.ceil((st.end - Date.now()) / 1000)); st.end = st.from = 0; }
  function go() { if (!st.left) st.left = (st.mode === 'focus' ? st.len : 5) * 60; st.from = Date.now(); st.end = st.from + st.left * 1000; }
  async function record() { // whole focus minutes go into the student's own activity record, once
    const m = Math.floor(spent() / 60) - st.logged; if (m < 1) return; st.logged += m;
    try { await a.today.focus(Math.min(600, m)); } catch (e) { /* the record is a nice-to-have */ }
  }
  function setMode(m) { halt(); st.mode = m; st.left = (m === 'focus' ? st.len : 5) * 60; }
  function clock() {
    if (!box) return; let over = false;
    if (st.end && Date.now() >= st.end) { halt(); over = true; const was = st.mode; if (was === 'focus') record(); setMode(was === 'focus' ? 'break' : 'focus'); st.over = was; chime(); }
    const left = st.end ? Math.max(0, Math.ceil((st.end - Date.now()) / 1000)) : st.left, txt = pad(Math.floor(left / 60)) + ':' + pad(left % 60), full = (st.mode === 'focus' ? st.len : 5) * 60;
    $('#stTime').textContent = txt; read(); if (new Date().getSeconds() === 0) picture(); $('.st-bar i').style.transform = 'scaleX(' + (1 - left / full) + ')';
    const say = st.over === 'focus' ? T('s-focus-over', 'Session complete. Take a short break.') : st.over === 'break' ? T('s-break-over', 'Break over. Ready for the next session?') : st.end ? st.mode === 'focus' ? T('s-focus', 'Focus time') : T('s-break', 'On a break') : left < full ? T('s-paused', 'Paused') : st.mode === 'focus' ? T('s-ready', 'Ready when you are') : T('s-ready-break', 'Five minutes off');
    if ($('#stSay').textContent !== say) { $('#stSay').textContent = say; const c = $('#stSay2'); if (c) c.textContent = say; } st.say = say;
    const go_ = st.end ? T('pause', 'Pause') : left < full ? T('continue', 'Continue') : st.mode === 'focus' ? T('start', 'Start') : T('start-break', 'Start break'); if ($('#stGo').textContent !== go_) $('#stGo').textContent = go_;
    if (over) { st.tab = 'time'; draw(); }
  }
  function time() {
    return '<h2>' + esc(T('timer', 'Timer')) + '</h2><p class="st-hint" id="stSay2">' + esc(st.say || '') + '</p><h3>' + esc(T('length', 'Session length')) + '</h3><div class="st-chips">' + [25, 50, 90].map(n => btn('len', esc(T('min', '{{n}} min', { n })), 'st-chip', n, ' aria-pressed="' + (st.mode === 'focus' && n === st.len) + '"')).join('') + '</div><h3>' + esc(T('break', 'Break')) + '</h3><div class="st-chips">' + btn('break', esc(st.mode === 'break' ? T('back-focus', 'Back to focus') : T('break-5', 'Take 5 minutes')), 'st-chip', null, ' aria-pressed="' + (st.mode === 'break') + '"') + '</div>';
  }

  /* ---------- tasks ---------- */
  const list = () => window.StudyToday.ranked(a);
  function current() { return st.task ? list().find(t => String(t.id) === st.task) || null : null; }
  function now() { const t = current(); $('#stNow').textContent = t ? t.label : T('free', 'Free study'); }
  function tasks() {
    const all = list(), t = st.all ? all : all.slice(0, 6);
    return '<h2>' + esc(T('t-h', 'What will you work on?')) + '</h2>' + (t.length ? '<ul class="st-list">' + t.map(x => '<li class="' + (String(x.id) === st.task ? 'on' : '') + '">' + btn('done', ic('check', 18), 'st-check', x.id, ' aria-label="' + esc(T('mark-done', 'Mark as done: {{t}}', { t: x.label })) + '"') +
      btn('pick', '<b>' + esc(x.label) + '</b><small>' + esc([x.course].concat(x.why.slice(0, 1), a.mins(x.minutes)).filter(Boolean).join(', ')) + '</small>', 'st-row', x.id, ' aria-pressed="' + (String(x.id) === st.task) + '"') + '</li>').join('') + '</ul>' + (all.length > 6 ? btn('all', esc(st.all ? T('fewer', 'Show fewer') : T('more', 'Show all {{n}}', { n: all.length })), 'st-link') : '') : '<p class="st-empty">' + esc(T('t-empty', 'Nothing is waiting. Add what you want to get done in this session.')) + '</p>') +
      '<form class="st-add" data-form="task"><label class="st-sr" for="stTask">' + esc(T('t-add', 'Add a task')) + '</label><input id="stTask" maxlength="200" autocomplete="off" placeholder="' + esc(T('t-ph', 'Add a task, e.g. Read chapter 4')) + '"><button class="st-btn" type="submit">' + esc(T('add', 'Add')) + '</button></form>' +
      (st.done.length ? '<h3>' + esc(T('t-done', 'Done in this session')) + '</h3><ul class="st-did">' + st.done.map(d => '<li>' + ic('check', 16) + '<span>' + esc(d.label) + '</span></li>').join('') + '</ul>' : '');
  }
  async function finish(id) {
    if (busy) return; const t = list().find(x => String(x.id) === id); if (!t) return; busy = true;
    const step = t.type === 'exam_task', was = t.ref.status, row = { id, label: t.label };
    try {
      if (step) await a.today.step(id, true); else await a.today.item(id, { status: 'done' }, t.type);
      st.done.push(row); if (st.task === id) st.task = null; refresh();
      said(T('did', 'Done: {{t}}', { t: t.label }), async () => { if (step) await a.today.step(id, false); else await a.today.item(id, { status: was }); if (st) st.done = st.done.filter(x => x !== row); if (box) refresh(); });
    } catch (e) { failed(); }
    busy = false;
  }

  /* ---------- files ---------- */
  function files() {
    const t = current(), k = t && t.course ? a.H.courseKey(t.course) : '', all = window.StudyLibrary.items(a).filter(i => i.file).sort((x, y) => (y.ck === k) - (x.ck === k)), pdf = i => i.file.mime === 'application/pdf';
    return '<h2>' + esc(T('f-h', 'Your files')) + '</h2>' + (all.length ? '<p class="st-hint">' + esc(k && all[0].ck === k ? T('f-first', 'Files for {{c}} come first.', { c: t.course }) : T('f-hint', 'Open a file and read it next to your timer and notes.')) + '</p><ul class="st-list">' + all.slice(0, 40).map(i => '<li>' + btn('file', '<span class="st-kind">' + (pdf(i) ? 'PDF' : esc(T('photo', 'Photo'))) + '</span><span><b>' + esc(i.title) + '</b><small>' + esc([i.course, i.pages ? T('pages', '{{n}} pages', { n: i.pages }) : ''].filter(Boolean).join(', ')) + '</small></span>' + ic('open', 18), 'st-row st-file', i.key) + '</li>').join('') + '</ul>' : '<p class="st-empty">' + esc(T('f-empty', 'You have no files yet. Add lecture slides or readings in your library and they appear here.')) + '</p>') + '<a class="st-link" href="#/library">' + esc(T('f-lib', 'Go to my library')) + '</a>';
  }
  async function file(key) {
    const i = window.StudyLibrary.items(a).find(x => x.key === key); if (!i) return;
    if (i.file.mime === 'application/pdf') { photo(''); if (window.StudyReader.isOpen()) return; tab(''); window.StudyLibrary.openAt(a, key, i.at || 1); read(); return; }
    try { const u = await a.lib.cover(i.file, true); if (!u) throw 0; if (box) photo(u, i.title); } catch (e) { said(T('f-none', 'This picture could not be opened.')); }
  }
  const read = () => { const on = !!(window.StudyReader && window.StudyReader.isOpen()); if (box.classList.contains('reading') !== on) box.classList.toggle('reading', on); };
  function photo(u, title) { const p = $('.st-photo'); p.hidden = !u; p.innerHTML = u ? '<img src="' + esc(u) + '" alt="' + esc(title) + '">' + btn('photo-x', esc(T('close', 'Close')), 'st-btn') : ''; }

  /* ---------- quiz: the student's own questions, answered from memory ---------- */
  function deck(any) { const q = a.today.queue(), t = current(), k = t && t.course ? a.H.courseKey(t.course) : '', due = q.due.concat(q.fresh), c = (due.length || !any ? due : a.allCards().slice(0, 15)).map(x => x.card || x); return c.sort((x, y) => (a.H.courseKey(y.course) === k) - (a.H.courseKey(x.course) === k)); }
  function quizView() {
    if (!quiz) { const d = deck(); quiz = { d, i: 0, right: 0, shown: false }; }
    const n = quiz.d.length, c = quiz.d[quiz.i], H = '<h2>' + esc(T('q-h', 'Quiz yourself')) + '</h2>';
    if (!n) { const has = a.allCards().length; return H + '<p class="st-empty">' + esc(has ? T('q-none', 'No questions are due today.') : T('q-new', 'Your notes become questions. Write a line starting with “Q:” and the answer below it starting with “A:”.')) + '</p>' + (has ? btn('quiz-any', esc(T('q-any', 'Practise anyway')), 'st-btn') : btn('tab', esc(T('q-write', 'Write a question')), 'st-btn', 'notes')); }
    if (!c) return H + '<div class="st-card"><p class="st-score">' + esc(T('q-score', '{{r}} of {{n}} known', { r: quiz.right, n })) + '</p><p>' + esc(T('q-back', 'The ones you missed come back sooner.')) + '</p></div>' + btn('quiz-any', esc(T('q-again', 'Go again')), 'st-btn');
    return H + '<p class="st-hint">' + esc(T('q-n', 'Question {{i}} of {{n}}', { i: quiz.i + 1, n }) + (c.course ? ', ' + c.course : '')) + '</p><div class="st-card" aria-live="polite"><p class="st-q">' + esc(c.front) + '</p>' + (quiz.shown ? '<p class="st-a">' + esc(c.back) + '</p>' : '') + '</div>' +
      (quiz.shown ? '<div class="st-two">' + btn('grade', esc(T('q-no', 'Not yet')), 'st-btn', '0') + btn('grade', esc(T('q-yes', 'I knew it')), 'st-btn st-main', '1') + '</div>' : btn('show', esc(T('q-show', 'Show answer')), 'st-btn st-main st-wide'));
  }
  async function grade(knew) {
    if (busy) return; const c = quiz.d[quiz.i]; if (!c) return; busy = true;
    try { await a.lib.grade(c.id, knew); quiz.i++; quiz.shown = false; st.asked++; if (knew) { quiz.right++; st.right++; } if (st.tab === 'quiz') draw(); const f = $('[data-room="show"],[data-room="quiz-any"]'); if (f) f.focus({ preventScroll: true }); } catch (e) { failed(); }
    busy = false;
  }

  /* ---------- notes: the draft stays on this device until it is saved ---------- */
  const draftKey = () => 'note_' + (a.demo ? 'demo' : S.uid);
  function notes() {
    let d = {}; try { d = JSON.parse(keep(draftKey()) || '{}'); } catch (e) { /* a broken draft starts empty */ }
    const t = current(), cs = S.courses.list, c = d.course != null ? d.course : t && t.course || '';
    return '<h2>' + esc(T('n-h', 'Notes')) + '</h2><form class="st-note" data-form="note"><label for="stTitle">' + esc(T('n-title', 'Title')) + '</label><input id="stTitle" maxlength="200" autocomplete="off" value="' + esc(d.title || '') + '"><label for="stBody">' + esc(T('n-body', 'Your note')) + '</label><textarea id="stBody" maxlength="20000" placeholder="' + esc(T('n-ph', 'Key points, or a question for later:\nQ: What does a p-value measure?\nA: …')) + '">' + esc(d.body || '') + '</textarea>' +
      '<label for="stCourse">' + esc(T('n-course', 'Course')) + '</label><select id="stCourse"><option value="">' + esc(T('n-nocourse', 'No course')) + '</option>' + cs.map(x => '<option' + (x.label === c ? ' selected' : '') + '>' + esc(x.label) + '</option>').join('') + '</select><button class="st-btn st-main st-wide" type="submit">' + esc(T('n-save', 'Save to my library')) + '</button><p class="st-hint">' + esc(T('n-hint', 'Lines with Q: and A: turn into quiz questions.')) + '</p></form>';
  }
  const draft = () => { if ($('#stBody')) keep(draftKey(), JSON.stringify({ title: $('#stTitle').value, body: $('#stBody').value, course: $('#stCourse').value })); };
  async function saveNote() {
    const body = $('#stBody').value.trim(), title = $('#stTitle').value.trim() || body.split('\n')[0].replace(/^[QA]:\s*/i, '').slice(0, 80); if (!body && !title) { $('#stBody').focus(); return; } if (busy) return; busy = true;
    try { await a.lib.addNote({ title, body, course_label: $('#stCourse').value || null }, { from: 'room' }); st.notes++; keep(draftKey(), '{}'); quiz = null; if (st.tab === 'notes') draw(); said(T('n-saved', 'Saved to your library')); } catch (e) { failed(); }
    busy = false;
  }

  /* ---------- sound: made in the browser, starts only with a press ---------- */
  function sounds() {
    const row = (l, kind) => '<div class="st-chips">' + l.map(x => btn(kind, esc(x[1]), 'st-chip', x[0], ' aria-pressed="' + (kind === 'music' ? mix.music === x[0] : !!mix[x[0]]) + '"')).join('') + '</div>';
    return '<h2>' + esc(T('s-h', 'Sound')) + '</h2><h3>' + esc(T('s-music', 'Music')) + '</h3>' + row(MUSIC(), 'music') + '<h3>' + esc(T('s-around', 'Background')) + '</h3>' + row(AROUND(), 'around') + '<label class="st-vol" for="stVol">' + esc(T('volume', 'Volume')) + '</label><input id="stVol" type="range" min="0" max="100" value="' + Math.round(mix.vol * 100) + '"><p class="st-hint">' + esc(T('s-hint', 'Press again to turn a sound off.')) + '</p>';
  }
  const script = () => window.StudioSound ? Promise.resolve() : new Promise((ok, no) => { const e = document.createElement('script'); e.src = 'study-room/sound.js?v=1'; e.onload = ok; e.onerror = no; document.head.appendChild(e); });
  async function play() {
    const any = mix.music || mix.library || mix.city; if (!any) { quiet(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) { said(T('s-none', 'This browser cannot play sound here.')); return; }
    if (!sound) { const ctx = new C(); sound = { ctx, m: null }; if (ctx.state === 'suspended') ctx.resume(); try { await script(); } catch (e) { quiet(); said(T('s-none', 'This browser cannot play sound here.')); return; } if (!sound || sound.ctx !== ctx) return; sound.m = window.StudioSound(ctx); pump = setInterval(() => { if (sound && sound.ctx.state === 'running') sound.m.pump(sound.ctx.currentTime + 2.5); }, 700); }
    if (!sound.m) return; const m = sound.m; m.master(mix.vol); ['piano', 'lofi', 'ambient'].forEach(k => m.set(k, mix.music === k ? .8 : 0)); ['library', 'city'].forEach(k => m.set(k, mix[k] ? .5 : 0)); m.pump(sound.ctx.currentTime + 2.5);
  }
  function quiet() { clearInterval(pump); if (sound) sound.ctx.close(); sound = null; }
  function chime() { if (!sound || !sound.m) return; const c = sound.ctx, t = c.currentTime; [523.25, 783.99].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t + i * .25); g.gain.linearRampToValueAtTime(.18, t + i * .25 + .02); g.gain.exponentialRampToValueAtTime(.0001, t + i * .25 + 1.4); o.connect(g); g.connect(c.destination); o.start(t + i * .25); o.stop(t + i * .25 + 1.5); }); }

  /* ---------- the end of a session ---------- */
  function summary() {
    const m = Math.floor(spent() / 60), rows = [[a.mins(m) || '0 min', T('e-time', 'Focused')], [String(st.done.length), T('e-tasks', 'Tasks done')], [st.asked ? T('e-of', '{{r}} of {{n}}', { r: st.right, n: st.asked }) : '0', T('e-quiz', 'Quiz answers known')], [String(st.notes), T('e-notes', 'Notes saved')]], next = list()[0];
    return '<h2 tabindex="-1" id="stEnd">' + esc(T('e-h', 'Your session')) + '</h2><dl class="st-sum">' + rows.map(r => '<div><dt>' + esc(r[1]) + '</dt><dd>' + esc(r[0]) + '</dd></div>').join('') + '</dl>' + (next ? '<p class="st-hint">' + esc(T('e-next', 'Next on your list: {{t}}', { t: next.label })) + '</p>' : '') + '<div class="st-two">' + btn('stay', esc(T('e-stay', 'Keep studying')), 'st-btn') + btn('leave', esc(T('e-leave', 'Back to Today')), 'st-btn st-main') + '</div>';
  }

  // One sheet at a time floats above the menu; pressing its button again puts it away and leaves the picture free.
  function draw() {
    if (!box) return; const k = st.tab, p = $('#stPane'), s = $('.st-sheet'), was = s.dataset.tab;
    box.querySelectorAll('[data-room="tab"]').forEach(b => b.setAttribute('aria-expanded', String(!!k && b.dataset.id === k)));
    s.hidden = !k; s.dataset.tab = k; if (k) p.innerHTML = { tasks, files, quiz: quizView, notes, sound: sounds, room: roomView, time, end: summary }[k](); if (k && was !== k) { p.scrollTop = 0; s.classList.remove('in'); void s.offsetWidth; s.classList.add('in'); } now();
  }
  function refresh() { a.render(); draw(); }
  function said(t, back) { window.StudyToday.say(t, back); }
  function tab(k) { draft(); const from = st.tab; st.tab = k === from ? '' : k; draw(); if (!st.tab && from) { const b = box.querySelector('[data-room="tab"][data-id="' + from + '"]'); if (b) b.focus({ preventScroll: true }); } }

  function open(api, id) {
    if (box) return; a = api; S = a.S; st = fresh(id && list().some(t => String(t.id) === String(id)) ? String(id) : null); quiz = null; before = document.activeElement;
    box = document.createElement('div'); box.id = 'stRoom'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', T('studio', 'Study room'));
    const tool = (k, cls) => '<button type="button" class="' + cls + '" data-room="tab" data-id="' + k + '" aria-expanded="false" aria-controls="stSheet">';
    box.innerHTML = '<div class="st-pic"></div><div class="st-photo" hidden></div>' +
      '<div class="st-top">' + btn('exit', ic('left', 18) + '<span>' + esc(T('back', 'Back to Today')) + '</span>', 'st-pill', null, ' aria-label="' + esc(T('back', 'Back to Today')) + '"') + '<span></span>' + tool("room", "st-pill").replace(">", " aria-label=\"" + esc(T("room", "Room")) + "\">") + ic('room', 18) + '<span>' + esc(T('room', 'Room')) + '</span></button>' + btn('end', esc(T('finish', 'Finish session')), 'st-pill') + '</div>' +
      '<section class="st-sheet" id="stSheet" hidden aria-label="' + esc(T('panel', 'Study tools')) + '">' + btn('shut', ic('x', 18), 'st-x', null, ' aria-label="' + esc(T('close', 'Close')) + '"') + '<div id="stPane" tabindex="-1"></div></section>' +
      '<div class="st-dock"><div class="st-bar"><i></i></div>' + tool('time', 'st-time') + '<span id="stTime" role="timer">25:00</span><small id="stNow"></small></button><button type="button" id="stGo" data-room="go"></button><i class="st-gap"></i><nav aria-label="' + esc(T('tools', 'Study tools')) + '">' + TABS.map(k => tool(k, 'st-tool') + ic(k, 22) + '<span>' + esc(tabName(k)) + '</span></button>').join('') + '</nav></div><p id="stSay" class="st-sr" role="status"></p>';
    document.body.appendChild(box); document.documentElement.classList.add('st-open'); hide(true);
    box.addEventListener('click', click); box.addEventListener('submit', submit); box.addEventListener('input', input); 
    try { history.pushState({ strm: 1 }, ''); } catch (e) { /* Back then leaves the page */ }
    pinned = want = ''; picture(); draw(); clock(); tick = setInterval(clock, 250); $('#stGo').focus({ preventScroll: true });
    if (a.track) a.track('studyhq_room_open', {});
  }
  function hide(on) { Array.from(document.body.children).forEach(e => { if (e === box || e.id === 'tdToast' || /^(SCRIPT|STYLE|LINK)$/.test(e.tagName)) return; if (on && !e.inert) { e.inert = true; e.dataset.stInert = '1'; } else if (!on && e.dataset.stInert) { e.inert = false; delete e.dataset.stInert; } }); }
  function close() { // used by Back, by the menu links inside the room and by "Back to Today"
    if (!box) return; draft(); halt(); record(); quiet(); mix.music = ''; mix.library = mix.city = 0; clearInterval(tick);
    if (window.StudyReader && window.StudyReader.isOpen()) window.StudyReader.close();
    hide(false); box.remove(); box = null; document.documentElement.classList.remove('st-open'); if (before && before.isConnected) before.focus({ preventScroll: true }); else { const b = document.querySelector('[data-act="td-studio"]'); if (b) b.focus({ preventScroll: true }); }
  }
  function leave() { if ((history.state || {}).strm) history.back(); else close(); }

  function click(e) {
    const l = e.target.closest('a[href^="#/"]'); if (l) { close(); return; }
    const b = e.target.closest('[data-room]'); if (!b) return; const id = b.dataset.id;
    switch (b.dataset.room) {
      case 'exit': case 'leave': return leave();
      case 'go': st.over = ''; if (st.end) { halt(); } else go(); return clock();
      case 'len': st.over = ''; st.len = +id; setMode('focus'); clock(); draw(); return;
      case 'break': st.over = ''; if (st.mode === 'focus') { halt(); record(); setMode('break'); go(); } else setMode('focus'); clock(); draw(); return;
      case 'view': pinned = id; return picture();
      case 'who': keep('who', id); return picture();
      case 'shut': return tab(st.tab);
      case 'tab': return tab(id);
      case 'pick': st.task = st.task === id ? null : id; quiz = null; draw(); { const n = box.querySelector('[data-room="pick"][data-id="' + CSS.escape(id) + '"]'); if (n) n.focus({ preventScroll: true }); } return;
      case 'done': return finish(id);
      case 'all': st.all = !st.all; return draw();
      case 'file': return file(id);
      case 'photo-x': return photo('');
      case 'show': quiz.shown = true; draw(); return $('[data-room="grade"][data-id="1"]').focus({ preventScroll: true });
      case 'grade': return grade(id === '1');
      case 'quiz-any': quiz = { d: deck(true), i: 0, right: 0, shown: false }; return draw();
      case 'music': mix.music = mix.music === id ? '' : id; box.querySelectorAll('[data-room="music"]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.id === mix.music))); return play();
      case 'around': mix[id] = mix[id] ? 0 : 1; b.setAttribute('aria-pressed', String(!!mix[id])); return play();
      case 'end': draft(); halt(); record(); st.tab = 'end'; draw(); clock(); return $('#stEnd').focus();
      case 'stay': return tab('end');
    }
  }
  async function submit(e) {
    e.preventDefault(); if (e.target.dataset.form === 'note') return saveNote();
    const i = $('#stTask'), title = i.value.trim(); if (!title) { i.focus(); return; } if (busy) return; busy = true;
    try { const x = await a.addItem({ kind: 'task', title, planned_for: a.H.iso(new Date()) }); if (x && x.id != null) st.task = String(x.id); st.all = false; refresh(); $('#stTask').focus(); } catch (x) { failed(); }
    busy = false;
  }
  function input(e) { if (e.target.id === 'stVol') { mix.vol = e.target.value / 100; if (sound && sound.m) sound.m.master(mix.vol); } else if (e.target.closest('.st-note')) draft(); }
  document.addEventListener('keydown', e => {
    if (!box || window.StudyReader && window.StudyReader.isOpen()) return;
    if (e.key === 'Escape') { e.preventDefault(); if (!$('.st-photo').hidden) photo(''); else if (st.tab) tab(st.tab); else leave(); }
    else if (e.key === 'Tab' && window.StudyReader) window.StudyReader.trap(e, box);
  });
  addEventListener('popstate', e => { if (box && !(e.state || {}).strm && !(e.state || {}).sl) close(); });
  addEventListener('pagehide', () => { if (box) { draft(); record(); } });
  return { open, close, isOpen: () => !!box, light };
})();
