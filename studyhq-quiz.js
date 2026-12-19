/* Study Campus: Quiz me (approved design "Open book", Sarmad, 19 Dec 2026).
 *
 * The student's own files and notes stand as books on a shelf. Pick some, set the quiz, answer on the white
 * pages of an open book, and see the passage and page each answer came from.
 *
 * Questions come from studyhq-quiz-logic.js: fixed rules, no AI, no service. A PDF is read once in this browser
 * and the result is kept on this device (IndexedDB). Answers are saved like every other Quiz me answer
 * (study_card_states, study_activity). Books are drawn with CSS 3D, so there is no 3D engine to download.
 * The page lives in a shadow root: its styles and the site's styles cannot touch each other. */
(function (root) {
  'use strict';
  var L = root.StudyQuizLogic, api, S, H, host = null, page = null;
  var MAXPAGES = 1200, OWN = {};                       // OWN: what is known about each book: { s: wait|read|ok|bad, go, d, why }
  var st = { s: 'setup', c: null, sel: null, off: {}, n: 8, want: 8, types: ['choice', 'tf', 'blank', 'card'], level: 'Standard', focus: 'all', time: 0, exam: false, pre: 'mixed', view: 'shelf', pop: null, quiz: [], i: 0, ans: [], peek: false, end: 0 };
  var res = [], courses = [], made = {}, opened = false, queue = [], busy = null, turning = 0, clk = 0;
  var calm = matchMedia('(prefers-reduced-motion:reduce)');
  function $(s, e) { return (e || page).querySelector(s); }
  function $$(s, e) { return Array.prototype.slice.call((e || page).querySelectorAll(s)); }
  function E(s) { return api.esc(s == null ? '' : s); }
  function T(s, v) { return api.T('quiz.' + s.toLowerCase().replace(/\{\{\w+\}\}/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 48), s, v); }
  function small() { return innerWidth <= 700; }
  function narrow() { return innerWidth <= 1000; }
  function bookH() { return small() ? 190 : innerHeight < 800 ? 206 : innerWidth < 1500 ? 250 : 280; }
  function svg(p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + p + '"/></svg>'; }
  var CK = '<span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>', PLUS = 'M12 5v14M5 12h14';
  function TY() { return { choice: [T('Multiple choice'), T('Pick one of four')], tf: [T('True or false'), T('Judge a statement')], blank: [T('Fill in the blank'), T('Type the missing word')], card: [T('Flashcards'), T('Recall, then check yourself')] }; }
  function qs(n) { return n === 1 ? T('1 question') : T('{{n}} questions', { n: n }); }
  function today() { return H.iso(new Date()); }

  /* ---------------------------------------------------------------- what there is to quiz from */
  function gather() {
    var all = root.StudyLibrary.items(api), out = [], notes = {}, skipped = 0;
    all.forEach(function (it) {
      if (it.kind === 'note') { (notes[it.ck] = notes[it.ck] || { course: it.course, list: [] }).list.push(it); return; }
      if (!it.file || it.mime !== 'application/pdf') { skipped++; return; }
      out.push({ id: it.key, it: it, title: it.title, type: it.type, ck: it.ck, course: it.course, file: it.file, pages: it.pages });
    });
    Object.keys(notes).forEach(function (ck) {
      var N = notes[ck], list = N.list.filter(function (n) { return n.body || n.cards.length; }); if (!list.length) return;
      var sig = list.map(function (n) { return n.key + n.body.length + n.title; }).join('|'), id = 'notes:' + (ck || '-'), o = OWN[id];
      if (!o || o.sig !== sig) { OWN[id] = { s: 'ok', sig: sig, d: L.digestNotes(list.map(function (n) { return { title: n.title, body: n.body }; })) }; made = {}; }
      var cards = []; list.forEach(function (n, i) { n.cards.forEach(function (c) { cards.push(Object.assign({ part: i, title: n.title }, c)); }); });
      out.push({ id: id, notes: list, title: N.course ? T('{{c}} notes', { c: N.course }) : T('My notes'), type: 'notes', ck: ck, course: N.course, pages: 0, cards: cards });
    });
    res = out; res.skipped = skipped;
    courses = S.courses.list.map(function (c) { return { key: c.key, label: c.label }; });
    if (out.some(function (r) { return !r.ck; })) courses.push({ key: '', label: T('No course') });
    out.forEach(function (r) { if (r.ck && !courses.some(function (c) { return c.key === r.ck; })) courses.push({ key: r.ck, label: r.course }); });
    if (st.c === null || !courses.some(function (c) { return c.key === st.c; })) { var last = api.lib.recall('quizcourse'), w = courses.filter(function (c) { return c.key === last && of(c.key).length; })[0] || courses.filter(function (c) { return of(c.key).length; })[0] || courses[0]; st.c = w ? w.key : ''; }
    if (st.sel) st.sel = st.sel.filter(byId);
    if (!st.sel || (!st.sel.length && !opened)) st.sel = first(st.c);
    plan();
  }
  function of(ck) { return res.filter(function (r) { return r.ck === ck; }); }
  function byId(id) { return res.filter(function (r) { return r.id === id; })[0]; }
  function info(r) { return OWN[r.id] || { s: 'wait' }; }
  function usable(r) { var o = info(r); return o.s !== 'bad' && !(o.s === 'ok' && !can(r)); }
  function shelfList() { return of(st.c).sort(function (a, b) { return usable(b) - usable(a); }); }
  function first(ck) { return of(ck).filter(usable).slice(0, 4).map(function (r) { return r.id; }); }
  function courseName(k) { var c = courses.filter(function (x) { return x.key === k; })[0]; return c ? c.label : ''; }

  /* ---------------------------------------------------------------- reading the files, one at a time */
  var DB = null;
  function db() { return DB || (DB = new Promise(function (ok, no) { var r = indexedDB.open('studyhq-quiz', 1); r.onupgradeneeded = function () { r.result.createObjectStore('books'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; })); }
  function store(mode, fn) { return db().then(function (d) { return new Promise(function (ok, no) { var t = d.transaction('books', mode), q = fn(t.objectStore('books')); t.oncomplete = function () { ok(q && q.result); }; t.onerror = t.onabort = function () { no(t.error); }; }); }); }
  function cacheKey(r) { return S.uid + '|' + r.file.id; }
  // What this device already knows. Records of deleted files, of older rules and of another account are removed.
  async function recall() {
    if (S.uid) try {
      var keys = await store('readonly', function (o) { return o.getAllKeys(); }), vals = await store('readonly', function (o) { return o.getAll(); }), gone = [];
      keys.forEach(function (k, i) { var r = res.filter(function (x) { return x.file && cacheKey(x) === k; })[0]; if (!r || !vals[i] || vals[i].v !== L.VERSION) { gone.push(k); return; } OWN[r.id] = judge(vals[i]); });
      if (gone.length) await store('readwrite', function (o) { gone.forEach(function (k) { o.delete(k); }); });
    } catch (e) { /* private window or storage off: the files are read again */ }
    made = {};
  }
  function judge(d) { return d.chars < Math.max(200, d.read * 20) ? { s: 'bad', why: 'scan', d: d } : !d.english ? { s: 'bad', why: 'lang', d: d } : { s: 'ok', d: d }; }
  function plan() {
    queue = res.filter(function (r) { return r.file && info(r).s === 'wait'; }).sort(function (a, b) { return (b.ck === st.c) - (a.ck === st.c) || (st.sel.indexOf(b.id) >= 0) - (st.sel.indexOf(a.id) >= 0); });
  }
  var worker = null, jobs = {}, jobNo = 0;
  function count(pages, total) {
    return new Promise(function (ok, no) {
      if (worker === null) { try { worker = new Worker(new URL('studyhq-quiz-logic.js?v=1', document.baseURI)); worker.onmessage = function (e) { var j = jobs[e.data.id]; delete jobs[e.data.id]; if (j) e.data.error ? j[1](new Error(e.data.error)) : j[0](e.data.d); }; worker.onerror = function () { var all = jobs; jobs = {}; worker = false; Object.keys(all).forEach(function (k) { all[k][2](); }); }; } catch (e) { worker = false; } }
      function here() { try { ok(L.digest(pages, total)); } catch (e) { no(e); } }
      if (!worker) return here();
      jobs[++jobNo] = [ok, no, here]; worker.postMessage({ id: jobNo, pages: pages, total: total });
    });
  }
  async function pump() {
    if (busy || !opened || !host || !host.isConnected || (navigator.connection && navigator.connection.saveData && !st.force)) return;
    var r = queue.shift(); if (!r) return; busy = r; var doc = null, o = OWN[r.id] = { s: 'read', go: 0 }; tick(r);
    try {
      var lib = await root.StudyPdf.load(), bytes = await api.lib.bytes(r.file); if (!bytes) throw new Error('no file');
      doc = await lib.getDocument({ data: new Uint8Array(bytes), enableXfa: false, isEvalSupported: false }).promise;
      var n = Math.min(doc.numPages, MAXPAGES), pages = [], at = 0;
      for (var p = 1; p <= n; p++) {
        if (!byId(r.id)) throw new Error('gone');
        var pg = await doc.getPage(p), tc = await pg.getTextContent(); pg.cleanup();
        pages.push({ n: p, items: tc.items.filter(function (i) { return i.str !== undefined; }).map(function (i) { return { s: i.str, x: i.transform[4], y: i.transform[5], h: Math.round(Math.hypot(i.transform[2], i.transform[3]) * 10) / 10, w: i.width, f: i.fontName }; }) });
        o.go = p / n; if (Date.now() - at > 300) { at = Date.now(); tick(r); }
      }
      var d = await count(pages, doc.numPages); OWN[r.id] = judge(d);
      if (S.uid) store('readwrite', function (x) { x.put(d, cacheKey(r)); }).catch(function () { /* read again next time */ });
      if (r.file.pages !== doc.numPages) api.lib.setPages(r.file, doc.numPages).then(function () { r.pages = r.file.pages; tick(r); }, function () { /* only the page count */ });
    } catch (e) { OWN[r.id] = { s: 'bad', why: e && e.name === 'PasswordException' ? 'lock' : e && e.name === 'InvalidPDFException' ? 'broken' : 'net' }; }
    try { if (doc) doc.loadingTask.destroy(); } catch (e) { /* closed */ }
    busy = null; made = {}; st.sel = st.sel.filter(function (id) { var x = byId(id); return x && usable(x); }); tick(r, true); pump();
  }
  function whyBad(r) { var w = info(r).why; return w === 'scan' ? T('No readable text. It may be a scan.') : w === 'lang' ? T('Not in English. Quiz me reads English for now.') : w === 'lock' ? T('Locked with a password.') : w === 'broken' ? T('This file is damaged.') : T('Could not be read.'); }

  /* ---------------------------------------------------------------- questions */
  // All questions of one course, built together so wrong answers can come from a neighbouring book.
  function bank(ck) {
    var k = ck + '|' + st.level; if (made[k]) return made[k];
    var src = of(ck).filter(function (r) { return info(r).s === 'ok'; }).map(function (r) { return { id: r.id, facts: info(r).d.facts, cards: r.cards }; });
    return (made[k] = src.length ? L.build(src, { level: st.level, seed: 7 }) : []);
  }
  function kept() { return api.lib.recall('quizbad') || []; }
  function bad(q) { var r = byId(q.src), l = r && r.it && (r.it.row.library || {}).qbad; return kept().indexOf(q.id) >= 0 || (Array.isArray(l) && l.indexOf(q.id.slice(q.src.length + 1)) >= 0); }
  function can(r) { var k = 'n|' + r.id; if (made[k] === undefined) { var f = {}; bank(r.ck).forEach(function (q) { if (q.src === r.id) f[q.fact] = 1; }); made[k] = Object.keys(f).length; } return made[k]; }
  function state(q) { return S.cardStates[q.card || q.id]; }
  function missed(q) { var s = state(q); return !!s && s.box <= 1 && (s.right || 0) < (s.reviews || 0); }
  function due(q) { var s = state(q); return !!s && s.due <= today(); }
  function partOf(q) { var d = info(byId(q.src)).d; return d && d.parts[q.part] || ''; }
  function topic(q) { return partOf(q) || byId(q.src).title; }
  function pool(focus) {
    var f = focus || st.focus, out = [];
    uniq(st.sel.map(function (id) { return byId(id); }).filter(Boolean).map(function (r) { return r.ck; })).forEach(function (ck) { out = out.concat(bank(ck)); });
    return out.filter(function (q) { return st.sel.indexOf(q.src) >= 0 && st.types.indexOf(q.type) >= 0 && (st.off[q.src] || []).indexOf(q.part) < 0 && (f === 'all' || (f === 'missed' ? missed(q) : !state(q))) && !bad(q); });
  }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function ready(focus) { return uniq(pool(focus).map(function (q) { return q.fact; })).length; }
  function choose(list, n) { var seen = {}, weak = {}; list.forEach(function (q) { var s = state(q); if (s) seen[q.id] = Math.min(3, s.reviews || 1); if (missed(q)) weak[q.id] = 4; }); return L.pick(list, n, { seed: Date.now() % 1e9, seen: seen, weak: weak }); }
  var save = Promise.resolve(), told = 0;
  function record(q, right) { // one answer a day moves a question; repeating a missed one straight away does not
    var s = state(q); if (right && s && s.last === today()) return;
    save = save.then(function () { return api.lib.grade(q.card || q.id, right); }).catch(function () { if (!told) { told = 1; api.toast(T('Your answers could not be saved. Check your connection.')); } });
  }

  /* ---------------------------------------------------------------- books */
  function look(r) {
    if (r.look) return r.look;
    if (r.notes) { var c = r.ck ? api.colorOf(r.ck) : '#0F2460', t = r.notes.slice(0, 7).map(function (n, i) { return '<text x="26" y="' + (176 + i * 34) + '" font-family="Source Sans 3" font-weight="600" font-size="17" fill="#33486A">' + E(n.title.length > 27 ? n.title.slice(0, 26) + '…' : n.title) + '</text><path d="M26 ' + (184 + i * 34) + 'H276" stroke="#BFD6EA"/>'; }).join('');
      var svgN = '<svg viewBox="0 0 306 450" preserveAspectRatio="none" aria-hidden="true"><rect width="306" height="450" fill="#FFFEFA"/><rect width="306" height="118" fill="' + c + '"/><text x="26" y="62" font-family="Source Serif 4" font-weight="600" font-size="30" fill="#fff">' + E((r.course || T('My')).slice(0, 16)) + '</text><text x="26" y="94" font-family="Source Serif 4" font-weight="600" font-size="24" fill="#fff">' + E(T('Notes')) + '</text>' + t + '</svg>';
      return (r.look = { w: 306, svg: svgN, c: c, ink: '#fff', ac: '#fff' }); }
    return (r.look = root.StudyLibrary.draw(r.it));
  }
  function size(r, Hh) {
    var l = look(r), thick = r.type === 'book' || r.type === 'thesis', k = r.type === 'book' ? .9 + ((r.title.length * 7) % 11) / 100 : { thesis: .98, article: .92, notes: .9, slide: .76 }[r.type] || .9, h = Math.round(Hh * k);
    return { h: h, w: Math.round(h * l.w / 450), t: thick ? Math.round((26 + Math.min(r.pages || 220, 700) / 18) * Hh / 300) : r.type === 'notes' ? 11 : 6, thin: !thick };
  }
  function book(r, Hh, mirror) {
    var z = size(r, Hh), l = look(r), h = z.h, w = z.w, t = z.t, thin = z.thin, B = thin ? 1.5 : Math.min(13, t * .3), N = thin ? 1 : 13, P = [], seg = [], Sx = 0, i;
    for (i = 0; i <= N; i++) { var a = -Math.PI / 2 + Math.PI * i / N; P.push(thin ? [0, (i - .5) * t] : [-Math.cos(a) * B, Math.sin(a) * t / 2]); }
    for (i = 0; i < N; i++) { var dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], len = Math.hypot(dx, dz); seg.push({ L: len, o: Sx, x: (P[i][0] + P[i + 1][0]) / 2, z: (P[i][1] + P[i + 1][1]) / 2, a: Math.atan2(-dz, dx) }); Sx += len; }
    var name = r.title.length > 46 ? r.title.slice(0, 45) + '…' : r.title, fs = Math.min(Sx * (thin ? .62 : .44), 18, (h * .8) / (name.length * .56));
    var strips = seg.map(function (s, i) {
      var u = (i + .5) / N, dark = Math.max(0, .42 - u * .62) + Math.max(0, u - .82) * .6, li = Math.max(0, .3 - Math.abs(u - .62) * 1.1);
      var g = thin ? 'none' : 'linear-gradient(rgba(255,255,255,' + li.toFixed(3) + '),rgba(255,255,255,' + (li * .5).toFixed(3) + ')),linear-gradient(rgba(0,0,0,' + dark.toFixed(3) + '),rgba(0,0,0,' + dark.toFixed(3) + '))';
      return '<div class="st" style="left:' + (-(s.L + 1.8) / 2) + 'px;width:' + (s.L + 1.8) + 'px;--l:' + g + ';transform:translate3d(' + (-w / 2 + s.x).toFixed(2) + 'px,0,' + s.z.toFixed(2) + 'px) rotateY(' + (s.a * 180 / Math.PI).toFixed(2) + 'deg)"><div style="left:' + (.9 - s.o) + 'px;width:' + Sx + 'px">' + (Sx > 9 ? '<b>' + E(name) + '</b>' : '') + '</div></div>';
    }).join('');
    return '<div class="bk ' + (thin ? 'thin' : '') + '" data-book="' + E(r.id) + '" style="--w:' + w + 'px;--h:' + h + 'px;--t:' + t + 'px;--b:' + B + 'px;--c:' + l.c + ';--k:' + l.ink + ';--a:' + l.ac + ';--fs:' + fs.toFixed(1) + 'px">' + (mirror ? '' : '<div class="gs"></div>') +
      (thin ? '' : '<div class="bd" style="transform:translate3d(' + (-w / 2 + 1) + 'px,0,0) rotateY(-90deg)"></div>') + '<div class="fr">' + l.svg + '</div>' + strips + (mirror ? '' : '<div class="pg"></div><div class="tp"></div><div class="rb"></div>') + '</div>';
  }

  /* ---------------------------------------------------------------- set up */
  var PRE = { mixed: ['Mixed practice', 'M4 7h4l8 10h4M4 17h4l2-2.5M14 9.5L16 7h4M18 5l2 2-2 2M18 15l2 2-2 2'], quick: ['Quick check', 'M13 3L5 14h6l-1 7 8-11h-6z'], missed: ['What I missed', 'M4 12a8 8 0 1 0 3-6.2M4 4v4h4M12 8v4l3 2'], exam: ['Exam practice', 'M12 8v5l3 2M12 4a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 2h6'] };
  function preset(k) { st.pre = k; st.types = ['choice', 'tf', 'blank', 'card']; st.exam = k === 'exam'; if (st.exam) st.types = ['choice', 'tf', 'blank']; st.focus = k === 'missed' ? 'missed' : 'all'; st.want = k === 'quick' ? 5 : k === 'exam' ? 20 : 8; st.time = k === 'exam' ? 20 : 0; }
  function clampN() { var m = ready(); st.n = Math.max(Math.min(4, m), Math.min(st.want, m, 40)); }
  function tabs() {
    if (courses.length < 2) return '';
    return '<div class="rail crail"><div class="crs" role="group" aria-label="' + E(T('Your courses')) + '">' + courses.map(function (c) {
      var l = of(c.key), x = S.exams.map(function (e) { return { k: e.course_key || H.courseKey(e.course_code || e.title), n: api.daysUntil(H.parseDay(e.exam_date)) }; }).filter(function (e) { return e.k === c.key && e.n >= 0; }).sort(function (a, b) { return a.n - b.n; })[0];
      return '<button type="button" data-c="' + E(c.key) + '" aria-pressed="' + (c.key === st.c) + '"><b>' + E(c.label) + '</b><i aria-hidden="true">' + l.slice(0, 9).map(function (r) { var k = look(r), th = r.type === 'book' || r.type === 'thesis'; return '<u style="width:' + (th ? 8 : 4) + 'px;height:' + (28 + (r.title.length * 7) % 11) + 'px;background:' + (th || r.notes ? k.c : k.ac) + '"></u>'; }).join('') + '</i><span>' + E(l.length === 1 ? T('1 item') : l.length ? T('{{n}} items', { n: l.length }) : T('Nothing here yet')) + '</span><em>' + E(x ? x.n === 0 ? T('Exam today') : x.n === 1 ? T('Exam tomorrow') : T('Exam in {{n}} days', { n: x.n }) : T('No exam date')) + '</em></button>';
    }).join('') + '</div>' + arrows() + '</div>';
  }
  function arrows() { return '<button type="button" class="ar pv" data-go-by="-1" aria-label="' + E(T('Scroll left')) + '" hidden>' + svg('M15 5l-7 7 7 7') + '</button><button type="button" class="ar nx" data-go-by="1" aria-label="' + E(T('Scroll right')) + '" hidden>' + svg('M9 5l7 7-7 7') + '</button>'; }
  function allOn(l) { l = l.filter(usable); return l.length && l.every(function (r) { return st.sel.indexOf(r.id) >= 0; }); }
  function tools() { var l = shelfList(); return '<div class="tools"><output class="cnt" aria-live="off"></output>' + (l.length > 1 ? '<button type="button" data-all>' + E(allOn(l) ? T('Clear all') : T('Select all')) + '</button>' : '') + (l.length ? '<button type="button" data-view="' + (st.view === 'shelf' ? 'list' : 'shelf') + '">' + E(st.view === 'shelf' ? T('List') : T('Shelf')) + '</button>' : '') + '</div>'; }
  function shelf() {
    var rs = shelfList(), Hh = bookH(), up = small() ? 74 : 56;
    return '<div class="shelf now rail" style="--fy:' + (Hh + up) + 'px;--sh2:' + (Hh + up + 150) + 'px">' + tools() + '<div class="scr"><div class="row">' + rs.map(function (r) { return '<div class="sl" data-slot="' + E(r.id) + '"><div class="cap"></div></div>'; }).join('') +
      '<button type="button" class="addb" data-add style="height:' + Math.round(Hh * .74) + 'px">' + svg(PLUS) + E(T('Add a PDF')) + '</button></div></div>' + arrows() + (rs.length ? '' : '<div class="empty"><h3>' + E(T('No books here yet')) + '</h3><p>' + E(T('Add a lecture PDF, a chapter or your notes. Questions are made from what you add.')) + '</p></div>') + '</div>';
  }
  function partsLabel(r) { var d = info(r).d, n = d ? d.parts.length : 0, off = (st.off[r.id] || []).length; return n < 2 ? '' : off ? T('{{a}} of {{n}} chapters', { a: n - off, n: n }) : r.notes ? T('All {{n}} notes', { n: n }) : T('All {{n}} chapters', { n: n }); }
  function sub(r) { // the line under a title
    var o = info(r); if (o.s === 'bad') return '<small class="warn">' + E(whyBad(r)) + '</small>' + (o.why === 'net' ? '<button type="button" class="lnk" data-retry="' + E(r.id) + '">' + E(T('Try again')) + '</button>' : '');
    if (o.s === 'read') return '<small>' + E(T('Reading, {{n}}%', { n: Math.round(o.go * 100) })) + '</small><progress max="100" value="' + Math.round(o.go * 100) + '" aria-label="' + E(T('Reading the file')) + '"></progress>';
    if (o.s === 'wait') return navigator.connection && navigator.connection.saveData && !st.force ? '<button type="button" class="lnk" data-force>' + E(T('Read this file')) + '</button>' : '<small>' + E(T('Waiting to be read')) + '</small>';
    var n = can(r); if (!n) return '<small class="warn">' + E(T('No clear terms or definitions found.')) + '</small>';
    return '<small>' + E(T('{{q}} ready', { q: qs(n) })) + '</small>' + (st.sel.indexOf(r.id) >= 0 && partsLabel(r) ? '<button type="button" class="lnk" data-chap="' + E(r.id) + '">' + E(partsLabel(r)) + '</button>' : '<small>' + E(length(r)) + '</small>');
  }
  function length(r) { var d = info(r).d; return r.notes ? (r.notes.length === 1 ? T('1 note') : T('{{n}} notes', { n: r.notes.length })) : d && d.total > d.read ? T('First {{a}} of {{n}} pages', { a: d.read, n: d.total }) : (r.pages || (d && d.total)) ? T('{{n}} pages', { n: r.pages || d.total }) : ''; }
  function list() {
    return '<div class="lst">' + tools() + shelfList().map(function (r) { var on = st.sel.indexOf(r.id) >= 0; return '<div><button type="button" class="it" data-res="' + E(r.id) + '" aria-pressed="' + on + '"' + (usable(r) ? '' : ' disabled') + '>' + CK + '<span class="sw" style="background:' + (r.type === 'book' || r.type === 'thesis' || r.notes ? look(r).c : look(r).ac) + '"></span><span>' + E(r.title) + '</span></button><span class="hm">' + E(length(r)) + '</span><span class="sb" data-sub="' + E(r.id) + '">' + sub(r) + '</span></div>'; }).join('') + '<button type="button" class="btn" data-add>' + E(T('Add a PDF')) + '</button></div>';
  }
  // Where each book stands. Runs on every change; the browser animates the difference.
  var slots = [];
  function place() {
    var row = $('.shelf .row'); if (!row || st.s !== 'setup') return;
    var rs = shelfList(), Hh = bookH(), W = $('.shelf .scr').clientWidth, capMin = small() ? 132 : 156, rad = Math.PI / 180, aw = 108;
    slots = rs.map(function (r) { var z = size(r, Hh), on = st.sel.indexOf(r.id) >= 0, y = on ? 27 : z.thin ? 52 : 62; return { r: r, on: on, y: y, w: Math.max(capMin, z.w * Math.cos(y * rad) + z.t * Math.sin(y * rad) + 26) }; });
    var tot = slots.reduce(function (a, s) { return a + s.w; }, 0) + aw + 44, g = Math.max(0, Math.min(34, (W - tot) / (slots.length + 1))), full = Math.max(W, tot + g * slots.length), x = (full - (tot - 44 + g * slots.length)) / 2; row.style.width = full + 'px';
    var els = {}; $$('.sl', row).forEach(function (e) { els[e.dataset.slot] = e; });
    slots.forEach(function (s) {
      s.x = x + s.w / 2; x += s.w + g; var e = s.e = els[s.r.id]; if (!e) return;
      e.style.transform = 'translateX(' + s.x.toFixed(1) + 'px)'; e.style.setProperty('--ry', s.y + 'deg'); e.style.setProperty('--z', s.on ? '26px' : '-24px'); e.classList.toggle('sel', s.on); e.classList.toggle('off', !usable(s.r));
      var c = $('.cap', e), foc = page.parentNode.activeElement, had = foc && c.contains(foc) && foc.dataset.res; c.style.width = s.w - 8 + 'px';
      c.innerHTML = '<button type="button" data-res="' + E(s.r.id) + '" aria-pressed="' + s.on + '" title="' + E(s.r.title) + '"' + (usable(s.r) ? '' : ' disabled') + '>' + CK + '<span>' + E(s.r.title) + '</span></button><div data-sub="' + E(s.r.id) + '">' + sub(s.r) + '</div>'; if (had) c.firstChild.focus({ preventScroll: true });
    });
    var a = $('.addb', row); a.style.transform = 'translateX(' + x.toFixed(1) + 'px)'; a.style.width = aw + 'px'; near(); edges($('.shelf'));
  }
  // Only books on or near the screen exist as 3D objects, so a shelf of a hundred scrolls like a shelf of five.
  function near() {
    var s = $('.shelf .scr'); if (!s) return; var a = s.scrollLeft - s.clientWidth * .9, b = s.scrollLeft + s.clientWidth * 1.9, Hh = bookH();
    slots.forEach(function (o) {
      if (!o.e) return; var want = o.x > a && o.x < b, has = o.e.firstChild.className === 'scn';
      if (want && !has) { o.e.insertAdjacentHTML('afterbegin', '<div class="scn" aria-hidden="true">' + book(o.r, Hh) + '</div><div class="mir" aria-hidden="true"><div>' + book(o.r, Hh, 1) + '</div></div>'); if (o.r.it) root.StudyLibrary.picture(o.r.it, function () { o.r.look = null; var n = look(o.r).svg; $$('.bk .fr', o.e).forEach(function (f) { f.innerHTML = n; }); }); }
      else if (!want && has) { o.e.firstChild.remove(); o.e.firstChild.remove(); }
    });
  }
  function edges(rail) { // arrows and fades show only where there is more
    var s = rail && $('.scr,.crs', rail); if (!s) return; var max = s.scrollWidth - s.clientWidth, l = s.scrollLeft > 6, r = s.scrollLeft < max - 6;
    $('.ar.pv', rail).hidden = !l; $('.ar.nx', rail).hidden = !r; rail.classList.toggle('ml', l); rail.classList.toggle('mr', r);
    var c = $('.cnt', rail); if (!c || !slots.length) return; if (max < 8) { c.textContent = ''; return; }
    var v = slots.map(function (o, i) { return o.x > s.scrollLeft + 10 && o.x < s.scrollLeft + s.clientWidth - 10 ? i + 1 : 0; }).filter(Boolean); if (v.length) c.textContent = v.length === 1 ? T('{{a}} of {{n}}', { a: v[0], n: slots.length }) : T('{{a}} to {{b}} of {{n}}', { a: v[0], b: v[v.length - 1], n: slots.length });
  }
  function goBy(rail, d) { var s = $('.scr,.crs', rail); s.scrollBy({ left: d * s.clientWidth * .8, behavior: calm.matches ? 'auto' : 'smooth' }); }
  var drag = null;
  function wireRail(rail) {
    var s = rail && $('.scr,.crs', rail); if (!s) return; var f = 0;
    s.addEventListener('scroll', function () { if (f) return; f = requestAnimationFrame(function () { f = 0; if (!s.isConnected) return; if (s.classList.contains('scr')) near(); edges(rail); }); }, { passive: true });
    s.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse' || e.button || s.scrollWidth <= s.clientWidth + 8) return; drag = { s: s, x: e.clientX, l: s.scrollLeft, v: 0, t: e.timeStamp, p: e.clientX, on: false }; });
    edges(rail);
  }
  function moveDrag(e) { if (!drag) return; var dx = e.clientX - drag.x; if (!drag.on && Math.abs(dx) < 7) return; if (!drag.on) { drag.on = true; drag.s.classList.add('drag'); } var dt = Math.max(1, e.timeStamp - drag.t); drag.v = .7 * drag.v + .3 * ((drag.p - e.clientX) / dt); drag.p = e.clientX; drag.t = e.timeStamp; drag.s.scrollLeft = drag.l - dx; }
  var justDragged = 0;
  function endDrag() { if (!drag) return; var d = drag; drag = null; if (!d.on) return; justDragged = Date.now(); d.s.classList.remove('drag'); if (calm.matches) return; var v = d.v * 16; (function glide() { if (Math.abs(v) < .4 || drag || !d.s.isConnected) return; d.s.scrollLeft += v; v *= .94; requestAnimationFrame(glide); })(); }

  function ok() { return st.sel.length && st.types.length && ready() > 0; }
  function mins() { return Math.max(1, Math.round(st.n * .75)); }
  function segs() {
    var cs = uniq(st.sel.map(function (id) { return byId(id).ck; })), ty = TY(), parts = 0, on = 0; st.sel.forEach(function (id) { var d = info(byId(id)).d, n = d ? d.parts.length : 0; parts += n; on += n - (st.off[id] || []).length; });
    return [['res', T('From'), !st.sel.length ? T('Nothing chosen') : (st.sel.length === 1 ? T('1 item') : T('{{n}} items', { n: st.sel.length })) + (cs.length > 1 ? ', ' + T('{{n}} courses', { n: cs.length }) : '') + (on < parts ? ', ' + T('{{a}} of {{n}} chapters', { a: on, n: parts }) : '')],
      ['num', T('Questions'), st.n + (st.time ? ', ' + T('{{n}} min', { n: st.time }) : '')], ['foc', T('Focus'), { all: T('Everything'), missed: T('What I missed'), fresh: T('Not seen yet') }[st.focus]],
      ['typ', T('Types and level'), (st.types.length === 4 ? T('All') : st.types.length === 1 ? ty[st.types[0]][0] : T('{{n}} types', { n: st.types.length })) + ', ' + T(st.level).toLowerCase()]];
  }
  function opt(role, attr, on, label, note, dis) { return '<button type="button" class="opt" role="' + role + '" ' + attr + ' aria-checked="' + on + '"' + (dis ? ' disabled' : '') + '>' + (role === 'radio' ? '<span class="ck rd"></span>' : CK) + '<span>' + E(label) + (note ? '<small>' + E(note) + '</small>' : '') + '</span></button>'; }
  function pop(k) {
    if (k === 'res') return '<h3>' + E(T('Chosen books and chapters')) + '</h3>' + (st.sel.map(function (id) { var r = byId(id), d = info(r).d; return '<div class="pk"><b>' + E(r.title) + '</b><button type="button" class="lnk" data-res="' + E(id) + '">' + E(T('Remove')) + '</button></div>' + (d && d.parts.length > 1 ? d.parts.map(function (c, i) { return opt('checkbox', 'data-part="' + E(id) + '" data-ix="' + i + '"', (st.off[id] || []).indexOf(i) < 0, c); }).join('') : '<p class="fine">' + E(info(r).s === 'ok' ? T('The whole text is used.') : T('Chapters show when the file has been read.')) + '</p>'); }).join('') || '<p>' + E(T('Pick a book on the shelf first.')) + '</p>');
    if (k === 'num') return '<h3>' + E(T('How many questions')) + '</h3><div class="rng"><button type="button" data-n="-1" aria-label="' + E(T('Fewer')) + '">−</button><output>' + st.n + '</output><button type="button" data-n="1" aria-label="' + E(T('More')) + '">+</button></div><p class="fine">' + E(T('{{n}} can be made from what you chose.', { n: ready() })) + '</p><h3>' + E(T('Time limit')) + '</h3>' + [0, 5, 10, 20].map(function (t) { return opt('radio', 'data-time="' + t + '"', st.time === t, t ? T('{{n}} minutes', { n: t }) : T('No limit')); }).join('') + opt('checkbox', 'data-exam', st.exam, T('Show answers only at the end'));
    if (k === 'foc') return '<h3>' + E(T('What to practise')) + '</h3>' + [['all', T('Everything'), T('Missed and new questions come first')], ['missed', T('What I missed'), qs(ready('missed'))], ['fresh', T('Not seen yet'), qs(ready('fresh'))]].map(function (f) { return opt('radio', 'data-focus="' + f[0] + '"', st.focus === f[0], f[1], f[2], f[0] !== 'all' && !ready(f[0])); }).join('');
    var ty = TY(); return '<h3>' + E(T('Question types')) + '</h3>' + Object.keys(ty).map(function (t) { return opt('checkbox', 'data-type="' + t + '"', st.types.indexOf(t) >= 0, ty[t][0], ty[t][1]); }).join('') + '<h3>' + E(T('Level')) + '</h3><div class="lv">' + ['Easier', 'Standard', 'Harder'].map(function (l) { return '<button type="button" data-level="' + l + '" aria-pressed="' + (st.level === l) + '">' + E(T(l)) + '</button>'; }).join('') + '</div><p class="fine">' + E(T('The level changes how alike the wrong answers are.')) + '</p>';
  }
  var ICO = { res: 'M5 4h4v16H5zM9 4h4v16H9zM14 5l4-1 3 15-4 1z', num: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', foc: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', typ: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4' };
  function dock() {
    return segs().map(function (s) { return '<div class="seg"><button type="button" class="main" data-pop="' + s[0] + '" aria-haspopup="dialog" aria-expanded="' + (st.pop === s[0]) + '"><span class="ic">' + svg(ICO[s[0]]) + '</span><span><span>' + E(s[1]) + '</span><b>' + E(s[2]) + '</b></span><i class="cv"></i></button>' + (s[0] === 'num' ? '<div class="stp2"><button type="button" data-n="-1" aria-label="' + E(T('One question fewer')) + '"' + (st.n <= Math.min(4, ready()) ? ' disabled' : '') + '>−</button><button type="button" data-n="1" aria-label="' + E(T('One question more')) + '"' + (st.n >= Math.min(40, ready()) ? ' disabled' : '') + '>+</button></div>' : '') + (st.pop === s[0] ? '<div class="pop" role="dialog" aria-label="' + E(s[1]) + '">' + pop(s[0]) + '</div>' : '') + '</div>'; }).join('') +
      '<div class="go"><button type="button" class="btn pri" data-go' + (ok() ? '' : ' disabled') + '>' + E(T('Start quiz')) + '<small>' + E(ok() ? st.time ? T('{{n}} min limit', { n: st.time }) : T('about {{n}} min', { n: mins() }) : busy && st.sel.length ? T('reading your files') : T('choose a book first')) + '</small></button></div>';
  }
  function presets() { var m = ready('missed'); return Object.keys(PRE).map(function (k) { return '<button type="button" data-pre="' + k + '" aria-pressed="' + (st.pre === k) + '"' + (k === 'missed' && !m ? ' disabled title="' + E(T('Nothing missed in the chosen books yet')) + '"' : '') + '>' + svg(PRE[k][1]) + E(T(PRE[k][0])) + '</button>'; }).join(''); }
  function everything() { var out = []; uniq(res.map(function (r) { return r.ck; })).forEach(function (ck) { out = out.concat(bank(ck)); }); return out.filter(function (q) { return !bad(q) && !q.card; }); }
  function next3() {
    var out = [], all = everything(), d = uniq(all.filter(due).map(function (q) { return q.id; })).length, by = {};
    if (st.s === 'setup' && st.quiz.length && st.held) out.push([T('Unfinished quiz'), T('You stopped at question {{i}} of {{n}}.', { i: st.i + 1, n: st.quiz.length }), 'data-resume', T('Continue')]);
    if (d) out.push([T('Due today'), T('{{q}} from your books', { q: qs(d) }) + '.', 'data-due', T('Review them')]);
    all.forEach(function (q) { var s = state(q); if (!s) return; var k = q.src + '|' + q.part, b = by[k] = by[k] || { q: q, n: 0, r: 0 }; b.n += s.reviews || 0; b.r += s.right || 0; });
    var w = Object.keys(by).map(function (k) { return by[k]; }).filter(function (b) { return b.n >= 3 && b.r / b.n < .7; }).sort(function (a, b) { return a.r / a.n - b.r / b.n; })[0];
    if (w) out.push([T('Needs the most work'), T('{{t}}: {{r}} of {{n}} answers right.', { t: topic(w.q), r: w.r, n: w.n }), 'data-weak="' + E(w.q.src) + '" data-ix="' + w.q.part + '"', T('Practise it')]);
    return out.map(function (o) { return '<div><h3>' + E(o[0]) + '</h3><p>' + E(o[1]) + '</p><button type="button" class="lnk" ' + o[2] + '>' + E(o[3]) + '</button></div>'; }).join('');
  }
  function settle() { requestAnimationFrame(function () { requestAnimationFrame(function () { var s = $('.shelf'); if (s) s.classList.remove('now'); }); }); }
  function setup() {
    clampN();
    $('#main').innerHTML = '<div class="hd"><div class="pre" role="group" aria-label="' + E(T('Quiz style')) + '">' + presets() + '</div></div>' + tabs() + '<div id="sh" class="' + (courses.length < 2 ? 'one' : '') + '">' + (st.view === 'shelf' ? shelf() : list()) + '</div><div class="dock">' + dock() + '</div><div class="nx3">' + next3() + '</div>' +
      '<p class="fine note">' + E(T('Questions are made by fixed rules from your own files and notes, not by AI. Some may read badly, and you can report those. English texts only for now.')) + (res.skipped ? ' ' + E(res.skipped === 1 ? T('1 saved link or photo has no text here, so it is not on this shelf.') : T('{{n}} saved links, sources and photos have no text here, so they are not on this shelf.', { n: res.skipped })) + ' ' + E(T('Open one in the library to add its PDF.')) : '') + '</p>';
    place(); $$('.rail').forEach(wireRail); settle();
    var on = $('.crs [aria-pressed=true]'); if (on) { var c = on.parentNode; c.scrollLeft = on.offsetLeft - (c.clientWidth - on.offsetWidth) / 2; }
  }
  function upd(what) { // change only what moved, so the books never redraw
    if (st.s !== 'setup') return; var sr = page.parentNode, f = sr.activeElement, at = f && Array.prototype.slice.call(f.attributes).filter(function (a) { return /^data-/.test(a.name); }), p = $('.pop'), sc = p && p.scrollTop; clampN();
    $('.dock').innerHTML = dock(); $('.pre').innerHTML = presets(); $('.nx3').innerHTML = next3(); if (sc) $('.pop').scrollTop = sc;
    if (what === 'course') { $$('.crs button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.c === st.c); }); $('#sh').innerHTML = st.view === 'shelf' ? shelf() : list(); place(); wireRail($('.shelf')); settle(); }
    else if (st.view === 'list') $('#sh').innerHTML = list(); else { place(); var a = $('[data-all]'); if (a) a.textContent = allOn(shelfList()) ? T('Clear all') : T('Select all'); }
    if (at && at.length && !f.isConnected) { var n = $(at.map(function (a) { return '[' + a.name + '="' + CSS.escape(a.value) + '"]'; }).join('')); if (n) n.focus({ preventScroll: true }); }
  }
  function tick(r, whole) { // a file made progress
    if (!page || !host.isConnected || st.s !== 'setup') return;
    if (whole) return upd(); $$('[data-sub]').forEach(function (e) { if (e.dataset.sub === r.id) e.innerHTML = sub(r); });
  }

  /* ---------------------------------------------------------------- the open book */
  function cur() { return st.quiz[st.i]; }
  function askT(s) { return E(s).replace('_____', '<span class="gap" role="img" aria-label="' + E(T('blank')) + '">&nbsp;</span>'); }
  function passage(q) { var t = E(q.text), m = q.mark && E(q.mark); if (!m) return t; var i = t.toLowerCase().indexOf(m.toLowerCase()); return i < 0 ? t : t.slice(0, i) + '<mark>' + t.slice(i, i + m.length) + '</mark>' + t.slice(i + m.length); }
  function begin(l) { if (!l.length) return; st.quiz = l; st.i = 0; st.ans = []; st.peek = false; st.held = false; st.end = st.time ? Date.now() + st.time * 60000 : 0; st.s = 'quiz'; st.pop = null; paint(); top(); }
  function top() { var y = host.getBoundingClientRect().top + scrollY - 76; if (scrollY > y || narrow()) scrollTo({ top: Math.max(0, y) }); }
  // White paper. The only shade is a thin, cool one where the pages meet, so the book still reads as a book.
  function pages() {
    function pt(w) { return '<path d="M500 22C' + (500 - w * 30) + ' 4 ' + (500 - w * 110) + ' 5 ' + (500 - w * 490) + ' 9V591C' + (500 - w * 110) + ' 588 ' + (500 - w * 30) + ' 587 500 600Z"/>'; }
    function side(w) { var o = ''; for (var i = 5; i >= 0; i--) o += '<g fill="' + (i % 2 ? '#C6D1DE' : '#EDF2F7') + '" transform="translate(' + (-w * i * 1.5) + ' ' + (i * 1.25) + ')">' + pt(w) + '</g>'; return o + '<g fill="#fff">' + pt(w) + '</g><g fill="url(#p' + (w > 0 ? 'l' : 'r') + ')">' + pt(w) + '</g>'; }
    function shade(id, x) { return '<linearGradient id="' + id + '" ' + x + '><stop offset="0" stop-color="#24406B" stop-opacity=".2"/><stop offset=".018" stop-color="#24406B" stop-opacity=".09"/><stop offset=".05" stop-color="#24406B" stop-opacity=".03"/><stop offset=".11" stop-color="#24406B" stop-opacity="0"/></linearGradient>'; }
    return '<defs>' + shade('pr', '') + shade('pl', 'x1="1" x2="0"') + '<linearGradient id="cv" x2="0" y2="1"><stop offset="0" stop-color="#22418F"/><stop offset="1" stop-color="#0E2058"/></linearGradient></defs><path d="M4 12Q4 4 12 4H988Q996 4 996 12V602Q996 610 988 610H12Q4 610 4 602Z" fill="url(#cv)"/>' + side(1) + side(-1);
  }
  function verdict(a, rest) { return '<p class="res ' + (a.right ? '' : 'no') + '">' + E(a.right ? T('Correct.') : T('Not this time.')) + ' <span>' + rest + '</span></p>'; }
  function bodyQ(q, a, hide) {
    var ty = TY(), h = '<div class="top"><span>' + E(q.type === 'card' ? T('Flashcard') : ty[q.type][0]) + '</span><span>' + E(T('{{a}} of {{n}}', { a: st.i + 1, n: st.quiz.length })) + '</span></div>' + (q.type === 'card' ? '<p class="term' + (q.q.length > 60 ? ' long' : '') + '">' + E(q.q) + '</p>' : '<p class="ask' + (q.q.length > 190 ? ' long' : '') + '">' + askT(q.q) + '</p>'), o = q.type === 'choice' ? q.o : q.type === 'tf' ? ['True', 'False'] : null, sh = a && !hide;
    if (o) h += '<div class="ans ' + (q.type === 'tf' ? 'two' : '') + '">' + o.map(function (x, k) { var me = a && a.given === x, y = x === q.a; return '<button type="button" data-ans="' + E(x) + '" ' + (sh ? 'disabled' : '') + ' class="' + (sh ? y ? 'yes' : me ? 'no' : 'dim' : me ? 'me' : '') + '"' + (sh && !y && !me && narrow() ? ' hidden' : '') + '><kbd>' + (k + 1) + '</kbd><span>' + E(q.type === 'tf' ? T(x) : x) + '</span>' + (sh && y ? '<em>' + E(T('Correct')) + '</em>' : sh && me ? '<em>' + E(T('Your answer')) + '</em>' : '') + '</button>'; }).join('') + '</div>';
    if (q.type === 'blank') h += sh ? verdict(a, (a.right ? '' : E(T('You wrote “{{t}}”.', { t: a.given })) + ' ') + E(T('The missing word is')) + ' <b>' + E(q.a) + '</b>.') : '<form class="fill"><input id="fill" maxlength="80" aria-label="' + E(T('Missing word')) + '" placeholder="' + E(T('Type the missing word')) + '" value="' + (a ? E(a.given) : '') + '" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn pri">' + E(st.exam ? T('Save') : T('Check')) + '</button></form>';
    if (q.type === 'tf' && sh) h += verdict(a, E(q.a === 'True' ? T('The statement is true.') : T('The statement is false.')) + ' ' + E(q.why));
    if (q.type === 'card' && (sh || st.peek)) h += '<p class="ask" style="margin-bottom:auto">' + E(q.a) + '</p>'; return h;
  }
  function where(q) { var r = byId(q.src); return [partOf(q), q.page ? r.type === 'slide' ? T('slide {{n}}', { n: q.page }) : T('page {{n}}', { n: q.page }) : ''].filter(Boolean).join(', '); }
  function source(q, inl) { var r = byId(q.src), a = st.ans[st.i]; return '<div class="sc ' + (inl ? 'in' : '') + '"><h4>' + E(r.title) + '</h4><p>' + E(where(q)) + '</p>' + (q.text ? '<blockquote>' + passage(q) + '</blockquote>' : '<blockquote>' + E(T('This is a question you wrote in your notes.')) + '</blockquote>') + (a && !a.right ? '<p class="bk1">' + E(T('You missed this one, so it comes back tomorrow.')) + '</p>' : '') + '</div>'; }
  function foot(q, a, hide) {
    var last = st.i === st.quiz.length - 1; if (q.type === 'card' && (!a || hide)) return st.peek ? '<div class="ft"><button type="button" class="btn" data-know="0">' + E(T('Not yet')) + '</button><button type="button" class="btn pri" data-know="1">' + E(T('I knew it')) + '</button></div>' : '<div class="ft"><button type="button" class="btn pri" data-peek>' + E(T('Show answer')) + '</button></div>';
    if (!a || hide) return '<div class="ft"><button type="button" class="lnk" data-next>' + E(last ? T('Finish') : T('Skip for now')) + '</button></div>';
    return '<div class="ft">' + (q.card ? '' : '<button type="button" class="lnk" data-bad>' + E(T('Report a bad question')) + '</button>') + '<button type="button" class="btn pri" data-next>' + E(last ? T('See results') : T('Next question')) + '</button></div>';
  }
  function leaf(faded) {
    var q = cur(), a = st.ans[st.i], r = byId(q.src); if (!r) { st.s = 'setup'; return paint(); }
    var show = a && !st.exam, Lp = $('.pgc.L'), Rp = $('.pgc.R'), z = look(r), n = st.quiz.length, fit = Math.max(5, Math.floor((Rp.clientHeight - 60) / 49)), from = Math.max(0, Math.min(st.i - Math.floor(fit / 2), n - fit)), tabsH = '';
    Lp.innerHTML = show || (st.peek && !st.exam) ? source(q) : '<div class="sc plate"><div class="mini" style="aspect-ratio:' + z.w + '/450">' + z.svg + '</div><h4>' + E(r.title) + '</h4><p>' + E(st.exam ? T('Sources and answers open when you finish.') : T('The passage and its page open here after you answer.')) + '</p></div>';
    Rp.innerHTML = bodyQ(q, a, st.exam) + (show && narrow() ? source(q, 1) : '') + foot(q, a, st.exam); Rp.scrollTop = Lp.scrollTop = 0; [Lp, Rp].forEach(function (e) { e.classList.toggle('fd', !!faded); });
    for (var i = from; i < Math.min(n, from + fit); i++) { var x = st.ans[i]; tabsH += '<button type="button" data-jump="' + i + '" class="' + (x ? st.exam ? 'd' : x.right ? 'r' : 'x' : '') + (i === st.i ? ' n' : '') + '"' + (i === st.i ? ' aria-current="step"' : '') + ' aria-label="' + E(T('Question {{n}}', { n: i + 1 }) + (x ? st.exam ? ', ' + T('answered') : x.right ? ', ' + T('right') : ', ' + T('missed') : '')) + '">' + (i + 1) + '</button>'; }
    $('.tabs').innerHTML = tabsH;
  }
  function quiz() {
    function strip(n) { return n ? '<div><i></i><i></i>' + strip(n - 1) + '</div>' : ''; }
    var art = pages(), name = uniq(st.quiz.map(function (q) { return courseName(byId(q.src).ck); })).join(', ');
    $('#main').innerHTML = '<div class="hd"><h2>' + E(T('{{c}} quiz', { c: name })) + '</h2>' + (st.end ? '<span class="clock" role="timer" aria-label="' + E(T('Time left')) + '"></span>' : '') + '<button type="button" class="btn" data-leave>' + E(T('Leave quiz')) + '</button></div><div class="desk"><div class="ob"><div class="bs"></div><svg class="rf" viewBox="0 0 1000 614" preserveAspectRatio="none" aria-hidden="true">' + art.replace(/id="(p[lr]|cv)"/g, 'id="$1m"').replace(/#(p[lr]|cv)\)/g, '#$1m)') + '</svg><svg viewBox="0 0 1000 614" preserveAspectRatio="none" aria-hidden="true">' + art + '</svg><div class="tabs" role="group" aria-label="' + E(T('Questions')) + '"></div><div class="pgc L"></div><div class="pgc R"></div><div class="sheet" aria-hidden="true">' + strip(10) + '</div></div></div>';
    leaf(); clock();
  }
  function turn(i) { // the page bends through ten linked strips; only three numbers change per frame
    if (turning || i === st.i) return; var back = i < st.i, sh = $('.sheet'), t0 = 0, swapped = false;
    st.peek = false; if (calm.matches) { st.i = i; leaf(); return; } turning = 1; $$('.pgc').forEach(function (e) { e.classList.add('fd'); });
    function step(now) {
      if (st.s !== 'quiz' || !sh.isConnected) { turning = 0; return; } t0 = t0 || now; var t = Math.min(1, (now - t0) / 620), e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, p = back ? 1 - e : e, b = Math.sin(Math.PI * p);
      sh.style.setProperty('--r', -180 * p + b * 26 + 'deg'); sh.style.setProperty('--d', -b * 5.8 + 'deg'); sh.style.setProperty('--k', (b * .07).toFixed(3));
      if (!swapped && t > .45) { swapped = true; st.i = i; leaf(true); }
      if (t < 1) return requestAnimationFrame(step); turning = 0; sh.classList.remove('go1'); $$('.pgc').forEach(function (x) { x.classList.remove('fd'); }); var f = $('#fill'); if (f && !narrow()) f.focus({ preventScroll: true });
    }
    sh.style.setProperty('--r', back ? '-180deg' : '0deg'); sh.classList.add('go1'); requestAnimationFrame(step);
  }
  function answer(given, right) {
    if (turning || (st.ans[st.i] && !st.exam)) return; st.ans[st.i] = { given: given, right: right }; st.peek = false;
    if (st.exam) { leaf(); setTimeout(next, calm.matches ? 0 : 260); return; }
    record(cur(), right); leaf(); say(right ? T('Correct.') : T('Not this time. The answer is {{a}}.', { a: cur().a })); var n = $('.pgc.R [data-next]'); if (n) n.focus({ preventScroll: true });
  }
  function next() { if (st.s !== 'quiz') return; if (st.i < st.quiz.length - 1) turn(st.i + 1); else finish(); }
  function finish() {
    st.quiz.forEach(function (q, i) { if (!st.ans[i]) st.ans[i] = { given: '', right: false, skip: 1 }; else if (st.exam) record(q, st.ans[i].right); });
    st.s = 'results'; st.held = false; paint(); top();
  }
  function clock() { clearInterval(clk); if (!st.end) return; function d() { var e = $('.clock'); if (!e || st.s !== 'quiz') return clearInterval(clk); var l = Math.max(0, Math.round((st.end - Date.now()) / 1000)); e.textContent = Math.floor(l / 60) + ':' + String(l % 60).padStart(2, '0'); if (!l) { clearInterval(clk); finish(); api.toast(T('Time is up.')); } } d(); clk = setInterval(d, 500); }
  function say(t) { $('#live').textContent = t; }

  /* ---------------------------------------------------------------- results */
  function results() {
    var n = st.quiz.length, right = st.ans.filter(function (a) { return a.right; }).length, by = {}, many = uniq(st.quiz.map(function (q) { return q.src; })).length > 1; st.quiz.forEach(function (q, i) { var k = q.src + '|' + q.part, b = by[k] = by[k] || { t: many && partOf(q) ? byId(q.src).title + ': ' + partOf(q) : topic(q), s: q.src, p: q.part, n: 0, r: 0 }; b.n++; if (st.ans[i].right) b.r++; });
    var Tt = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a.r / a.n - b.r / b.n || b.n - a.n; }), miss = st.quiz.map(function (q, i) { return [q, st.ans[i]]; }).filter(function (x) { return !x[1].right; }), Hh = innerWidth <= 820 ? 190 : 290;
    var r0 = byId(st.quiz[0].src), B = byId(Tt[0].s) || r0;
    $('#main').innerHTML = '<div class="hd"><h2>' + E(T('Results')) + '</h2></div><div class="fin"><div class="shelf now" style="--fy:' + (Hh + (innerWidth <= 820 ? 46 : 92)) + 'px;--sh2:' + (Hh + (innerWidth <= 820 ? 120 : 176)) + 'px"><div class="row"><div class="sl" style="left:50%;--ry:29deg;--z:0px"><div class="scn" aria-hidden="true">' + book(B, Hh) + '</div><div class="mir" aria-hidden="true"><div>' + book(B, Hh, 1) + '</div></div></div></div></div><div class="pn"><p class="score">' + E(T('{{a}} of {{n}}', { a: right, n: n })) + '</p><h3>' + E(miss.length ? T('{{t}} needs the most work', { t: Tt[0].t }) : T('Every answer was right. Try the harder level next.')) + '</h3><div class="bars">' + Tt.slice(0, 6).map(function (x) { return '<button type="button" data-weak="' + E(x.s) + '" data-ix="' + x.p + '" class="' + (x.r / x.n < .6 ? 'low' : '') + '"><span>' + E(x.t) + '</span><span>' + E(T('{{a}} of {{n}} right', { a: x.r, n: x.n })) + '</span><u><b style="width:' + x.r / x.n * 100 + '%"></b></u></button>'; }).join('') + '</div><p class="fine">' + E(T('Choose a chapter to practise only that. One short quiz is an early sign, not a verdict.')) + '</p><div class="acts">' + (miss.length ? '<button type="button" class="btn pri" data-again>' + E(miss.length === 1 ? T('Retry the missed question') : T('Retry {{n}} missed questions', { n: miss.length })) + '</button>' : '') + '<button type="button" class="btn ' + (miss.length ? '' : 'pri') + '" data-new>' + E(T('New quiz')) + '</button></div></div></div>' +
      (miss.length ? '<div class="miss"><h3>' + E(T('Read these again')) + '</h3>' + miss.map(function (m) { var q = m[0], b = byId(q.src); return '<article><i style="background:' + (b.type === 'book' || b.notes ? look(b).c : look(b).ac) + '"></i><div><p>' + askT(q.q) + '</p><p>' + E(T('Answer')) + ': <b>' + E(q.type === 'tf' ? T(q.a) : q.a) + '</b>' + (m[1].skip ? ' <span class="fine">(' + E(T('skipped')) + ')</span>' : '') + '</p></div><div><b>' + E(b.title) + '</b><p class="fine">' + E(where(q)) + '</p></div>' + (b.file && q.page ? '<button type="button" class="btn" data-read="' + E(b.id) + '" data-page="' + q.page + '">' + E(b.type === 'slide' ? T('Open slide {{n}}', { n: q.page }) : T('Open page {{n}}', { n: q.page })) + '</button>' : b.notes && b.notes[q.part] ? '<button type="button" class="btn" data-note="' + E(b.notes[q.part].key) + '">' + E(T('Open the note')) + '</button>' : '') + '</article>'; }).join('') + '</div>' : '');
    settle();
  }

  /* ---------------------------------------------------------------- shared */
  function paint() { host.parentNode.classList.toggle('sq-busy', st.s !== 'setup'); page.className = 'sq' + (document.documentElement.getAttribute('data-theme') === 'dark' ? ' dark' : ''); clearInterval(clk); ({ setup: setup, quiz: quiz, results: results })[st.s](); }
  function flip(a, v) { var i = a.indexOf(v); if (i < 0) a.push(v); else a.splice(i, 1); }
  function practise(list) { if (!list.length) return api.toast(T('There is no question on that yet.')); st.time = 0; st.exam = false; begin(choose(list, 10)); }
  function onClick(e) {
    if (Date.now() - justDragged < 80) return;
    var bk = e.target.closest('.bk[data-book]'), b = e.target.closest('button'); if (st.pop && !e.target.closest('.pop,[data-pop],[data-chap]')) { st.pop = null; if (!b && !bk) return upd(); }
    if (bk && !b && st.s === 'setup') { var r = byId(bk.dataset.book); if (r && usable(r)) { flip(st.sel, r.id); upd(); } return; } if (!b || b.disabled) return; var d = b.dataset;
    if (d.goBy) return goBy(b.closest('.rail'), +d.goBy);
    if ('c' in d) { st.c = d.c; api.lib.remember('quizcourse', st.c); if (!st.sel.some(function (id) { return byId(id).ck === st.c; })) st.sel = first(st.c); plan(); pump(); return upd('course'); }
    if (d.res) { flip(st.sel, d.res); return upd(); }
    if ('all' in d) { var l = shelfList().filter(usable).map(function (r) { return r.id; }), every = allOn(shelfList()); st.sel = every ? st.sel.filter(function (i) { return l.indexOf(i) < 0; }) : uniq(st.sel.concat(l)); return upd(); }
    if (d.view) { st.view = d.view; return upd('course'); } if (d.pre) { preset(d.pre); return upd(); } if (d.pop) { st.pop = st.pop === d.pop ? null : d.pop; upd(); var pp = $('.pop button'); if (pp && e.detail === 0) pp.focus(); return; } if (d.chap) { st.pop = 'res'; return upd(); }
    if (d.part) { var o = st.off[d.part] = st.off[d.part] || [], all = info(byId(d.part)).d.parts.length; flip(o, +d.ix); if (o.length === all) { st.off[d.part] = []; st.sel = st.sel.filter(function (x) { return x !== d.part; }); } return upd(); }
    if (d.n) { st.want = st.n + +d.n; st.pre = ''; return upd(); } if (d.time) { st.time = +d.time; st.pre = ''; return upd(); } if ('exam' in d) { st.exam = !st.exam; st.pre = ''; return upd(); }
    if (d.focus) { st.focus = d.focus; st.pre = ''; st.want = Math.max(8, st.want); return upd(); } if (d.type) { flip(st.types, d.type); st.pre = ''; return upd(); } if (d.level) { st.level = d.level; return upd(); }
    if (d.retry) { delete OWN[d.retry]; plan(); upd(); return pump(); } if ('force' in d) { st.force = 1; return pump(); }
    if ('go' in d) return begin(choose(pool(), st.n));
    if ('add' in d) return api.upload('pdf', courseName(st.c) && st.c ? courseName(st.c) : '');
    if ('resume' in d) { st.held = false; st.s = 'quiz'; if (st.left) st.end = Date.now() + st.left; paint(); return; }
    if ('due' in d) return practise(everything().filter(due));
    if (d.weak) return practise(bank(byId(d.weak).ck).filter(function (q) { return q.src === d.weak && q.part === +d.ix && !bad(q); }));
    if (d.read) return root.StudyLibrary.openAt(api, d.read, +d.page); if (d.note) return root.StudyLibrary.show(d.note);
    if (d.ans) return answer(d.ans, d.ans === cur().a); if ('peek' in d) { st.peek = true; leaf(); var k = $('[data-know="1"]'); if (k) k.focus({ preventScroll: true }); return; } if (d.know) return answer(d.know === '1' ? T('I knew it') : T('Not yet'), d.know === '1');
    if ('next' in d) return next(); if (d.jump) return turn(+d.jump); if ('bad' in d) return report(cur(), b);
    if ('leave' in d) { st.held = st.ans.filter(Boolean).length > 0; st.left = st.end ? Math.max(1000, st.end - Date.now()) : 0; st.s = 'setup'; return paint(); } if ('new' in d) { st.s = 'setup'; return paint(); }
    if ('again' in d) { st.time = 0; st.exam = false; return begin(st.quiz.filter(function (q, i) { return !st.ans[i].right; })); }
  }
  async function report(q, b) {
    var r = byId(q.src), h = q.id.slice(q.src.length + 1); b.disabled = true; b.textContent = T('Reported. It will not come up again.');
    try { if (r.it) await api.lib.patch(r.it, { qbad: uniq(((r.it.row.library || {}).qbad || []).concat(h)).slice(-300) }); else throw 0; } catch (e) { api.lib.remember('quizbad', uniq(kept().concat(q.id)).slice(-300)); }
    made = {};
  }
  function onKey(e) {
    e.stopPropagation(); var el = e.composedPath()[0];
    if (e.key === 'Escape' && st.pop) { var k = st.pop; st.pop = null; upd(); var b = $('[data-pop="' + k + '"]'); if (b) b.focus(); }
  }
  function onDocKey(e) { // 1 to 4 answer a question wherever the focus is
    if (!host || !host.isConnected || st.s !== 'quiz' || turning || e.metaKey || e.ctrlKey || e.altKey || root.StudyReader.isOpen() || document.querySelector('dialog[open]')) return; var t = e.composedPath()[0]; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '')) return;
    var b = $$('.pgc.R [data-ans]:not(:disabled)')[+e.key - 1]; if (b) { e.preventDefault(); e.stopPropagation(); b.click(); }
  }
  function create() {
    host = document.createElement('div'); host.id = 'sqRoot'; host.className = 'ph-no-capture'; host.dir = 'ltr'; var sr = host.attachShadow({ mode: 'open' }); sr.innerHTML = '<style>' + STYLE + '</style><div class="sq"><section id="main"></section><div id="live" aria-live="polite"></div></div>'; page = sr.querySelector('.sq');
    var c = document.createElement('canvas'), g = (c.width = c.height = 96, c.getContext('2d')), d = g.createImageData(96, 96), s = 5; for (var i = 0; i < 9216; i++) { s = s * 16807 % 2147483647; var v = 214 + (s % 30) + ((i % 96 + (i / 96 | 0)) % 2 ? 8 : -6) + (i % 96 % 3 ? 0 : -5); d.data.set([0, 0, 0, Math.round((255 - v) / 3.2)], i * 4); } g.putImageData(d, 0, 0); page.style.setProperty('--grain', 'url(' + c.toDataURL() + ')');
    page.addEventListener('click', onClick); page.addEventListener('keydown', onKey); document.addEventListener('keydown', onDocKey, true);
    page.addEventListener('submit', function (e) { e.preventDefault(); var v = $('#fill').value.trim(), q = cur(); if (v) answer(v, L.same(v, q.a)); });
    function hov(e, on) { var b = e.target.closest('.bk'); if (b && st.s === 'setup') b.closest('.sl').style.setProperty('--up', on ? '-7px' : '0px'); } page.addEventListener('mouseover', function (e) { hov(e, 1); }); page.addEventListener('mouseout', function (e) { hov(e, 0); });
    addEventListener('pointermove', moveDrag); addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
    var was = 0, kind = '', f = 0; new ResizeObserver(function () { var w = page.clientWidth, k = small() + ' ' + narrow(); if (!w || w === was) return; var cross = was && k !== kind; was = w; kind = k; cancelAnimationFrame(f); f = requestAnimationFrame(function () { if (!host.isConnected) return; if (cross && st.s !== 'quiz') paint(); else if (st.s === 'setup') { place(); $$('.rail').forEach(edges); } else if (st.s === 'quiz' && !turning) leaf(); }); }).observe(page);
    new MutationObserver(function () { page.classList.toggle('dark', document.documentElement.getAttribute('data-theme') === 'dark'); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  root.StudyQuiz = {
    ok: function () { return !!(L && root.StudyLibrary && root.StudyPdf && 'attachShadow' in Element.prototype && 'ResizeObserver' in root); },
    view: function (a, rest) { return '<style>.sq-busy>.sq-old{display:none}.sq-old{margin-top:34px}.sq-old>h2{font:700 19px Manrope,system-ui,sans-serif;color:var(--cp-ink);margin:0 0 12px}</style><div class="' + (st.s !== 'setup' ? 'sq-busy' : '') + '"><div id="sqRoot"></div><div class="sq-old"><h2>' + a.esc(a.T('quiz.daily-notes', 'Daily questions from your notes')) + '</h2>' + rest + '</div></div>'; },
    after: function (a) {
      api = a; S = a.S; H = a.H; if (!host) create(); var sc = st.s === 'setup' && $('.scr') ? $('.scr').scrollLeft : 0; document.getElementById('sqRoot').replaceWith(host);
      gather(); if (st.s !== 'setup' && !st.quiz.every(function (q) { return byId(q.src); })) { st.s = 'setup'; st.quiz = []; st.held = false; }
      if (st.held && !st.quiz.every(function (q) { return byId(q.src); })) { st.quiz = []; st.held = false; }
      if (st.s !== 'quiz' || !$('.desk')) paint(); else clock();
      if (sc && $('.scr')) { $('.scr').scrollLeft = sc; near(); }
      if (!opened) recall().then(function () { opened = true; st.sel = st.sel.filter(function (id) { var r = byId(id); return r && usable(r); }); if (!st.sel.length) st.sel = first(st.c); plan(); if (host.isConnected && st.s === 'setup') upd('course'); pump(); }); else pump();
    },
    // Everything this device remembers about the student's books.
    forget: function () { OWN = {}; made = {}; st.quiz = []; st.s = 'setup'; st.sel = null; return store('readwrite', function (o) { o.clear(); }).catch(function () { /* nothing was kept */ }); }
  };
  var STYLE = `
.sq{color-scheme:light;--page:#F3F5F7;--card:#fff;--ink:#14305C;--tx:#2A3B57;--mu:#566680;--ln:#D6DFEA;--act:#0B6FAF;--on:#fff;--soft:#E5F1FA;--bad:#B23F12;--badbg:#FDEEE7;--good:#0B6FAF;--low:#D9602F;--trk:#DFE7F0;--wall:radial-gradient(90% 80% at 30% 0,#fff,rgba(255,255,255,0) 70%),linear-gradient(#EEF3F9,#D9E5F1);--floor:linear-gradient(#B9CFE4,#D3E1EF 45%,#E4EDF6);--shade:16,38,78;--sh:.34;--mir:.5;--pop:0 18px 50px -12px rgba(16,38,78,.35);--sans:"Source Sans 3",system-ui,sans-serif;--serif:"Source Serif 4",Georgia,serif;--disp:Manrope,system-ui,sans-serif;--ez:cubic-bezier(.22,.8,.2,1)}
.sq.dark{color-scheme:dark;--page:#0A1630;--card:#10224A;--ink:#EEF5FF;--tx:#CBD8EC;--mu:#A5B7D2;--ln:#26396A;--act:#3DB5EA;--on:#04121F;--soft:#143562;--bad:#FFA77E;--badbg:#3A2230;--good:#7CD3F7;--low:#FF9A66;--trk:#23386A;--wall:radial-gradient(80% 90% at 32% 0,#1B3470,rgba(16,34,74,0) 72%),linear-gradient(#0D1C41,#0B1838);--floor:linear-gradient(#16306B,#10234F 50%,#0B1838);--shade:2,7,22;--sh:.7;--mir:.48;--pop:0 18px 50px -8px rgba(0,4,18,.75)}
button,input{font:inherit;color:inherit}button{cursor:pointer}h1,h2,h3,h4,p{margin:0}h1,h2,h3,h4{color:var(--ink);line-height:1.2;text-wrap:balance}
:focus-visible{outline:3px solid #28A9E0;outline-offset:2px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border-radius:10px;border:1px solid var(--ln);background:var(--card);color:var(--ink);font:700 15px var(--sans);white-space:nowrap}.btn.pri{background:var(--act);border-color:var(--act);color:var(--on)}.btn:disabled{opacity:.45;cursor:default}
.lnk{border:0;background:none;min-height:32px;padding:0;font:600 14.5px var(--sans);color:var(--act);text-decoration:underline;text-underline-offset:3px}
.fine{font-size:14px;color:var(--mu)}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
/* courses */
.crs button{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:0 10px;padding:13px 16px 12px;border:0;border-right:1px solid var(--ln);background:none;text-align:left}.crs button:last-child{border-right:0}
.crs b{font:700 16px/1.25 var(--disp);color:var(--ink)}.crs span{font-size:14.5px;color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.crs em{font-style:normal;grid-column:1;font-size:14px;color:var(--tx);white-space:nowrap}
.crs i{grid-column:2;grid-row:1/4;display:flex;align-items:flex-end;gap:2px;height:40px}.crs i u{display:block;border-radius:1.5px 1.5px 0 0;box-shadow:inset 1px 0 rgba(255,255,255,.35),inset -1px 0 rgba(0,0,0,.18)}
.crs [aria-pressed=true]{background:var(--soft)}.crs [aria-pressed=true]::after{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:var(--act)}
@media(hover:hover){.crs button:hover{background:var(--soft)}}
/* shelf */
.shelf{position:relative;border:1px solid var(--ln);border-top:0;border-bottom:0;overflow:hidden;background:var(--wall);isolation:isolate}
.shelf::before{content:"";position:absolute;inset:var(--fy) 0 0;background:var(--floor)}.shelf::after{content:"";position:absolute;left:0;right:0;top:calc(var(--fy) - 26px);height:52px;background:linear-gradient(transparent,var(--hz) 50%,transparent);z-index:0;pointer-events:none}
.sq{--hz:rgba(226,236,246,.95)}.sq.dark{--hz:rgba(17,36,82,.95)}
.row{position:relative;height:var(--sh2);margin:0 auto}
.mir .bk{transform:translate3d(var(--x),calc(-1*var(--up,0px)),var(--z,0px)) scaleY(-1) rotateY(var(--ry))}
.fr{left:calc(var(--w)/-2);top:calc(-1*var(--h));width:var(--w);height:var(--h);transform:translateZ(calc(var(--t)/2));background:var(--c);color:var(--k);border-radius:1px 3px 3px 1px;overflow:hidden}
.fr svg{position:absolute;inset:0;width:100%;height:100%;display:block}.fr::after{content:"";position:absolute;inset:0;background:var(--grain)}
.fr::before{content:"";position:absolute;inset:0;z-index:2;background:linear-gradient(90deg,rgba(255,255,255,.2),rgba(0,0,0,.05) 3%,rgba(0,0,0,.24) 5.2%,rgba(255,255,255,.17) 6.6%,rgba(255,255,255,0) 11%),linear-gradient(112deg,rgba(255,255,255,.2),rgba(255,255,255,0) 42%,rgba(0,0,0,.13));box-shadow:inset 0 1px rgba(255,255,255,.35),inset -1px -1px rgba(0,0,0,.22)}
.thin .fr::before{background:linear-gradient(112deg,rgba(255,255,255,.25),rgba(255,255,255,0) 45%,rgba(20,40,80,.09));box-shadow:inset 0 0 0 1px rgba(20,40,80,.14)}
.st>div{position:absolute;top:0;height:100%;display:flex;align-items:center;justify-content:center;color:var(--k);background:linear-gradient(var(--a),var(--a)) 0 4.5%/100% 1.5px no-repeat,linear-gradient(var(--a),var(--a)) 0 6%/100% 4px no-repeat,linear-gradient(var(--a),var(--a)) 0 94%/100% 4px no-repeat,linear-gradient(var(--a),var(--a)) 0 95.5%/100% 1.5px no-repeat}
.thin .st>div{background:none}.thin .st b{font-family:var(--sans)}.st::after{content:"";position:absolute;inset:0;background:var(--l)}
.tp{left:calc(var(--w)/-2 - var(--b));top:calc(-1*var(--h) - var(--t)/2);width:calc(var(--w) + var(--b));height:var(--t);transform:rotateX(90deg);border:3px solid var(--c);border-right:0;border-left-width:calc(var(--b) + 1px);border-radius:calc(var(--b) + 3px) 0 0 calc(var(--b) + 3px)/50% 0 0 50%;filter:brightness(1.12)}
.pg{left:calc(var(--w)/-2);top:calc(-1*var(--h) - var(--t)/2 + 2px);width:calc(var(--w) - 2px);height:var(--t);transform:rotateX(90deg);background:repeating-linear-gradient(rgba(120,96,50,.13) 0 1px,transparent 1px 4px),linear-gradient(90deg,#CDBF9F,#F3EBD8 18%,#F8F2E4)}
.thin .tp{border-width:1px;border-left-width:2px}.thin .pg{top:calc(-1*var(--h) - var(--t)/2)}
.rb{left:calc(var(--w)*.22);top:calc(-1*var(--h) - 17px);width:15px;height:30px;transform:translateZ(0);background:linear-gradient(90deg,#1E9BD6,#49BFF0);clip-path:polygon(0 0,50% 20%,100% 0,100% 100%,0 100%);opacity:0;transition:opacity .3s}.sel .rb{opacity:1}
.gs{left:calc(var(--w)*-.62);top:calc(var(--t)*-.5 - 22px);width:calc(var(--w)*1.3);height:calc(var(--t) + 44px);transform:rotateX(90deg) translateX(8px);background:radial-gradient(closest-side,rgba(var(--shade),calc(var(--sh)*1.25)),rgba(var(--shade),calc(var(--sh)*.75)) 55%,rgba(var(--shade),0));backface-visibility:visible!important;pointer-events:none}
.now .cap{transition:none}
.cap>button:first-child{display:flex;align-items:flex-start;gap:8px;border:0;background:none;padding:4px 2px;min-height:44px;text-align:left;font:700 15px/1.25 var(--sans);color:var(--ink)}
.ck{flex:none;width:20px;height:20px;border-radius:6px;border:2px solid var(--mu);background:var(--card);display:grid;place-items:center}.ck svg{width:13px;height:13px;stroke:var(--on);opacity:0}[aria-pressed=true]>.ck,[aria-checked=true]>.ck{background:var(--act);border-color:var(--act)}[aria-pressed=true]>.ck svg,[aria-checked=true]>.ck svg{opacity:1}
.cap .lnk{font-size:14px;min-height:28px}.sq:not(.dark) .cap .lnk{color:#075A90}
.addb svg{width:26px;height:26px}
.tools button{min-height:38px;padding:0 13px;border-radius:9px;border:1px solid var(--ln);background:var(--card);font:600 14.5px var(--sans);color:var(--ink)}
/* list */
.pop{position:absolute;z-index:9;left:8px;bottom:calc(100% + 10px);width:330px;max-height:420px;overflow:auto;padding:16px 18px;border-radius:14px;background:var(--card);border:1px solid var(--ln);box-shadow:var(--pop)}.pop h3{font:700 16px var(--disp);margin-bottom:8px}
.opt{display:flex;align-items:center;gap:11px;width:100%;min-height:46px;padding:5px 8px;margin:0 -8px;width:calc(100% + 16px);border:0;border-radius:9px;background:none;text-align:left;font-weight:600;color:var(--ink)}.opt small{display:block;font-size:14px;font-weight:500;color:var(--mu)}.opt>span:nth-child(2){flex:1}.opt meter,.opt u{flex:none;width:56px;height:6px;border-radius:4px;background:var(--trk);overflow:hidden}.opt u b{display:block;height:100%;background:var(--act)}.opt u.low b{background:var(--low)}@media(hover:hover){.opt:hover{background:var(--soft)}}
.opt .rd{border-radius:50%}.lv{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid var(--ln);border-radius:10px;padding:3px;margin-top:8px}.lv button{min-height:40px;border:0;background:none;border-radius:8px;font:600 14.5px var(--sans)}.lv [aria-pressed=true]{background:var(--soft);color:var(--act)}
.rng{display:flex;align-items:center;gap:12px;margin:4px 0 6px}.rng button{width:44px;height:44px;border-radius:10px;border:1px solid var(--ln);background:var(--card);font-size:21px;color:var(--act)}.rng output{flex:1;text-align:center;font:600 34px/1 var(--serif);color:var(--ink);font-variant-numeric:tabular-nums}
.pre button{display:inline-flex;align-items:center;gap:9px;min-height:44px;padding:0 16px;border-radius:11px;border:1px solid var(--ln);background:var(--card);font:600 15px var(--sans);color:var(--ink)}.pre svg{width:18px;height:18px;color:var(--act)}.pre [aria-pressed=true]{border-color:var(--act);box-shadow:inset 0 0 0 1px var(--act);background:var(--soft)}.pre small{font-size:14px;color:var(--mu);font-weight:500}
.note{margin-top:18px;padding-left:4px}
/* quiz menu: a solid band with large, separate controls that stays in reach */
.sq{--bar:#0F2460;--cell:#fff;--cellh:#E5F1FA;--cink:#14305C;--cmu:#4A5C79;--cact:#0B6FAF;--go:#3DB5EA}
.sq.dark{--bar:#1B3A86;--cell:#0C1B40;--cellh:#132A5E;--cink:#fff;--cmu:#B9C9E6;--cact:#5CC6F5;--go:#4CC0F0}
.dock{display:flex;gap:10px;align-items:stretch;padding:14px;background:var(--bar);border-color:var(--bar);border-top:3px solid #28A9E0}
@media(min-width:901px) and (min-height:600px){.dock{position:sticky;bottom:0;box-shadow:0 -10px 26px -16px rgba(8,20,56,.5)}}
.seg{flex:1 1 0;display:flex;border:0;border-radius:12px;background:var(--cell);box-shadow:0 2px 6px rgba(4,12,40,.28)}.seg:nth-child(2){flex-grow:1.15}
.seg>.main{flex:1;display:grid;grid-template-columns:28px minmax(0,1fr) 16px;align-items:center;gap:11px;min-height:68px;padding:8px 14px;border:0;border-radius:12px;background:none;text-align:left}
.seg>.main::after{content:none}.seg .ic{color:var(--cact)}.seg .ic svg{display:block;width:26px;height:26px}
.seg>.main span span{display:block;font-size:14.5px;font-weight:600;color:var(--cmu)}.seg>.main b{display:block;font:700 17.5px/1.25 var(--sans);color:var(--cink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.seg .cv{width:10px;height:10px;border:solid var(--cact);border-width:0 2.5px 2.5px 0;transform:translateY(-3px) rotate(45deg);transition:transform .2s}.seg>.main[aria-expanded=true] .cv{transform:translateY(3px) rotate(225deg)}.seg>.main[aria-expanded=true]{background:var(--cellh);box-shadow:0 0 0 3px var(--go)}
@media(hover:hover){.seg>.main:hover{background:var(--cellh)}}
.stp2{display:flex;align-items:center;gap:6px;padding-right:10px}.stp2 button{width:44px;height:44px;border-radius:10px;border:1.5px solid var(--cact);background:none;color:var(--cact);font:700 22px/1 var(--sans)}.stp2 button:disabled{opacity:.4}
.dock .go{padding:0 0 0 4px;gap:0}.dock .go .btn{flex-direction:column;gap:1px;min-height:68px;min-width:150px;padding:0 26px;border-radius:12px;border:0;background:var(--go);color:#04121F;font-size:19px;box-shadow:0 2px 6px rgba(4,12,40,.28)}.dock .go small{font-size:14px;font-weight:600}
@media(hover:hover){.dock .go .btn:not(:disabled):hover{filter:brightness(1.08)}}
.dock :focus-visible{outline-color:#fff;box-shadow:0 0 0 5px #0B6FAF}
@media(max-width:1500px) and (min-width:1181px){.dock{gap:8px;padding:12px}.seg .ic{display:none}.seg>.main{grid-template-columns:minmax(0,1fr) 12px;padding:8px 12px;gap:6px}.seg>.main b{font-size:16.5px}.stp2{gap:4px;padding-right:8px}.stp2 button{width:40px}.dock .go .btn{min-width:124px;padding:0 16px;font-size:18px}}
@media(max-width:1180px) and (min-width:701px){.dock{display:grid;grid-template-columns:repeat(2,minmax(0,1fr)) auto}.seg{grid-column:auto}.dock .go{grid-column:3;grid-row:1/3;border:0}.dock .go .btn{height:100%}.seg>.main{min-height:58px}}
@media(max-width:700px){.dock{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:12px}.seg{border:0}.seg>.main{min-height:58px;padding:7px 14px}.seg>.main b{font-size:17px}.dock .go{position:fixed;z-index:8;left:0;right:0;bottom:0;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--bar);box-shadow:0 -8px 24px rgba(4,12,40,.35)}.dock .go .btn{width:100%;min-height:56px;flex-direction:row;gap:10px}.note{padding-bottom:84px}.pop{z-index:12}}
/* the open book */
.desk{position:relative;border:1px solid var(--ln);border-radius:20px;overflow:hidden;background:var(--wall);isolation:isolate;height:clamp(570px,calc(100vh - 160px),690px);--fy:calc(100% - 92px)}
.desk::before{content:"";position:absolute;inset:var(--fy) 0 0;background:var(--floor)}.desk::after{content:"";position:absolute;z-index:0;left:0;right:0;top:calc(var(--fy) - 20px);height:40px;background:linear-gradient(transparent,var(--hz) 50%,transparent)}
.ob{position:absolute;z-index:1;left:50%;bottom:72px;width:min(1010px,calc(100% - 92px));height:calc(100% - 104px);transform:translateX(-50%);perspective:2600px}
.ob .rf{inset:100.9% auto auto -1.4%!important;transform:scaleY(-1);opacity:var(--mir);-webkit-mask:linear-gradient(transparent 84%,#000);mask:linear-gradient(transparent 84%,#000)}
.ob .bs{position:absolute;left:1%;right:1%;bottom:-20px;height:34px;background:rgba(var(--shade),var(--sh));filter:blur(13px);border-radius:50%}
.pgc.L{left:0;width:50%;padding-right:50px}.pgc.R{left:50%;width:50%;padding-left:50px}.pgc.fd{opacity:0}
.top{display:flex;justify-content:space-between;gap:12px;font-size:14.5px;font-weight:600;color:var(--mu)}.ask{font:600 clamp(19px,1.7vw,23px)/1.38 var(--serif);color:var(--ink)}.term{font:600 clamp(28px,3vw,38px)/1.15 var(--serif);color:var(--ink);margin:auto 0}
.gap{display:inline-block;min-width:4.2em;border-bottom:2.5px solid var(--act);line-height:1}
.ans{display:grid;gap:9px}.ans.two{grid-template-columns:1fr 1fr}.ans button{display:flex;align-items:center;gap:12px;min-height:50px;padding:7px 14px;border-radius:10px;border:1.5px solid var(--ln);background:var(--card);color:var(--ink);text-align:left;font:600 16.5px/1.25 var(--sans);transition:border-color .15s,background .15s}.ans kbd{flex:none;width:26px;height:26px;border-radius:7px;background:var(--soft);color:var(--act);font:700 13.5px/26px var(--sans);text-align:center}@media(hover:hover){.ans button:not(:disabled):hover{border-color:var(--act);background:var(--soft)}}.ans button:disabled{cursor:default}.ans .dim{color:var(--mu)}.ans .yes,.ans .me{border-color:var(--act);background:var(--soft)}.ans .no{border-color:var(--bad);background:var(--badbg)}.ans em{margin-left:auto;font-style:normal;font-size:14px;font-weight:700;color:var(--good);white-space:nowrap}.ans .no em{color:var(--bad)}
.fill{display:flex;gap:8px}.fill input{flex:1;min-height:50px;border-radius:10px;border:1.5px solid #8A8F9C;background:var(--card);padding:0 14px;font-size:18px;color:var(--ink)}.fill .btn{min-height:50px}
.res{font-weight:700;font-size:16.5px;color:var(--good)}.res.no{color:var(--bad)}.res span{color:var(--tx);font-weight:500}
.ft{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin-top:auto}.ft .pri{margin-left:auto;min-height:48px}.ft .lnk{color:var(--mu)}
.sc h4{font:600 19px/1.3 var(--serif)}.sc p{margin-top:3px;font-size:14.5px;color:var(--mu)}.sc blockquote{margin:16px 0 0;font:450 17.5px/1.62 var(--serif);color:var(--tx)}mark{background:#FFE58A;color:#1d2433;padding:1px 2px;border-radius:2px}
.mini{position:relative;width:150px;aspect-ratio:.69;margin:0 auto 18px;border-radius:2px 4px 4px 2px;overflow:hidden;box-shadow:0 14px 24px -10px rgba(50,36,10,.55),0 2px 4px rgba(50,36,10,.25)}.mini .fr{position:absolute;inset:0;width:100%;height:100%;transform:none}
.tabs{position:absolute;right:-27px;top:34px;display:grid;gap:7px}.tabs button{width:34px;height:clamp(30px,5.2vh,42px);padding:0 0 0 5px;border:0;border-radius:0 6px 6px 0;background:#C3D1E0;color:#14305C;font:700 14px var(--sans);box-shadow:2px 2px 5px -1px rgba(var(--shade),.4),inset 5px 0 5px -4px rgba(0,0,0,.28);transition:transform .25s var(--ez),background .25s;position:relative}.tabs button::after{content:"";position:absolute;inset:-5px -8px -5px 0}.tabs .r{background:#1672C4;color:#fff}.tabs .x{background:#C74E1E;color:#fff}.tabs .d{background:#7F9CC0;color:#fff;color:#0c1c38}.tabs .n{transform:translateX(7px);background:#28A9E0;color:#04121F}.tabs .n.r{background:#1672C4;color:#fff}.tabs .n.x{background:#C74E1E;color:#fff}
.clock{font:700 16px var(--sans);font-variant-numeric:tabular-nums;color:var(--ink);padding:0 4px}
@media(max-width:1000px){.desk{height:clamp(500px,calc(100svh - 196px),760px);border-radius:16px}.ob{left:calc(-100% + 26px);width:calc(200% - 68px);transform:none;margin-left:20px;bottom:40px;height:calc(100% - 58px)}.desk{--fy:calc(100% - 56px)}.pgc.L{display:none}.pgc.R{padding:20px 16px 0 30px;gap:11px}.pgc.R .ft{position:sticky;bottom:0;background:#fff;padding:10px 0 14px}.tabs{right:-30px;top:26px}.tabs button{width:31px}.tabs .n{transform:none}.sc.in{border-top:1px solid var(--ln);padding-top:10px}.sc.in blockquote{font-size:16px;margin-top:8px;line-height:1.5}.ans button{font-size:16px}.ob .rf,.ob .bs{display:none}}
/* results */
.fin{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);border:1px solid var(--ln);border-radius:20px;overflow:hidden;background:var(--card)}.fin .shelf{border:0;min-height:470px}.fin .row{z-index:1}.fin .pn{padding:30px 34px 26px;display:flex;flex-direction:column;gap:16px}.score{font:600 clamp(44px,4.6vw,62px)/1 var(--serif);color:var(--ink)}.pn h3{font:600 23px/1.25 var(--serif)}
.bars{display:grid;gap:13px}.bars button{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;border:0;background:none;padding:0;text-align:left;font-weight:600;color:var(--ink)}.bars span+span{font-weight:500;color:var(--mu)}.bars u{grid-column:1/-1;height:9px;border-radius:5px;background:var(--trk);overflow:hidden}.bars u b{display:block;height:100%;border-radius:5px;background:var(--act)}.bars .low u b{background:var(--low)}
.acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:auto}
.miss{margin-top:22px}.miss>h3{font:700 18px var(--disp);margin:0 4px 6px}.miss article{display:grid;grid-template-columns:12px minmax(0,1.4fr) minmax(0,1fr) 150px;align-items:center;gap:4px 20px;padding:16px 4px;border-top:1px solid var(--ln)}.miss article i{width:10px;height:46px;border-radius:2px}.miss b{color:var(--ink)}
@media(max-width:820px){.fin{grid-template-columns:1fr}.fin .shelf{min-height:310px}.fin .pn{padding:22px 18px}.miss article{grid-template-columns:12px minmax(0,1fr)}.miss article>:nth-child(n+3){grid-column:2}.acts .btn{flex:1 1 auto}}
*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}
.sq{color:var(--tx);font:500 16px/1.5 var(--sans);text-align:left}
.sq.dark{--disabled:#8FA3C1}#live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.sq{padding-top:8px}.hd{display:flex;align-items:center;gap:12px;min-height:44px;margin-bottom:14px}.hd h2{font:700 21px var(--disp);margin-right:auto}
.pre{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.pre button:disabled{opacity:.5;cursor:default}
/* anything that scrolls sideways: arrows, fades, drag */
.rail{position:relative}.ar{position:absolute;z-index:4;display:grid;place-items:center;width:48px;height:48px;border-radius:50%;border:1px solid var(--ln);background:var(--card);color:var(--act);box-shadow:0 6px 18px -4px rgba(var(--shade),.45)}.ar svg{width:24px;height:24px}.ar.pv{left:12px}.ar.nx{right:12px}@media(hover:hover){.ar:hover{background:var(--soft)}}
.shelf .ar{top:calc(var(--fy)*.56)}.crail .ar{width:38px;height:38px;top:calc(50% - 19px)}.crail .ar svg{width:19px;height:19px}.crail .ar.pv{left:6px}.crail .ar.nx{right:6px}
.scr,.crs{scrollbar-width:none;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}.scr::-webkit-scrollbar,.crs::-webkit-scrollbar{display:none}.drag{cursor:grabbing;user-select:none}.drag *{cursor:grabbing!important}
.ml>.crs{-webkit-mask:linear-gradient(90deg,transparent,#000 56px);mask:linear-gradient(90deg,transparent,#000 56px)}.mr>.crs{-webkit-mask:linear-gradient(270deg,transparent,#000 56px);mask:linear-gradient(270deg,transparent,#000 56px)}.ml.mr>.crs{-webkit-mask:linear-gradient(90deg,transparent,#000 56px calc(100% - 56px),transparent);mask:linear-gradient(90deg,transparent,#000 56px calc(100% - 56px),transparent)}
.crail{border:1px solid var(--ln);border-bottom:0;border-radius:18px 18px 0 0;background:var(--card);overflow:hidden}.crs{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(210px,1fr);overflow-x:auto}.one .shelf,.one .lst{border-top:1px solid var(--ln);border-radius:18px 18px 0 0}
/* the shelf: every book has its own camera, so scrolling only moves finished pictures */
.scr{position:relative;z-index:1;overflow-x:auto;overflow-y:hidden}.sl{position:absolute;left:0;top:0;width:0;height:100%;transition:transform .6s var(--ez)}.now .sl,.now .bk,.now .addb{transition:none!important}
.scn{position:absolute;left:0;top:var(--fy);width:0;height:0;perspective:2300px;perspective-origin:0 -620px;transform-style:flat}
.mir{position:absolute;left:-170px;width:340px;top:calc(var(--fy) - 4px);height:92px;overflow:hidden;opacity:var(--mir);-webkit-mask:linear-gradient(#000,transparent);mask:linear-gradient(#000,transparent);pointer-events:none}.mir>div{position:absolute;left:170px;top:4px;width:0;height:0;perspective:2300px;perspective-origin:0 -620px}
.bk{position:absolute;width:0;height:0;transform-style:preserve-3d;transition:transform .6s var(--ez);transform:rotateX(-4deg) translate3d(0,var(--up,0px),var(--z,0px)) rotateY(var(--ry));cursor:pointer}.mir .bk{transform:rotateX(-4deg) translate3d(0,calc(-1*var(--up,0px)),var(--z,0px)) scaleY(-1) rotateY(var(--ry))}
.bk>*{position:absolute;backface-visibility:hidden}
.bd{left:calc(var(--t)/-2);top:calc(-1*var(--h));width:var(--t);height:var(--h);background:var(--c)}
.st{top:calc(-1*var(--h));height:var(--h);overflow:hidden;background:var(--c)}.st b{writing-mode:vertical-rl;font:600 var(--fs)/1 var(--serif);white-space:nowrap}
.mir .fr::after,.mir .fr::before{display:none}.fin .sl{position:absolute}.off .fr,.off .st,.off .tp,.off .pg,.off .bd{filter:saturate(.3) brightness(.94)}
.cap{position:absolute;left:0;top:calc(var(--fy) + 30px);transform:translateX(-50%);text-align:center}.cap>button:first-child{margin:0 auto}.cap>div{display:flex;flex-direction:column;align-items:center}
.cap>button>span:last-child{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}.cap>button:disabled{cursor:default}.cap>button:disabled .ck{display:none}
.cap small,.sb small{font-size:14px;line-height:1.35;color:var(--tx);font-weight:500}.cap small.warn,.sb small.warn{color:var(--bad)}progress{width:100px;height:5px;accent-color:var(--act);display:block;margin:5px auto 0}.sb progress{margin:5px 0 0}
.addb{position:absolute;left:0;top:calc(var(--fy)*.26);border:2px dashed var(--mu);border-radius:6px;background:none;color:var(--ink);font:700 15px/1.3 var(--sans);display:grid;place-content:center;justify-items:center;gap:8px;padding:8px;transition:transform .6s var(--ez)}.addb svg{width:26px;height:26px}
.empty{position:absolute;z-index:2;left:24px;right:24px;top:calc(var(--fy) + 34px);text-align:center;pointer-events:none}.empty h3{font:700 18px var(--disp)}.empty p{max-width:460px;margin:4px auto 0}
.tools{position:absolute;z-index:3;right:14px;top:12px;display:flex;align-items:center;gap:8px}.cnt{font-size:14.5px;font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums;margin-right:4px}.cnt:empty{display:none}
.lst{border:1px solid var(--ln);border-bottom:0;background:var(--card);padding:6px 16px 16px;max-height:560px;overflow:auto}.crail+#sh .lst,.crail+#sh .shelf{border-top:1px solid var(--ln)}.lst .tools{position:static;justify-content:flex-end;padding:8px 0}.lst>div:not(.tools){display:grid;grid-template-columns:minmax(0,1fr) 120px 210px;align-items:center;gap:14px;border-top:1px solid var(--ln);min-height:58px}.lst .sb{display:flex;flex-direction:column;align-items:flex-start;padding:6px 0}.lst .sb small+small{display:none}.lst .it{display:flex;align-items:center;gap:12px;border:0;background:none;text-align:left;min-height:52px;font-weight:700;color:var(--ink);padding:0}.lst .sw{flex:none;width:9px;height:34px;border-radius:2px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}.lst .it:disabled{cursor:default;color:var(--mu)}.lst>.btn{margin-top:8px}
.nx3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin-top:20px}.nx3:empty{display:none}.nx3 div{padding:2px 22px;border-left:1px solid var(--ln)}.nx3 div:first-child{padding-left:4px;border-left:0}.nx3 h3{font:700 15.5px var(--disp)}.nx3 p{font-size:15px;margin:3px 0 4px}
.pop h3:not(:first-child){margin-top:16px}.pk{display:flex;align-items:baseline;gap:12px;margin-top:12px}.pk b{flex:1;color:var(--ink);line-height:1.3}.opt{min-width:0}.opt:disabled{opacity:.5;cursor:default}.opt>span:nth-child(2){overflow-wrap:anywhere}
/* the open book: white pages */
.ob>svg{position:absolute;inset:-1.2% -1.4% -1.6%;width:102.8%;height:102.8%;overflow:visible;shape-rendering:geometricPrecision}.ob .rf{inset:100.9% auto auto -1.4%;transform:scaleY(-1);opacity:var(--mir);-webkit-mask:linear-gradient(transparent 84%,#000);mask:linear-gradient(transparent 84%,#000)}
.pgc{position:absolute;top:0;bottom:0;display:flex;flex-direction:column;gap:13px;padding:30px 34px 22px;--card:#fff;--ln:#CFDAE6;--ink:#10284F;--tx:#22314A;--mu:#51617A;--act:#0B6FAF;--on:#fff;--soft:#E8F3FB;--bad:#A93C10;--badbg:#FDEFE8;--good:#0B6FAF;color:var(--tx);color-scheme:light;transition:opacity .18s;overflow:auto;scrollbar-width:none}.pgc::-webkit-scrollbar{display:none}
.ask.long{font-size:clamp(17px,1.45vw,19.5px)}.term.long{font-size:clamp(21px,2vw,27px)}.ask,.term,.sc,.ans span{overflow-wrap:break-word}@media(max-width:1000px){.ans.two:has(:disabled){grid-template-columns:1fr}.pgc.R{bottom:2.6%}}.bk1{margin-top:14px!important}
.plate{margin:auto;text-align:center;max-width:290px}.plate .mini{position:relative;width:auto;height:210px;margin:0 auto 18px;box-shadow:0 14px 26px -10px rgba(16,38,78,.5),0 2px 4px rgba(16,38,78,.22)}.mini svg{position:absolute;inset:0;width:100%;height:100%}
.tabs button{display:grid;place-items:center}
.sheet{position:absolute;left:50%;top:0;width:50%;height:100%;transform-style:preserve-3d;transform:rotateY(var(--r,0deg));transform-origin:0 50%;pointer-events:none;display:none;will-change:transform}.sheet.go1{display:block}.sheet div{position:absolute;left:100%;top:0;width:100%;height:100%;transform-origin:0 50%;transform-style:preserve-3d;transform:rotateY(var(--d,0deg))}.sheet>div{left:0;width:10.02%}
.sheet i{position:absolute;inset:0 -.6px 0 0;backface-visibility:hidden;background:linear-gradient(#fff,#fff) 0 0/100% 58px no-repeat,linear-gradient(#fff,#fff) 0 100%/100% 70px no-repeat,linear-gradient(rgba(36,64,107,.1) 0 3px,transparent 3px) 0 0/100% 23px,#fff}.sheet i+i{transform:rotateY(180deg)}.sheet i::after{content:"";position:absolute;inset:0;background:#24406B;opacity:var(--k,0)}
@media(max-width:700px){.dock .go{bottom:calc(61px + env(safe-area-inset-bottom));padding-bottom:10px}.note{padding-bottom:70px!important}.crs{grid-auto-columns:184px}.crs button{padding:10px 12px}.crail{border-radius:14px 14px 0 0}.pre{flex-wrap:nowrap;overflow-x:auto;margin-inline:-12px;padding-inline:12px;scrollbar-width:none;width:calc(100% + 24px);flex:none}.pre::-webkit-scrollbar{display:none}.pre button{white-space:nowrap;flex:none}.pop{position:fixed;left:0;right:0;bottom:0;width:auto;max-height:76svh;border-radius:18px 18px 0 0;padding:20px 20px 28px;z-index:40}.nx3{grid-template-columns:1fr;gap:14px}.nx3 div{border:0;padding:0 4px}.lst>div:not(.tools){grid-template-columns:minmax(0,1fr);gap:0;padding-bottom:8px}.lst .hm{display:none}.lst .sb{padding:0 0 4px 41px}.tools .cnt{margin-right:auto}.tools{left:14px}.tools .cnt+button{margin-left:auto}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
`;
})(window);
