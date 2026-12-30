/* Study Campus: Quiz me (approved designs "Quiz Studio" and "Focus Room", Sarmad, 23 Dec 2026).
 *
 * Quiz Studio (#/learn): today's questions, the material to study from, and a quiz builder.
 * Focus Room: one question at a time over the whole window, then the sentence and page the answer came from.
 *
 * Questions come from studyhq-quiz-logic.js (reads a file, finds the facts) and studyhq-quiz-engine.js (makes and
 * checks the questions): fixed rules, no AI, no service. A PDF is read once in this browser and the result is kept
 * on this device (IndexedDB). Answers are saved like every other Quiz me answer (study_card_states, study_activity),
 * one card per fact. The quizzes themselves, finished or not, are kept on this device, per account.
 * Both views live in shadow roots: their styles and the site's styles cannot touch each other. */
(function (root) {
  'use strict';
  var L = root.StudyQuizLogic, Q = root.QuizEngine, api, S, H, host = null, page = null, roomHost = null, rm = null;
  var MAXPAGES = 1200, OWN = {};                       // OWN: what is known about each source: { s: wait|read|ok|bad, go, d, why }
  var st = { s: 'setup', c: null, sel: null, off: {}, mode: 'practice', n: 10, mins: 10, types: ['choice', 'tf', 'blank', 'match', 'card'], level: 'Standard', view: 'list', chap: '', more: false, src: false, find: '', tab: 'past', touched: false, bankn: 8, zoom: 1 };
  var P = null, cur = null, ui = {}, res = [], courses = [], made = {}, opened = false, queue = [], busy = null;
  var calm = matchMedia('(prefers-reduced-motion:reduce)');
  function $(s, e) { return (e || page).querySelector(s); }
  function $$(s, e) { return Array.prototype.slice.call((e || page).querySelectorAll(s)); }
  function E(s) { return api.esc(s == null ? '' : s); }
  function T(s, v) { return api.T('quiz.' + s.toLowerCase().replace(/\{\{\w+\}\}/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 48), s, v); }
  function N(n, one, many) { return n === 1 ? T(one) : T(many, { n: n }); }
  function small() { return innerWidth <= 700; }
  function bookH() { return small() ? 190 : 220; }
  function svg(p) { return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="' + p + '"/></svg>'; }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function flip(a, v) { var i = a.indexOf(v); if (i < 0) a.push(v); else a.splice(i, 1); }
  function today() { return H.iso(new Date()); }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  var CK = '<span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>', PLUS = 'M12 5v14M5 12h14';
  var IC = { practice: 'M7 5l12 7-12 7z', cards: 'M4 8h12v11H4zM8 8V5h12v11h-4', missed: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5', exam: 'M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9v4l2.5 2M9.5 2.5h5', left: 'M15 5l-7 7 7 7', ok: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6 6l12 12M18 6L6 18', flag: 'M6 21V4h11l-2 4 2 4H6' };
  function TY() { return { choice: T('Multiple choice'), tf: T('True or false'), blank: T('Fill in the blank'), match: T('Matching'), card: T('Flashcards') }; }
  function btn(act, label, two, more) { return '<button type="button" class="btn' + (two ? ' two' : '') + '" data-act="' + act + '"' + (more || '') + '>' + label + '</button>'; }

  /* ---------------------------------------------------------------- what is kept on this device, per account */
  function key() { return 'quiz:' + (S.uid || 'demo'); }
  function load() { P = api.lib.recall(key()) || {}; P.sessions = P.sessions || []; P.goal = P.goal || 5; P.bad = P.bad || []; }
  function save() { P.sessions = P.sessions.slice(-15); api.lib.remember(key(), P); }

  /* ---------------------------------------------------------------- what there is to quiz from */
  // Word files, slides and pasted text are saved as notes marked library.quizDoc; the notes of one file are one source.
  function gather() {
    var all = root.StudyLibrary.items(api), out = [], notes = {}, docs = {}, skipped = 0;
    all.forEach(function (it) {
      var lb = it.row && it.row.library || {};
      if (it.kind === 'note' && lb.quizDoc) { (docs[lb.quizDoc] = docs[lb.quizDoc] || []).push(it); return; }
      if (it.kind === 'note') { (notes[it.ck] = notes[it.ck] || { course: it.course, list: [] }).list.push(it); return; }
      if (!it.file || it.mime !== 'application/pdf') { skipped++; return; }
      out.push({ id: it.key, it: it, title: it.title, type: it.type, ck: it.ck, course: it.course, file: it.file, pages: it.pages });
    });
    function cardsOf(list, part) { var c = []; list.forEach(function (n, i) { n.cards.forEach(function (k) { var gap = k.kind === 'cloze' && k.back.split(' ').length <= 3; c.push({ id: k.id, card: k.id, type: gap ? 'blank' : 'card', q: k.front, a: k.back, lead: gap ? 'Fill the gap.' : '', part: part(i, n) }); }); }); return c; }
    Object.keys(notes).forEach(function (ck) {
      var g = notes[ck], list = g.list.filter(function (n) { return n.body || n.cards.length; }); if (!list.length) return;
      var sig = list.map(function (n) { return n.key + hash(n.body) + n.title; }).join('|'), id = 'notes:' + (ck || '-'), o = OWN[id];
      if (!o || o.sig !== sig) { OWN[id] = { s: 'ok', sig: sig, d: L.digestNotes(list.map(function (n) { return { title: n.title, body: n.body }; })) }; made = {}; }
      out.push({ id: id, notes: list, title: g.course ? T('{{c}} notes', { c: g.course }) : T('My notes'), type: 'notes', ck: ck, course: g.course, pages: 0, cards: cardsOf(list, function (i) { return i; }) });
    });
    Object.keys(docs).forEach(function (k) {
      var list = docs[k].sort(function (a, b) { return (a.row.library.quizPart || 0) - (b.row.library.quizPart || 0); }), id = 'doc:' + k, sig = list.map(function (n) { return n.key + hash(n.body); }).join('|'), o = OWN[id];
      if (!o || o.sig !== sig) { var d = root.QuizFiles.digest(list.map(function (n) { return n.body; }).join('\n')); OWN[id] = { s: d.english || list.some(function (n) { return n.cards.length; }) ? 'ok' : 'bad', why: 'lang', sig: sig, d: d }; made = {}; }
      out.push({ id: id, doc: list, notes: list, title: list[0].row.library.quizName || list[0].title, type: 'doc', ck: list[0].ck, course: list[0].course, pages: 0, cards: cardsOf(list, function () { return -1; }) });
    });
    res = out; res.skipped = skipped;
    courses = S.courses.list.map(function (c) { return { key: c.key, label: c.label }; });
    if (out.some(function (r) { return !r.ck; })) courses.push({ key: '', label: T('No course') });
    out.forEach(function (r) { if (r.ck && !courses.some(function (c) { return c.key === r.ck; })) courses.push({ key: r.ck, label: r.course }); });
    if (st.c === null || !courses.some(function (c) { return c.key === st.c; })) { var last = api.lib.recall('quizcourse'), w = courses.filter(function (c) { return c.key === last && of(c.key).length; })[0] || courses.filter(function (c) { return of(c.key).length; })[0] || courses[0]; st.c = w ? w.key : ''; }
    var was = st.sel; st.sel = st.sel ? st.sel.filter(byId) : [];
    var known = st.known || {}; res.forEach(function (r) { if (!known[r.id] && st.sel.indexOf(r.id) < 0) st.sel.push(r.id); known[r.id] = 1; }); st.known = known; if (!was || res.length !== st.count) made = {}; st.count = res.length;
    plan();
  }
  function of(ck) { return res.filter(function (r) { return r.ck === ck; }); }
  function byId(id) { return res.filter(function (r) { return r.id === id; })[0]; }
  function info(r) { return OWN[r.id] || { s: 'wait' }; }
  function usable(r) { var o = info(r); return o.s !== 'bad' && !(o.s === 'ok' && !can(r)); }
  function chosen() { return of(st.c).filter(function (r) { return st.sel.indexOf(r.id) >= 0 && usable(r); }); }
  function shelfList() { var f = st.find.toLowerCase(); return of(st.c).filter(function (r) { return !f || r.title.toLowerCase().indexOf(f) >= 0; }).sort(function (a, b) { return usable(b) - usable(a); }); }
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
  function digest(pages, total) {
    return new Promise(function (ok, no) {
      if (worker === null) { try { worker = new Worker(new URL('studyhq-quiz-logic.js?v=1', document.baseURI)); worker.onmessage = function (e) { var j = jobs[e.data.id]; delete jobs[e.data.id]; if (j) e.data.error ? j[1](new Error(e.data.error)) : j[0](e.data.d); }; worker.onerror = function () { var all = jobs; jobs = {}; worker = false; Object.keys(all).forEach(function (k) { all[k][2](); }); }; } catch (e) { worker = false; } }
      function here() { try { ok(L.digest(pages, total)); } catch (e) { no(e); } }
      if (!worker) return here();
      jobs[++jobNo] = [ok, no, here]; worker.postMessage({ id: jobNo, pages: pages, total: total });
    });
  }
  // One reader for all files: starting a new one for each PDF cost more than reading most of them.
  var reader = null;
  async function pump() {
    if (busy || !opened || !host || !host.isConnected || (navigator.connection && navigator.connection.saveData && !st.force)) return;
    var r = queue.shift(); if (!r) { if (reader) { reader.destroy(); reader = null; } return; } busy = r; var doc = null, o = OWN[r.id] = { s: 'read', go: 0 }; tick(r);
    try {
      var lib = await root.StudyPdf.load(), bytes = await api.lib.bytes(r.file); if (!bytes) throw new Error('no file');
      if (!reader) reader = new lib.PDFWorker();
      doc = await lib.getDocument({ data: new Uint8Array(bytes), worker: reader, enableXfa: false, isEvalSupported: false }).promise;
      var n = Math.min(doc.numPages, MAXPAGES), pages = [], at = 0;
      for (var p = 1; p <= n; p++) {
        if (!byId(r.id)) throw new Error('gone');
        var pg = await doc.getPage(p), tc = await pg.getTextContent(); pg.cleanup();
        pages.push({ n: p, items: tc.items.filter(function (i) { return i.str !== undefined; }).map(function (i) { return { s: i.str, x: i.transform[4], y: i.transform[5], h: Math.round(Math.hypot(i.transform[2], i.transform[3]) * 10) / 10, w: i.width, f: i.fontName }; }) });
        o.go = p / n; if (Date.now() - at > 300) { at = Date.now(); tick(r); }
      }
      var d = await digest(pages, doc.numPages); OWN[r.id] = judge(d);
      if (S.uid) store('readwrite', function (x) { x.put(d, cacheKey(r)); }).catch(function () { /* read again next time */ });
      if (r.file.pages !== doc.numPages) api.lib.setPages(r.file, doc.numPages).then(function () { r.pages = r.file.pages; tick(r); }, function () { /* only the page count */ });
    } catch (e) { OWN[r.id] = { s: 'bad', why: e && e.name === 'PasswordException' ? 'lock' : e && e.name === 'InvalidPDFException' ? 'broken' : 'net' }; }
    try { if (doc) doc.loadingTask.destroy(); } catch (e) { /* closed */ }
    busy = null; made = {}; tick(r, true); pump();
  }
  function whyBad(r) { var w = info(r).why; return w === 'scan' ? T('No readable text. It may be a scan.') : w === 'lang' ? T('Not in English. Quiz me reads English for now.') : w === 'lock' ? T('Locked with a password.') : w === 'broken' ? T('This file is damaged.') : T('Could not be read.'); }

  /* ---------------------------------------------------------------- questions and results */
  // All questions of one course, built together so wrong answers can come from a neighbouring source.
  function built(ck) {
    var k = ck + '|' + st.level; if (made[k]) return made[k];
    var src = of(ck).filter(function (r) { return info(r).s === 'ok'; }).map(function (r) { return { id: r.id, facts: info(r).d.facts, cards: r.cards }; }), b = src.length ? Q.build(src, { level: st.level, seed: 7 }) : { list: [], left: [], merged: 0 };
    b.list = b.list.filter(function (q) { return !bad(q); }); return (made[k] = b);
  }
  function bank(ck) { return built(ck).list; }
  function bad(q) { var r = byId(q.src), l = r && r.it && (r.it.row.library || {}).qbad; return P.bad.some(function (x) { return x.id === q.id; }) || (Array.isArray(l) && l.indexOf(q.id.slice(q.src.length + 1)) >= 0); }
  function factsOf(r) { return uniq(bank(r.ck).filter(function (q) { return q.src === r.id && q.type !== 'match'; }).map(function (q) { return q.fact; })); }
  function can(r) { var k = 'n|' + r.id; if (made[k] === undefined) made[k] = factsOf(r).length; return made[k]; }
  function cid(q) { return q.card || factId(q.fact); }
  function factId(f) { var i = f.indexOf('|'), s = f.slice(0, i); return (s.length > 60 ? hash(s) : s) + ':' + hash(f.slice(i + 1)); }
  function state(q) { return S.cardStates[cid(q)]; }
  // The daily rule moves a question once a day. What was put right later the same day no longer counts as missed.
  function fixed() { if (made.fix) return made.fix; var o = {}, d = new Date().toDateString(); P.sessions.forEach(function (s) { s.qs.forEach(function (q, i) { var a = s.ans[i]; if (!a || a.skip || new Date(a.at).toDateString() !== d || (s.mode === 'exam' && !s.done)) return; (a.pairs || [{ fact: q.fact, right: a.right }]).forEach(function (p) { if (!o[p.fact] || o[p.fact].at <= a.at) o[p.fact] = { at: a.at, right: p.right }; }); }); }); return (made.fix = o); }
  function missed(q) { var f = fixed()[q.fact]; if (f) return !f.right; var s = state(q); return !!s && s.box <= 1 && (s.right || 0) < (s.reviews || 0); }
  function seen(q) { return !!state(q) || !!fixed()[q.fact]; }
  function due(q) { var s = state(q); return !!s && !s.dismissed && s.due <= today() && !fixed()[q.fact]; }
  function partOf(q) { var r = byId(q.src), d = r && info(r).d; return (d && d.parts[q.part] || '').replace(/\s+#[^\s#]+/g, ''); }
  function topic(q) { var r = byId(q.src); return partOf(q) || (r ? r.title : q.from || ''); }
  function where(q) { var r = byId(q.src), t = r ? r.title : q.from || ''; return q.page ? t + ', ' + (r && (r.type === 'slide' || r.type === 'doc') ? T('slide {{n}}', { n: q.page }) : T('page {{n}}', { n: q.page })).replace(' ', '\u00a0') : t; }
  function pool(mode) {
    mode = mode || st.mode; var on = chosen().map(function (r) { return r.id; }), ty = mode === 'cards' ? ['card'] : mode === 'exam' ? st.types.filter(function (t) { return t !== 'card'; }) : st.types;
    return bank(st.c).filter(function (q) { return on.indexOf(q.src) >= 0 && ty.indexOf(q.type) >= 0 && (st.off[q.src] || []).indexOf(q.part) < 0 && (mode !== 'missed' || (q.type !== 'match' && missed(q))); });
  }
  function count(l) { return uniq(l.map(function (q) { return q.fact; })).length; }
  function choose(l, n) { var h = {}; l.forEach(function (q) { if (seen(q)) h[q.fact] = { last: !missed(q) }; }); return Q.pick(l, n, { seed: Date.now() % 1e9, stats: h }); }
  // Today: what was missed or is due again, then new questions, up to the student's own daily number.
  function daily() {
    var l = bank(st.c).filter(function (q) { return q.type !== 'match'; }), old = l.filter(due), day = +today().replace(/-/g, ''), h = {}; old.forEach(function (q) { h[q.fact] = { last: !missed(q) }; });
    var qs = Q.pick(old, P.goal, { seed: day, stats: h }), n = qs.length, fresh = n < P.goal ? Q.pick(l.filter(function (q) { return !seen(q); }), P.goal - n, { seed: day }) : [], m = qs.filter(missed).length;
    return { qs: qs.concat(fresh).sort(function (a, b) { return (b.type === 'choice') - (a.type === 'choice'); }), miss: m, due: n - m, fresh: fresh.length, wait: count(old) - n };
  }
  function doneToday() { var d = new Date().toDateString(); return P.sessions.some(function (s) { return s.daily && s.done && s.ck === st.c && new Date(s.at).toDateString() === d; }); }
  var saving = Promise.resolve(), told = 0;
  function record(q, a) { // one answer a day moves a question; repeating a missed one straight away does not
    (a.pairs || [{ fact: q.fact, right: a.right, id: cid(q) }]).forEach(function (p) {
      var id = p.id || factId(p.fact), s = S.cardStates[id]; if (p.right && s && s.last === today()) return;
      saving = saving.then(function () { return api.lib.grade(id, p.right); }).catch(function () { if (!told) { told = 1; api.toast(T('Your answers could not be saved. Check your connection.')); } });
    });
  }

  /* ---------------------------------------------------------------- the bookshelf (optional view) */
  function look(r) {
    if (r.look) return r.look;
    if (r.notes) { var c = r.ck ? api.colorOf(r.ck) : '#0F2460', t = r.notes.slice(0, 7).map(function (n, i) { return '<text x="26" y="' + (176 + i * 34) + '" font-family="Source Sans 3" font-weight="600" font-size="17" fill="#33486A">' + E(n.title.length > 27 ? n.title.slice(0, 26) + '…' : n.title) + '</text><path d="M26 ' + (184 + i * 34) + 'H276" stroke="#BFD6EA"/>'; }).join('');
      var svgN = '<svg viewBox="0 0 306 450" preserveAspectRatio="none" aria-hidden="true"><rect width="306" height="450" fill="#FFFEFA"/><rect width="306" height="118" fill="' + c + '"/><text x="26" y="62" font-family="Source Serif 4" font-weight="600" font-size="30" fill="#fff">' + E((r.course || T('My')).slice(0, 16)) + '</text><text x="26" y="94" font-family="Source Serif 4" font-weight="600" font-size="24" fill="#fff">' + E(r.doc ? T('Text') : T('Notes')) + '</text>' + t + '</svg>';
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
  function arrows() { return '<button type="button" class="ar pv" data-act="by" data-v="-1" aria-label="' + E(T('Scroll left')) + '" hidden>' + svg('M15 5l-7 7 7 7') + '</button><button type="button" class="ar nx" data-act="by" data-v="1" aria-label="' + E(T('Scroll right')) + '" hidden>' + svg('M9 5l7 7-7 7') + '</button>'; }
  function shelf() {
    var rs = shelfList(), Hh = bookH(), up = small() ? 74 : 56;
    return '<div class="shelf now rail" style="--fy:' + (Hh + up) + 'px;--sh2:' + (Hh + up + 150) + 'px"><output class="cnt" aria-live="off"></output><div class="scr"><div class="row">' + rs.map(function (r) { return '<div class="sl" data-slot="' + E(r.id) + '"><div class="cap"></div></div>'; }).join('') +
      '<button type="button" class="addb" data-act="add" style="height:' + Math.round(Hh * .74) + 'px">' + svg(PLUS) + E(T('Add material')) + '</button></div></div>' + arrows() + '</div>';
  }
  // Where each book stands. Runs on every change; the browser animates the difference.
  var slots = [];
  function place() {
    var row = $('.shelf .row'); if (!row ) return;
    var rs = shelfList(), Hh = bookH(), W = $('.shelf .scr').clientWidth, capMin = small() ? 132 : 156, rad = Math.PI / 180, aw = 108;
    slots = rs.map(function (r) { var z = size(r, Hh), on = st.sel.indexOf(r.id) >= 0, y = on ? 27 : z.thin ? 52 : 62; return { r: r, on: on, y: y, w: Math.max(capMin, z.w * Math.cos(y * rad) + z.t * Math.sin(y * rad) + 26) }; });
    var tot = slots.reduce(function (a, s) { return a + s.w; }, 0) + aw + 44, g = Math.max(0, Math.min(34, (W - tot) / (slots.length + 1))), full = Math.max(W, tot + g * slots.length), x = (full - (tot - 44 + g * slots.length)) / 2; row.style.width = full + 'px';
    var els = {}; $$('.sl', row).forEach(function (e) { els[e.dataset.slot] = e; });
    slots.forEach(function (s) {
      s.x = x + s.w / 2; x += s.w + g; var e = s.e = els[s.r.id]; if (!e) return;
      e.style.transform = 'translateX(' + s.x.toFixed(1) + 'px)'; e.style.setProperty('--ry', s.y + 'deg'); e.style.setProperty('--z', s.on ? '26px' : '-24px'); e.classList.toggle('sel', s.on); e.classList.toggle('off', !usable(s.r));
      var c = $('.cap', e), foc = page.parentNode.activeElement, had = foc && c.contains(foc) && foc.dataset.v; c.style.width = s.w - 8 + 'px';
      c.innerHTML = '<button type="button" data-act="res" data-v="' + E(s.r.id) + '" aria-pressed="' + s.on + '" title="' + E(s.r.title) + '"' + (usable(s.r) ? '' : ' disabled') + '>' + CK + '<span>' + E(s.r.title) + '</span></button><div data-sub="' + E(s.r.id) + '">' + sub(s.r) + '</div>'; if (had) c.firstChild.focus({ preventScroll: true });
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
  function settle() { requestAnimationFrame(function () { requestAnimationFrame(function () { var s = $('.shelf'); if (s) s.classList.remove('now'); }); }); }
  function sub(r) { // the line under a title on the shelf
    var o = info(r); if (o.s === 'bad') return '<small class="warn">' + E(whyBad(r)) + '</small>';
    if (o.s === 'read') return '<small>' + E(T('Reading, {{n}}%', { n: Math.round(o.go * 100) })) + '</small>'; if (o.s === 'wait') return '<small>' + E(T('Waiting to be read')) + '</small>';
    var n = can(r); return n ? '<small>' + E(N(n, '1 fact', '{{n}} facts')) + '</small>' : '<small class="warn">' + E(T('No clear terms or definitions found.')) + '</small>';
  }

  /* ---------------------------------------------------------------- Quiz Studio */
  function lead(q) { return q.lead ? T(q.lead) : q.type === 'card' ? T('Do you know this?') : ''; }
  function gap(s) { return E(s).replace('_____', '<span class="gap" role="img" aria-label="' + E(T('blank')) + '"></span>'); }
  function openOne() { return P.sessions.filter(function (s) { return !s.done && s.ck === st.c && s.qs.some(function (q) { return byId(q.src); }); }).pop(); }
  function at1(s) { var i = s.ans.findIndex(function (a, k) { return k >= s.i && !a; }); return i < 0 ? s.i : i; }
  function when(t) { var d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5), h = api.fmtTime ? api.fmtTime(new Date(t)) : new Date(t).toTimeString().slice(0, 5); return d === 0 ? T('today at {{h}}', { h: h }) : d === 1 ? T('yesterday at {{h}}', { h: h }) : T('on {{d}}', { d: api.fmt(new Date(t), { day: 'numeric', month: 'long' }) }); }
  function examIn(k) { var x = S.exams.map(function (e) { return { k: H.courseKey(e.course_code || e.title), n: api.daysUntil(H.parseDay(e.exam_date)) }; }).filter(function (e) { return e.k === k && e.n >= 0; }).sort(function (a, b) { return a.n - b.n; })[0]; return x ? x.n === 0 ? T('exam today') : N(x.n, 'exam tomorrow', 'exam in {{n}} days') : ''; }
  function setup() {
    $('#main').innerHTML = (courses.length > 1 ? '<div class="courses" role="group" aria-label="' + E(T('Course')) + '">' + courses.map(function (c) { var x = examIn(c.key); return '<button type="button" data-act="course" data-v="' + E(c.key) + '" aria-pressed="' + (c.key === st.c) + '">' + E(c.label) + (x ? '<small>' + E(x) + '</small>' : '') + '</button>'; }).join('') + '</div>' : '') + '<div id="hero"></div><div id="body"></div>'; parts();
  }
  function parts() {
    if (!of(st.c).length) { $('#hero').innerHTML = '<section class="none"><h2>' + E(T('Add something to study from')) + '</h2><p>' + E(T('A PDF, Word file, set of slides or a page of notes is enough. The questions are made in your browser, at no cost, and each one shows the sentence it came from.')) + '</p>' + btn('add', svg(PLUS) + E(T('Add material'))) + btn('write', E(T('Write your own question')), 1) + '</section>'; $('#body').innerHTML = ''; return; }
    $('#hero').innerHTML = hero();
    $('#body').innerHTML = '<div class="cols' + (st.src ? ' open' : '') + '"><section class="mat" aria-labelledby="s-h"><div class="bar"><h2 id="s-h">' + E(T('Study from')) + '</h2><div class="seg" role="group" aria-label="' + E(T('View')) + '"><button type="button" data-act="view" data-v="list" aria-pressed="' + (st.view === 'list') + '">' + E(T('List')) + '</button><button type="button" data-act="view" data-v="shelf" aria-pressed="' + (st.view === 'shelf') + '">' + E(T('Bookshelf')) + '</button></div></div><div class="bar">' + (of(st.c).length > 5 ? '<label class="fnd"><span class="sr">' + E(T('Find material')) + '</span><input type="search" id="find" placeholder="' + E(T('Find material')) + '" value="' + E(st.find) + '"></label>' : '<span></span>') + btn('add', svg(PLUS) + E(T('Add material')), 1) + '</div><div id="sh"></div></section><section id="build" aria-labelledby="b-h">' + build() + '</section></div><section class="low" id="low">' + low() + '</section><p class="low2 soft small">' + E(T('Made by fixed rules from your own material, not by AI. English texts only for now.')) + '</p>';
    material();
  }
  function hero() {
    var op = openOne(), d = daily(), more = !op && doneToday(), q = op ? op.qs[at1(op)] : d.qs[0], o = q && (q.type === 'choice' || q.type === 'tf') ? q.o || ['True', 'False'] : null, wait = of(st.c).filter(function (r) { return /wait|read/.test(info(r).s); });
    if (!q) return '<section class="daily"><div class="q"><h2>' + E(wait.length ? T('Reading your material') : T('Nothing to ask yet')) + '</h2><p class="wy">' + E(wait.length ? T('The first question appears here as soon as one file is ready.') : T('No sentence in this course could be turned into a fair question yet. Add another text, or write your own questions.')) + '</p></div></section>';
    return '<section class="daily" aria-label="' + E(op ? T('Your open quiz') : T('Daily practice')) + '"><div class="q"><p>' + E(op ? op.title + ', ' + T('question {{a}} of {{n}}', { a: at1(op) + 1, n: op.qs.length }) : more ? T('Today’s practice is done. If you want more, start here') : T('Daily practice, question 1 of {{n}}', { n: d.qs.length })) + '. ' + E(lead(q)) + '</p><h2>' + (q.type === 'match' ? E(T('Match four terms to their meanings.')) : gap(q.q)) + '</h2>' + (o ? '<div class="o">' + o.map(function (x, i) { return '<button type="button" data-act="' + (op ? 'onward' : 'first') + '" data-v="' + E(x) + '"><kbd>' + (i + 1) + '</kbd>' + E(q.type === 'tf' ? T(x) : x) + '</button>'; }).join('') + '</div>' : '') + '</div><div class="side">' +
      (op ? '<div><div class="n">' + E(T('{{a}} of {{n}}', { a: op.ans.filter(Boolean).length, n: op.qs.length })) + '</div><p>' + E(T('answered. Started {{w}}.', { w: when(op.at) })) + '</p></div>' + btn('resume', E(T('Continue')), 0, ' data-v="' + op.id + '"') + (d.qs.length ? '<button type="button" class="lnk small" data-act="daily">' + E(T('Start today’s {{n}} instead', { n: d.qs.length })) + '</button>' : '') :
        '<div><div class="n">' + d.qs.length + '</div><p>' + E(more ? T('more, if you like') : d.qs.length === 1 ? T('question for today') : T('questions for today')) + '</p></div><ul>' + [[d.miss, T('Missed last time')], [d.due, T('Due again')], [d.fresh, T('New')]].map(function (x) { return x[0] ? '<li><span>' + E(x[1]) + '</span><b>' + x[0] + '</b></li>' : ''; }).join('') + '</ul>' + (wait.length && d.qs.length < P.goal ? '<p class="wt">' + E(T('Your files are still being read. More questions follow.')) + '</p>' : '') + btn('daily', E(T('Start'))) + '<div class="goal" role="group" aria-label="' + E(T('Questions a day')) + '"><span>' + E(T('A day')) + '</span>' + [5, 10, 15].map(function (x) { return '<button type="button" data-act="goal" data-v="' + x + '" aria-pressed="' + (P.goal === x) + '">' + x + '</button>'; }).join('') + '</div>' + (d.wait > 0 ? '<p class="wt">' + E(N(d.wait, '1 more is due and can wait for the next days.', '{{n}} more are due and can wait for the next days.')) + '</p>' : '')) + '</div></section>';
  }
  var NAME = { book: 'Book', article: 'Article', thesis: 'Thesis', slide: 'Slides', notes: 'Notes', doc: 'Document' };
  function material() { var e = $('#sh'); if (!e) return; if (st.view === 'shelf') { e.innerHTML = shelf() + chapters(); place(); wireRail($('.shelf')); settle(); } else e.innerHTML = list(); if (res.skipped) e.insertAdjacentHTML('beforeend', '<p class="soft small" style="margin-top:12px">' + E(N(res.skipped, '1 saved link or photo has no text here. Open it in the library to add its PDF.', '{{n}} saved links and photos have no text here. Open one in the library to add its PDF.')) + '</p>'); }
  function chapters() { return chosen().filter(function (r) { return info(r).d && info(r).d.parts.length > 1; }).map(function (r) { return '<div class="more flat">' + chap(r, E(r.title) + ': ') + '</div>'; }).join(''); }
  function chap(r, pre) {
    var d = info(r).d, off = st.off[r.id] || [], n = d.parts.length, notes = r.type === 'notes';
    return '<button type="button" class="lnk small" data-act="chs" data-v="' + E(r.id) + '" aria-expanded="' + (st.chap === r.id) + '">' + (pre || '') + E(off.length ? notes ? T('{{a}} of {{n}} notes', { a: n - off.length, n: n }) : T('{{a}} of {{n}} chapters', { a: n - off.length, n: n }) : notes ? T('all {{n}} notes', { n: n }) : T('all {{n}} chapters', { n: n })) + '</button>' + (st.chap === r.id ? '<div class="chs">' + d.parts.map(function (p, k) { return '<button type="button" data-act="ch" data-r="' + E(r.id) + '" data-v="' + k + '" aria-pressed="' + (off.indexOf(k) < 0) + '">' + CK + E(p) + '</button>'; }).join('') + '</div>' : '');
  }
  function list() {
    var l = shelfList(); if (!l.length) return '<p class="soft" style="padding:18px 0">' + E(T('Nothing here matches “{{t}}”.', { t: st.find })) + '</p>';
    return l.map(function (r) {
      var o = info(r), on = st.sel.indexOf(r.id) >= 0, y = usable(r), n = o.s === 'ok' ? can(r) : 0, fs = {}, len = r.type === 'notes' ? N(r.notes.length, '1 note', '{{n}} notes') : r.doc ? '' : o.d && o.d.total > o.d.read ? T('first {{a}} of {{n}} pages', { a: o.d.read, n: o.d.total }) : r.pages || (o.d && o.d.total) ? N(r.pages || o.d.total, '1 page', '{{n}} pages') : '', done = 0, right = 0;
      if (n) bank(r.ck).forEach(function (q) { if (q.src !== r.id || q.type === 'match' || fs[q.fact]) return; fs[q.fact] = 1; if (seen(q)) { done++; if (!missed(q)) right++; } });
      var head = '<span><b>' + E(r.title) + '</b><small>' + E(T(NAME[r.type] || 'Document')) + (len ? ', ' + E(len) : '') + '</small></span>', why = o.s === 'bad' ? whyBad(r) : T('No sentence here could be turned into a fair question.');
      return '<div class="res' + (y ? '' : ' off') + '">' + (y ? '<button type="button" class="pick" role="checkbox" aria-checked="' + on + '" data-act="res" data-v="' + E(r.id) + '">' + CK + head + '</button><div class="num">' + (o.s === 'ok' ? '<b>' + E(N(n, '1 fact', '{{n}} facts')) + '</b>' + E(done ? T('{{a}} of {{n}} right last time', { a: right, n: done }) : T('Not practised yet')) : o.s === 'read' ? E(T('Reading, {{n}}%', { n: Math.round(o.go * 100) })) : navigator.connection && navigator.connection.saveData && !st.force ? '<button type="button" class="lnk small" data-act="force">' + E(T('Read this file')) + '</button>' : E(T('Waiting to be read'))) + '</div>'
        : '<div class="pick"><i></i><span><b>' + E(r.title) + '</b><span class="why">' + E(why) + '</span></span></div><div class="num">' + (o.why === 'net' ? '<button type="button" class="lnk small" data-act="retry" data-v="' + E(r.id) + '">' + E(T('Try again')) + '</button>' : '') + '</div>') + (y && on && o.d && o.d.parts.length > 1 ? '<div class="more">' + chap(r).replace(/>(all|All)/, function (x) { return x.toUpperCase().slice(0, 2) + x.slice(2); }) + '</div>' : '') + '</div>';
    }).join('');
  }
  function radio(act, v, on, label) { return '<button type="button" role="radio" data-act="' + act + '" data-v="' + v + '" aria-checked="' + on + '">' + E(label) + '</button>'; }
  function build() {
    var m = count(pool('missed')), have = count(pool()), n = Math.min(st.n, have), all = of(st.c).filter(usable).length, reading = chosen().some(function (r) { return /wait|read/.test(info(r).s); });
    function mode(id, t, d, right, dis) { return '<button type="button" role="radio" data-act="mode" data-v="' + id + '" aria-checked="' + (st.mode === id) + '"' + (dis ? ' disabled' : '') + '>' + svg(IC[id]) + '<b>' + E(t) + '</b><i>' + (right || '') + '</i><small>' + E(d) + '</small></button>'; }
    return '<h2 id="b-h">' + E(T('Build a quiz')) + '</h2><button type="button" class="from" data-act="src" aria-expanded="' + st.src + '"><span>' + E(T('From {{a}} of {{n}}', { a: chosen().length, n: N(all, '1 source', '{{n}} sources') })) + '</span><u>' + E(st.src ? T('Close the list') : T('Change or add')) + '</u></button>' +
      '<div class="modes" role="radiogroup" aria-label="' + E(T('Study mode')) + '">' + mode('practice', T('Practice'), T('Answer, then see the source')) + mode('cards', T('Flashcards'), T('Recall first, then check yourself')) + mode('missed', T('What I missed'), m ? T('Until you get them right') : T('Nothing missed so far'), m || '', !m) + mode('exam', T('Timed exam'), T('No answers until you finish')) + '</div>' +
      '<div class="fld"><span id="n-l">' + E(T('Questions')) + '</span><div class="seg" role="radiogroup" aria-labelledby="n-l">' + [5, 10, 20, 30].map(function (x) { return radio('n', x, st.n === x, x); }).join('') + '</div></div>' +
      (st.mode === 'exam' ? '<div class="fld"><span id="t-l">' + E(T('Time')) + '</span><div class="seg" role="radiogroup" aria-labelledby="t-l">' + [5, 10, 20, 45].map(function (x) { return radio('mins', x, st.mins === x, T('{{n}} min', { n: x })); }).join('') + '</div></div>' : '') +
      (st.mode === 'cards' ? '' : '<button type="button" class="lnk small" data-act="more" aria-expanded="' + st.more + '">' + E(st.more ? T('Hide types and level') : T('Types and level')) + '</button>' + (st.more ? '<div class="types" role="group" aria-label="' + E(T('Question types')) + '">' + Object.keys(TY()).filter(function (t) { return st.mode !== 'exam' || t !== 'card'; }).map(function (t) { return '<button type="button" role="checkbox" data-act="type" data-v="' + t + '" aria-checked="' + (st.types.indexOf(t) >= 0) + '">' + CK + E(TY()[t]) + '</button>'; }).join('') + '</div><div class="fld"><span id="l-l">' + E(T('Wrong answers')) + '</span><div class="seg" role="radiogroup" aria-labelledby="l-l">' + ['Easier', 'Standard', 'Harder'].map(function (x) { return radio('level', x, st.level === x, T(x)); }).join('') + '</div></div>' : '')) +
      '<div class="go">' + btn('start', E(n ? T(st.mode === 'exam' ? 'Start exam, {{q}}' : st.mode === 'cards' ? 'Start flashcards, {{q}}' : 'Start quiz, {{q}}', { q: N(n, '1 question', '{{n}} questions') }) : reading ? T('Reading your files') : T('Choose material first')), !st.touched, n ? '' : ' disabled') + '<p' + (n && have >= st.n ? ' class="gen"' : '') + '>' + E(n && have < st.n ? T('Your choice gives {{q}}, and each is asked once.', { q: N(have, '1 fact', '{{n}} facts') }) : n ? T('Made by fixed rules from your own material, not by AI. English texts only for now.') : st.types.length ? T('Tick at least one source.') : T('Tick at least one question type.')) + '</p></div>';
  }
  function low() {
    var b = built(st.c), ss = P.sessions.filter(function (s) { return s.ck === st.c; }).slice().reverse(), s = '<div class="tabs" role="tablist" aria-label="' + E(T('Your questions')) + '">' + [['past', T('Past quizzes')], ['bank', T('Question bank')], ['left', T('Left out')], ['rep', T('Reported')]].map(function (t) { return '<button type="button" role="tab" data-act="tab" data-v="' + t[0] + '" aria-selected="' + (st.tab === t[0]) + '">' + E(t[1]) + '</button>'; }).join('') + '</div>';
    if (st.tab === 'past') s += ss.length ? ss.map(function (x) { var a = x.ans.filter(function (y) { return y && !y.skip; }), r = a.filter(function (y) { return y.right; }).length; return '<div class="pr"><div><b>' + E(x.title) + '</b><br><span class="soft small">' + E(N(x.qs.length, '1 question', '{{n}} questions')) + '</span></div><span class="soft small">' + E(cap(when(x.at))) + '</span><b>' + E(x.done ? a.length ? T('{{a}} of {{n}} right', { a: r, n: a.length }) : T('Nothing answered') : T('question {{a}} of {{n}}', { a: at1(x) + 1, n: x.qs.length })) + '</b>' + (x.done ? btn('review', E(T('Review')), 1, ' data-v="' + x.id + '"') : btn('resume', E(T('Continue')), 1, ' data-v="' + x.id + '"')) + '</div>'; }).join('') + '<p class="soft small" style="margin-top:12px">' + E(T('Your last 15 quizzes are kept on this device. Which questions you know is saved in your account.')) + '</p>' : '<p class="soft">' + E(T('Your quizzes appear here after the first one.')) + '</p>';
    if (st.tab === 'bank') { var l = b.list.filter(function (q) { return q.type !== 'match'; }); s += '<div class="bar"><p class="soft">' + E(N(l.length, '1 question', '{{n}} questions')) + '</p>' + btn('write', svg(PLUS) + E(T('Write a question')), 1) + '</div>' + l.slice(0, st.bankn).map(function (q) { return '<div class="qrow"><p>' + gap(q.q) + '</p><button type="button" class="lnk small" data-act="report" data-v="' + E(q.id) + '">' + E(T('Report')) + '</button><p class="soft small">' + E(q.card ? T('From your notes') : TY()[q.type]) + '. ' + E(T('Answer: {{a}}', { a: q.type === 'tf' ? T(q.a) : q.a })) + (/[.!?]$/.test(q.a) ? ' ' : '. ') + E(where(q)) + '</p></div>'; }).join('') + (l.length > st.bankn ? btn('bankmore', E(T('Show more')), 1) : ''); }
    if (st.tab === 'left') { var o = {}; b.left.forEach(function (x) { (o[x.why] = o[x.why] || []).push(x.term); }); s += '<p class="soft">' + E(b.left.length ? N(b.left.length, '1 question was not made because it failed a check.', '{{n}} questions were not made because they failed a check.') : T('No question was left out.')) + '</p>' + Object.keys(o).map(function (k) { return '<div class="qrow"><p class="h">' + E(T(k)) + '</p><b>' + o[k].length + '</b><p class="soft small">' + E(uniq(o[k]).slice(0, 8).join(', ')) + '</p></div>'; }).join(''); }
    if (st.tab === 'rep') s += P.bad.length ? P.bad.map(function (x) { return '<div class="qrow"><p>' + gap(x.q) + '</p><button type="button" class="lnk small" data-act="unbad" data-v="' + E(x.id) + '">' + E(T('Use it again')) + '</button><p class="soft small">' + E(T(x.why)) + '. ' + E(T('It will not be asked.')) + '</p></div>'; }).join('') : '<p class="soft">' + E(T('You have not reported any question.')) + '</p>';
    return s;
  }
  function part(id, f) { var e = $(id), a = page.parentNode.activeElement, k = a && a.dataset ? [a.dataset.act, a.dataset.v] : 0; if (!e) return; e.innerHTML = f(); if (k && k[0] && !a.isConnected) { var b = $$('[data-act="' + k[0] + '"]').filter(function (x) { return x.dataset.v === k[1]; })[0]; if (b) b.focus({ preventScroll: true }); } }
  function refresh(all) { if (!page || !host.isConnected || !$('#build')) return; if (all) { part('#hero', hero); part('#low', low); } if (st.view === 'shelf') { place(); $$('.more.flat').forEach(function (e) { e.remove(); }); $('.shelf').insertAdjacentHTML('afterend', chapters()); } else part('#sh', function () { return list(); }); part('#build', build); if (st.view !== 'shelf' && res.skipped) { material(); } }
  function tick(r, whole) { // a file made progress
    if (!page || !host.isConnected || !$('#sh')) return; if (whole) return refresh(true); if (r.ck !== st.c) return; if (st.view === 'shelf') $$('[data-sub]').forEach(function (e) { if (e.dataset.sub === r.id) e.innerHTML = sub(r); }); else { var n = $$('[data-act="res"]').filter(function (e) { return e.dataset.v === r.id; })[0]; if (n && info(r).s === 'read') n.parentNode.querySelector('.num').textContent = T('Reading, {{n}}%', { n: Math.round(info(r).go * 100) }); }
  }

  /* ---------------------------------------------------------------- one quiz, from start to result */
  function begin(qs, title, mode, mins, more) {
    if (!qs.length) return api.toast(T('There is no question for this choice yet.'));
    qs = qs.map(function (q) { var r = byId(q.src); return Object.assign({}, q, { from: r ? r.title : '', top: topic(q) }); });
    var s = Object.assign({ id: 's' + Date.now().toString(36), ck: st.c, title: title, mode: mode || 'practice', at: Date.now(), qs: qs, ans: qs.map(function () { return null; }), i: 0, done: false, flags: [], ends: mins ? Date.now() + mins * 6e4 : 0 }, more || {});
    P.sessions.push(s); enter(s); return s;
  }
  function startDaily() { return begin(daily().qs, T('Daily practice'), 'practice', 0, { daily: 1 }); }
  function enter(s, back) { // back: the page was reloaded inside a quiz, so its history entry is already there
    cur = s; clear(); if (s.mode !== 'exam' && !s.done) s.i = at1(s); save(); if (!roomHost) createRoom();
    if (!roomHost.isConnected) {
      document.body.appendChild(roomHost); Array.prototype.forEach.call(document.body.children, function (e) { if (e !== roomHost && !e.inert && !/^(SCRIPT|DIALOG)$/.test(e.tagName) && !/toast/i.test(e.id + e.className)) { e.inert = true; e.setAttribute('data-sq-inert', ''); } });
      document.body.style.overflow = 'hidden'; if (!back) try { history.pushState({ sqRoom: s.id }, ''); } catch (e) { /* Back then leaves the page */ }
    }
    else try { history.replaceState({ sqRoom: s.id }, ''); } catch (e) { /* the address stays */ }
    clearInterval(clk); clk = setInterval(clock, 500); room(true); clock();
  }
  function reopen() { var id = (history.state || {}).sqRoom, s = id && P.sessions.filter(function (x) { return x.id === id; })[0]; if (s) { st.c = s.ck; enter(s, true); } else if (id) try { history.replaceState(null, ''); } catch (e) { /* nothing to clean */ } }
  function leave() { if ((history.state || {}).sqRoom) history.back(); else hide(); }   // popstate closes it
  function hide() {
    if (!cur) return; var s = cur; cur = null; clearInterval(clk); save(); if (dlgOpen()) shut(); roomHost.remove(); document.body.style.overflow = '';
    Array.prototype.forEach.call(document.querySelectorAll('[data-sq-inert]'), function (e) { e.inert = false; e.removeAttribute('data-sq-inert'); });
    if (!host.isConnected) return; if (courses.some(function (c) { return c.key === s.ck; })) st.c = s.ck; if (st.mode === 'missed' && !count(pool('missed'))) st.mode = 'practice'; made.fix = null; setup();
    var b = $('.side .btn'); if (b) b.focus({ preventScroll: true }); if (!s.done) api.toast(T('Your place is saved. Continue whenever you like.')); if (window.StudyUni) window.StudyUni.after(api, {name:'learn'});
  }
  var clk = 0;
  function clock() { if (!cur || !cur.ends || cur.done) return; var l = Math.max(0, Math.round((cur.ends - Date.now()) / 1000)), e = $('.clock', rm); if (e) { e.textContent = Math.floor(l / 60) + ':' + ('0' + l % 60).slice(-2); e.classList.toggle('late', l < 60); } if (l === 60) say(T('One minute left')); if (!l) { finish(true); api.toast(T('Time is up. Your answers are saved.')); } }
  function clear() { ui = { peek: false, link: null, pairs: {}, typed: '' }; }
  function say(t) { var l = $('#live', rm); l.textContent = ''; setTimeout(function () { l.textContent = t; }, 40); }
  function answer(given, right, more) {
    var s = cur, i = s.i, ex = s.mode === 'exam'; if (s.done || (s.ans[i] && !ex)) return; s.ans[i] = Object.assign({ given: given, right: right, at: Date.now() }, more || {}); made.fix = null; save();
    if (ex) { say(T('Answer saved')); if (s.i < s.qs.length - 1) { s.i++; clear(); save(); } return room(true); }
    record(s.qs[i], s.ans[i]); room(); $('.room', rm).classList.add('now'); say(right ? T('Correct') : T('Not this time.') + ' ' + (s.qs[i].a ? T('The answer is {{a}}', { a: s.qs[i].type === 'tf' ? T(s.qs[i].a) : s.qs[i].a }) : '')); var n = act('next'); if (n) n.focus({ preventScroll: true });
  }
  function act(a, v) { return $$('[data-act="' + a + '"]', rm).filter(function (b) { return v === undefined || b.dataset.v === String(v); })[0]; }
  function move(i) { cur.i = Math.max(0, Math.min(cur.qs.length - 1, i)); clear(); save(); room(true); }
  function finish(force) {
    var s = cur, left = s.ans.filter(function (a) { return !a; }).length; if (s.done) return;
    if (left && !force) return dlg('<h2>' + E(T('Finish now?')) + '</h2><p>' + E(N(left, '1 question is still open. It is left out of your result.', '{{n}} questions are still open. They are left out of your result.')) + '</p><div class="acts">' + btn('finish!', E(T('Finish'))) + btn('shut', E(T('Go back')), 1) + '</div>');
    shut(); s.qs.forEach(function (q, i) { if (!s.ans[i]) s.ans[i] = { skip: true, right: false, given: '', at: Date.now() }; else if (s.mode === 'exam') record(q, s.ans[i]); }); s.done = true; made.fix = null; save(); if (window.StudyUni) window.StudyUni.quizResult(s.ans.filter(a => a && a.right && !a.skip).length, s.ans.filter(a => a && !a.skip).length); room(true);
  }

  /* ---------------------------------------------------------------- Focus Room */
  function head(right) { return '<header class="rh"><button type="button" class="lv" data-act="leave">' + svg(IC.left) + E(cur.done ? T('Quiz Studio') : T('Leave')) + '</button><span class="t">' + E(cur.title + (courseName(cur.ck) ? ', ' + courseName(cur.ck) : '')) + '</span>' + right + '</header>'; }
  function room(fresh) {
    var s = cur; rm.className = 'qm' + (dark() ? ' dark' : ''); if (s.done) return result(fresh); var y = roomHost.scrollTop, q = s.qs[s.i], a = s.ans[s.i], ex = s.mode === 'exam', show = a && !ex, last = s.i === s.qs.length - 1, flag = s.flags.indexOf(s.i) >= 0;
    var top = '<div class="hdw">' + head('<b>' + E(T('{{a}} of {{n}}', { a: s.i + 1, n: s.qs.length })) + '</b>' + (s.ends ? '<span class="clock" role="timer" aria-label="' + E(T('Time left')) + '"></span>' : '') + (ex ? '<button type="button" data-act="flag" aria-pressed="' + flag + '">' + svg(IC.flag) + E(flag ? T('Flagged') : T('Flag')) + '</button>' : '') + '<button type="button" data-act="scene">' + E(P.plain ? T('Library view') : T('Plain view')) + '</button><button type="button" data-act="zoom" aria-label="' + E(T('Text size, now {{n}} percent', { n: Math.round(st.zoom * 100) })) + '">Aa</button>') +
      '<nav class="prog" aria-label="' + E(T('Questions')) + '">' + s.qs.map(function (x, i) { var z = s.ans[i], f = s.flags.indexOf(i) >= 0; return '<button type="button" data-act="jump" data-v="' + i + '" class="' + (z ? ex ? 'd' : z.right ? 'r' : 'x' : '') + (f ? ' f' : '') + '"' + (i === s.i ? ' aria-current="step"' : '') + ' aria-label="' + E(T('Question {{n}}', { n: i + 1 }) + ', ' + (z ? ex ? T('answered') : z.right ? T('right') : T('missed') : T('open')) + (f ? ', ' + T('Flagged').toLowerCase() : '')) + '"></button>'; }).join('') + '</nav></div>';
    var b = q.type === 'match' ? '<h1 tabindex="-1">' + E(T('Match each term to its meaning.')) + '</h1>' : '<p class="lead">' + E(lead(q)) + '</p><h1 tabindex="-1"' + (q.q.length > 120 ? ' class="long"' : '') + '>' + gap(q.q) + '</h1>';
    if (q.type === 'choice' || q.type === 'tf') b += '<div class="opts ' + q.type + '">' + (q.o || ['True', 'False']).map(function (o, i) { var y = o === q.a, me = a && a.given === o; return '<button type="button" data-act="ans" data-v="' + E(o) + '"' + (show ? ' disabled' : '') + ' class="' + (show ? y ? 'yes' : me ? 'no' : 'dim' : me ? 'me' : '') + '"' + (ex ? ' aria-pressed="' + !!me + '"' : '') + '><kbd>' + (i + 1) + '</kbd><span>' + E(q.type === 'tf' ? T(o) : o) + '</span>' + (show && y ? '<em>' + svg(IC.ok) + E(T('Right answer')) + '</em>' : show && me ? '<em>' + svg(IC.x) + E(T('Your answer')) + '</em>' : '') + '</button>'; }).join('') + '</div>';
    if (q.type === 'blank' && !show) b += '<form class="fill"><label class="sr" for="fill">' + E(T('Your answer')) + '</label><input type="text" id="fill" maxlength="80" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + E(T('Type the term')) + '" value="' + E(a ? a.given : ui.typed) + '"><button class="btn">' + E(ex ? T('Save') : T('Check')) + '</button></form>';
    if (q.type === 'card' && (ui.peek || a)) b += '<p class="back">' + E(q.a) + '</p>'; if (q.type === 'match') b += matching(q, a, show);
    if (show && q.type !== 'card') b += '<p class="verd"><span class="k ' + (a.right ? 'ok' : 'no') + '">' + E(a.right ? T('Correct.') : T('Not this time.')) + '</span> ' + (q.type === 'blank' ? (a.right ? a.spelling ? E(T('Check the spelling:')) : E(T('The term is')) : E(T('You wrote “{{t}}”. The term is', { t: a.given }))) + ' <b>' + E(q.a) + '</b>' + (q.alt && q.alt.length ? ' (' + E(uniq(q.alt).join(', ')) + ')' : '') + '.' : q.type === 'tf' ? E(q.a === 'True' ? T('The statement is true.') : T('The statement is false.')) + ' ' + E(q.note || '') : q.type === 'match' ? E(T('{{a}} of {{n}} matched.', { a: a.pairs.filter(function (p) { return p.right; }).length, n: a.pairs.length })) : a.right ? '' : E(T('The answer is {{a}}', { a: q.a })) + '.') + '</p>';
    var f = q.type === 'card' && !show ? ui.peek ? btn('knew', E(T('Not yet')), 1, ' data-v=""') + btn('knew', E(T('I knew it')), 0, ' data-v="1"') : btn('peek', E(T('Show the answer'))) : q.type === 'match' && !show ? btn('mcheck', E(ex ? T('Save') : T('Check')), 0, Object.keys(ui.pairs).length === q.pairs.length ? '' : ' disabled') : show ? btn('next', E(last ? T('See results') : T('Next question'))) : '';
    if (!show && !(q.type === 'card' && ui.peek)) f += last ? '<button type="button" class="lnk" data-act="end">' + E(T('Finish')) + '</button>' : '<button type="button" class="lnk" data-act="skip">' + E(ex && a ? T('Next') : T('Skip for now')) + '</button>'; if (show && !q.card) f += '<button type="button" class="lnk small push" data-act="report" data-v="' + E(q.id) + '">' + E(T('Report this question')) + '</button>';
    $('#stage', rm).innerHTML = '<div class="room' + (P.plain ? ' plain' : '') + '" style="--z:' + st.zoom + '">' + top + '<main class="desk' + (show ? ' said' : '') + '"><div class="ask"' + (fresh ? '' : ' style="animation:none"') + '>' + b + '<div class="foot">' + f + '</div>' + (show ? '' : '<p class="keys">' + (q.type === 'choice' ? '<kbd>1</kbd> ' + E(T('to')) + ' <kbd>4</kbd> ' + E(T('answers')) + ', ' : q.type === 'tf' ? '<kbd>1</kbd> ' + E(T('True')).toLowerCase() + ', <kbd>2</kbd> ' + E(T('False')).toLowerCase() + ', ' : q.type === 'card' ? '<kbd>Space</kbd> ' + E(T('shows the answer')) + ', ' : '') + '<kbd>←</kbd> <kbd>→</kbd> ' + E(T('moves between questions')) + '</p>') + '</div>' + (show ? source(q, a) : '') + '</main></div>';
    if (fresh) { var i = $('#fill', rm); if (i && innerWidth > 820) i.focus({ preventScroll: true }); else $('.ask h1', rm).focus({ preventScroll: true }); roomHost.scrollTop = 0; } else roomHost.scrollTop = y; clock();
  }
  function matching(q, a, show) {
    if (a && !show && !Object.keys(ui.pairs).length) ui.pairs = Object.assign({}, a.map); var m = show ? a.map : ui.pairs, o = [2, 0, 3, 1].filter(function (x) { return x < q.pairs.length; });
    return '<p class="soft" style="margin-top:8px">' + E(show ? T('The number shows the term you chose. Wrong ones show the right number.') : T('Choose a term, then its meaning.')) + '</p><div class="mt"><div>' + q.pairs.map(function (p, i) { return '<button type="button" data-act="mterm" data-v="' + i + '" aria-pressed="' + (ui.link === i) + '"' + (show ? ' disabled' : '') + '><i>' + (i + 1) + '</i>' + E(p.term) + '</button>'; }).join('') + '</div><div>' + o.map(function (k) { var g = Object.keys(m).filter(function (t) { return m[t] === k; })[0], ok = show && +g === k; return '<button type="button" class="m ' + (show ? ok ? 'g' : 'w' : '') + '" data-act="mdef" data-v="' + k + '"' + (show ? ' disabled' : '') + ' aria-label="' + E((g !== undefined ? T('Matched to {{t}}.', { t: q.pairs[g].term }) + ' ' : '') + q.pairs[k].def) + '"><i' + (g === undefined ? ' class="e"' : '') + '>' + (g === undefined ? '' : +g + 1) + (show && !ok ? '→' + (k + 1) : '') + '</i><span>' + E(q.pairs[k].def) + '</span></button>'; }).join('') + '</div></div>';
  }
  function marked(t, m) { var s = E(t), k = E(m || ''), i = k ? s.toLowerCase().indexOf(k.toLowerCase()) : -1; return i < 0 ? s : s.slice(0, i) + '<mark>' + s.slice(i, i + k.length) + '</mark>' + s.slice(i + k.length); }
  function dot(s) { return E(s) + (/[.!?]$/.test(s) ? '' : '.'); }
  function source(q, a) {
    var r = byId(q.src), wrong = (q.why || []).filter(function (w) { return a.given === w.term; }), pg = q.page || 0;
    return '<aside class="src" aria-label="' + E(T('Source')) + '"><h2>' + E(where(q)) + '</h2>' + (partOf(q) ? '<p class="soft small">' + E(partOf(q)) + '</p>' : '') + (q.text ? '<blockquote>' + marked(q.text, q.term) + '</blockquote>' : q.type === 'match' ? '' : '<p class="soft" style="margin-top:12px">' + E(T('You wrote this question, so there is no passage.')) + '</p>') +
      (r && r.file && pg ? '<button type="button" class="lnk small" data-act="read" data-v="' + E(r.id) + '" data-p="' + pg + '">' + E(T('Open page {{n}}', { n: pg })) + '</button>' : r && r.type === 'notes' && r.notes[q.part] ? '<button type="button" class="lnk small" data-act="note" data-v="' + E(r.notes[q.part].key) + '">' + E(T('Open the note')) + '</button>' : '') +
      (wrong.length ? '<hr><ul>' + wrong.map(function (w) { return '<li><b>' + E(w.term) + '</b>: ' + dot(w.def) + '</li>'; }).join('') + '</ul>' : '') + (a.right ? '' : '<hr><p class="soft small">' + E(T('This comes back tomorrow in your daily practice.')) + '</p>') + '</aside>';
  }
  function result(fresh) {
    var s = cur, a = s.ans.filter(function (x) { return !x.skip; }), r = a.filter(function (x) { return x.right; }).length, by = {}, miss = s.qs.map(function (q, i) { return [q, s.ans[i]]; }).filter(function (x) { return !x[1].right; });
    s.qs.forEach(function (q, i) { var z = s.ans[i], k = q.top || topic(q), o = by[k] = by[k] || { t: k, l: [] }; (z.pairs || [z]).forEach(function (x) { o.l.push(z.skip ? 'u' : x.right ? 'r' : 'x'); }); });
    function no(o) { return o.l.filter(function (x) { return x === 'x'; }).length; } var tp = Object.keys(by).map(function (k) { return by[k]; }).sort(function (p, q) { return no(q) - no(p); }), worst = tp[0] && no(tp[0]) ? tp[0] : null;
    $('#stage', rm).innerHTML = '<div class="room' + (P.plain ? ' plain' : '') + '"><div class="hdw">' + head('') + '</div><main class="end"><div><h1 class="big" tabindex="-1">' + E(T('{{a}} of {{n}} right', { a: r, n: a.length })) + '</h1><p class="sum">' + E(!a.length ? T('You did not answer any question.') : r === a.length ? T('Every answer was right.') : worst ? T('Look at {{t}} first.', { t: worst.t }) : '') + '</p>' + (s.qs.length > a.length ? '<p class="soft">' + E(N(s.qs.length - a.length, '1 question was left open and not counted.', '{{n}} questions were left open and not counted.')) + '</p>' : '') +
      '<div class="foot still">' + (again().length ? btn('retry', E(T('Practise what I missed'))) : btn('ten', E(T('Ten more questions')))) + btn('leave', E(T('Back to Quiz Studio')), 1) + '</div><p class="soft small" style="margin-top:16px">' + E(T('These are your answers from one quiz. They do not predict an exam grade.')) + '</p></div><div><h2>' + E(T('By topic')) + '</h2>' + tp.map(function (t) { var n = t.l.filter(function (x) { return x !== 'u'; }).length; return '<div class="tp"><b>' + E(t.t) + '</b><span>' + E(n ? T('{{a}} of {{n}} right', { a: n - no(t), n: n }) : T('not answered')) + '</span>' + (t.l.length > 1 ? '<div class="dots" aria-hidden="true">' + t.l.map(function (x) { return '<i class="' + x + '"></i>'; }).join('') + '</div>' : '') + '</div>'; }).join('') + '</div>' +
      (miss.length ? '<section class="full"><h2>' + E(T('Go over these')) + '</h2>' + miss.map(function (x) { var q = x[0], z = x[1], src = byId(q.src), h = q.type === 'match' ? E(T('Matching')) + ': ' + E(q.pairs.filter(function (p, i) { return !z.pairs || !z.pairs[i].right; }).map(function (p) { return p.term; }).join(', ')) : gap(q.q); return '<div class="rv"><div><p class="qq">' + h + '</p><p>' + (q.a ? E(T('Answer:')) + ' <b>' + E(q.type === 'tf' ? T(q.a) : q.a) + '</b>' + (/[.!?]$/.test(q.a) ? '' : '.') : '') + (z.skip ? ' <span class="soft">(' + E(T('not answered')) + ')</span>' : z.given && q.type !== 'match' && q.type !== 'card' ? ' <span class="soft">' + E(T('You said: {{t}}', { t: q.type === 'tf' ? T(z.given) : z.given })) + '</span>' : '') + '</p></div><div class="soft small">' + E(where(q)) + (q.text ? '<br>' + marked(q.text, q.term) : '') + (src && src.file && q.page ? '<br><button type="button" class="lnk small" data-act="read" data-v="' + E(src.id) + '" data-p="' + q.page + '">' + E(T('Open page {{n}}', { n: q.page })) + '</button>' : '') + '</div></div>'; }).join('') + '</section>' : '') + '</main></div>';
    if (fresh) { $('.big', rm).focus({ preventScroll: true }); roomHost.scrollTop = 0; }
  }
  function again() { var f = []; cur.qs.forEach(function (q, i) { var z = cur.ans[i]; if (z.right || z.skip) return; (z.pairs || [{ fact: q.fact, right: false }]).forEach(function (p) { if (!p.right && (!fixed()[p.fact] || !fixed()[p.fact].right)) f.push(p.fact); }); }); return bank(cur.ck).filter(function (q) { return f.indexOf(q.fact) >= 0 && q.type !== 'match'; }); }

  /* ---------------------------------------------------------------- dialogs: material, own questions, reports */
  function box() { return cur ? $('dialog', rm) : $('dialog'); }
  function dlgOpen() { var d = rm && $('dialog', rm); return !!(d && d.open) || !!(page && $('dialog').open); }
  function dlg(html) { var d = box(); d.innerHTML = '<button type="button" class="x" data-act="shut" aria-label="' + E(T('Close')) + '">' + svg(IC.x) + '</button>' + html; if (!d.open) d.showModal(); }
  function shut() { [page && $('dialog'), rm && $('dialog', rm)].forEach(function (d) { if (d && d.open) d.close(); }); }
  function note(t) { return '<div class="note bad" role="alert">' + E(t) + '</div>'; }
  function addDlg(msg, kept) {
    dlg('<h2>' + E(courseName(st.c) && st.c ? T('Add material to {{c}}', { c: courseName(st.c) }) : T('Add material')) + '</h2><p class="soft">' + E(T('PDF, Word (.docx), PowerPoint (.pptx), text or Markdown. A CSV list of terms becomes flashcards. A PDF is saved in your library. From other files only the text is saved, as private notes.')) + '</p>' + (msg ? note(msg) : '') + '<div class="fld"><label for="file">' + E(T('Choose a file, up to 20 MB')) + '</label><input type="file" id="file" accept=".pdf,.docx,.pptx,.txt,.md,.csv,.tsv"></div><div class="fld"><label for="paste">' + E(T('Or paste text')) + '</label><textarea id="paste" placeholder="' + E(T('Notes, a passage, or one “term :: meaning” per line')) + '">' + E(kept || '') + '</textarea></div><div class="acts">' + btn('paste', E(T('Use this text'))) + btn('shut', E(T('Cancel')), 1) + '</div>');
  }
  function busyDlg(t) { dlg('<h2>' + E(T('Adding {{t}}', { t: t })) + '</h2><p class="soft" role="status">' + E(T('Reading and saving. This takes a few seconds for a long book.')) + '</p>'); }
  function course() { return st.c ? courseName(st.c) || null : null; }
  async function take(f) {
    var name = f.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 170) || T('File'); busyDlg(name);
    try {
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
        if (f.size > 20 * 1048576) throw { code: 'big' }; var d; try { d = await root.StudyPdf.read(f); } catch (e) { throw { said: true, message: root.StudyReader.explain(e, api) }; }
        await api.lib.addPdf(f, { name: name, course: course(), data: d }); shut(); api.render(); api.toast(T('Saved in your library. The questions appear as soon as it is read.')); return;
      }
      await keepText(name, await root.QuizFiles.read(f));
    } catch (e) { addDlg(e && e.code && root.QuizFiles.WHY[e.code] ? T(root.QuizFiles.WHY[e.code]) : e && e.said ? e.message : T('This could not be saved. Check your connection and try again.')); }
  }
  async function keepText(name, text) {
    var l = root.QuizFiles.split(text), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    for (var i = 0; i < l.length; i++) await api.lib.addNote({ title: (l.length > 1 ? T('{{t}} ({{a}} of {{n}})', { t: name, a: i + 1, n: l.length }) : name).slice(0, 200), body: l[i], course_label: course() }, { quizDoc: id, quizName: name, quizPart: i });
    shut(); api.render(); var r = byId('doc:' + id), n = r ? can(r) : 0; api.toast(n ? N(n, 'Added. 1 fact found, ready for your next quiz.', 'Added. {{n}} facts found, ready for your next quiz.') : T('Saved as a note. No sentence in it could be turned into a fair question.'));
  }
  function writeDlg(msg, v) { v = v || {}; dlg('<h2>' + E(T('Write a question')) + '</h2><p class="soft">' + E(T('It is saved in your notes as a flashcard. Only you can see it.')) + '</p>' + (msg ? note(msg) : '') + '<div class="fld"><label for="w-q">' + E(T('Question')) + '</label><textarea id="w-q" maxlength="300">' + E(v.q) + '</textarea></div><div class="fld"><label for="w-a">' + E(T('Answer')) + '</label><textarea id="w-a" maxlength="600">' + E(v.a) + '</textarea></div><div class="acts">' + btn('wsave', E(T('Save question'))) + btn('shut', E(T('Cancel')), 1) + '</div>'); }
  async function wsave(b) {
    var v = { q: $('#w-q').value.trim(), a: $('#w-a').value.trim() }; if (v.q.length < 3) return writeDlg(T('Write the question first.'), v); if (!v.a) return writeDlg(T('Add the answer.'), v); b.disabled = true;
    try { await api.lib.addQuestion({ key: 'own:' + (st.c || '-'), course: course() }, v.q, v.a, (course() ? T('My questions, {{c}}', { c: course() }) : T('My questions')).slice(0, 200)); } catch (e) { return writeDlg(T('This could not be saved. Check your connection and try again.'), v); }
    shut(); st.tab = 'bank'; made = {}; api.render(); api.toast(T('Saved. It is part of your next quizzes.'));
  }
  var rep = null;
  function report(id) { rep = (cur ? cur.qs : bank(st.c)).filter(function (q) { return q.id === id; })[0]; if (!rep) return; dlg('<h2>' + E(T('What is wrong with it?')) + '</h2><p class="soft">' + E(T('It will not be asked again.')) + '</p><div class="why4">' + ['The answer is wrong', 'More than one answer is right', 'The question makes no sense', 'It does not match my material'].map(function (w) { return '<button type="button" data-act="bad" data-v="' + w + '">' + E(T(w)) + '</button>'; }).join('') + '</div>'); }
  function qbad(q, add) { var r = byId(q.src || q.id.slice(0, q.id.lastIndexOf(':'))), h = q.id.slice(q.id.lastIndexOf(':') + 1); if (!r || !r.it) return; var l = ((r.it.row.library || {}).qbad || []).filter(function (x) { return x !== h; }); api.lib.patch(r.it, { qbad: (add ? l.concat(h) : l).slice(-300) }).catch(function () { /* this device still remembers it */ }); }
  function setBad(why) { var q = rep; P.bad = P.bad.filter(function (x) { return x.id !== q.id; }).concat({ id: q.id, q: q.type === 'match' ? T('Matching') + ': ' + q.pairs.map(function (p) { return p.term; }).join(', ') : q.q, why: why }).slice(-200); save(); qbad(q, true); made = {}; shut(); if (!cur) refresh(true); else { var b = act('report'); if (b) { b.disabled = true; b.textContent = T('Reported'); } } api.toast(T('Thank you. It will not be asked again.')); }

  /* ---------------------------------------------------------------- what the buttons do */
  function redo() { refresh(); }
  function set(k, v) { st[k] = v; part('#build', build); }
  function again2(act, v) { room(); var b = act && $$('[data-act="' + act + '"]', rm).filter(function (x) { return x.dataset.v === String(v); })[0]; if (b) b.focus({ preventScroll: true }); }
  var A = {
    course: function (v) { st.c = v; st.find = ''; st.chap = ''; api.lib.remember('quizcourse', v); if (st.mode === 'missed' && !count(pool('missed'))) st.mode = 'practice'; setup(); plan(); pump(); var b = $('.courses [aria-pressed=true]'); if (b) b.focus({ preventScroll: true }); },
    first: function (v) { var s = startDaily(); if (s) answer(v, v === s.qs[0].a); }, daily: startDaily, goal: function (v) { P.goal = +v; save(); part('#hero', hero); },
    onward: function (v) { enter(openOne()); answer(v, v === cur.qs[cur.i].a); }, resume: function (v) { enter(P.sessions.filter(function (s) { return s.id === v; })[0]); }, review: function (v) { A.resume(v); },
    view: function (v) { st.view = v; parts(); var b = $('.mat .seg [aria-pressed=true]'); if (b) b.focus({ preventScroll: true }); }, res: function (v) { var r = byId(v); if (!r || !usable(r)) return; flip(st.sel, v); st.touched = true; redo(); }, by: function (v, b) { goBy(b.closest('.rail'), +v); },
    chs: function (v) { st.chap = st.chap === v ? '' : v; redo(); }, ch: function (v, b) { var o = st.off[b.dataset.r] = st.off[b.dataset.r] || []; flip(o, +v); if (o.length === info(byId(b.dataset.r)).d.parts.length) { st.off[b.dataset.r] = []; flip(st.sel, b.dataset.r); } st.touched = true; redo(); },
    retry1: 0, force: function () { st.force = 1; pump(); refresh(); }, src: function () { st.src = !st.src; $('.cols').classList.toggle('open', st.src); part('#build', build); if (st.src) { if (st.view === 'shelf') { place(); edges($('.shelf')); } $('.mat').scrollIntoView({ block: 'start' }); } },
    mode: function (v) { st.touched = true; set('mode', v); }, n: function (v) { st.touched = true; set('n', +v); }, mins: function (v) { st.touched = true; set('mins', +v); }, more: function () { set('more', !st.more); }, type: function (v) { flip(st.types, v); st.touched = true; part('#build', build); }, level: function (v) { st.level = v; st.touched = true; refresh(true); },
    start: function () { begin(choose(pool(), st.n), { practice: T('Mixed practice'), cards: T('Flashcards'), missed: T('What I missed'), exam: T('Timed exam') }[st.mode], st.mode === 'exam' ? 'exam' : 'practice', st.mode === 'exam' ? st.mins : 0); },
    tab: function (v) { st.tab = v; part('#low', low); }, bankmore: function () { st.bankn += 12; part('#low', low); }, unbad: function (v) { P.bad = P.bad.filter(function (x) { return x.id !== v; }); save(); qbad({ id: v }, false); made = {}; refresh(true); },
    add: function () { addDlg(); }, write: function () { writeDlg(); }, wsave: function (v, b) { wsave(b); }, shut: shut, report: report, bad: setBad,
    paste: function () { var t = $('#paste').value, x; try { x = root.QuizFiles.text(t); } catch (e) { return addDlg(T(root.QuizFiles.WHY[e.code] || root.QuizFiles.WHY.empty), t); } var n = x.split('\n')[0].replace(/^#+\s*|^q\s*[:.]\s*/i, '').slice(0, 60); busyDlg(n); keepText(n, x).catch(function () { addDlg(T('This could not be saved. Check your connection and try again.'), t); }); },
    leave: leave, ans: function (v) { answer(v, v === cur.qs[cur.i].a); }, next: function () { if (cur.i < cur.qs.length - 1) move(cur.i + 1); else finish(cur.ans.every(Boolean)); }, skip: function () { move(cur.i + 1); }, end: function () { finish(cur.ans.every(Boolean)); }, 'finish!': function () { finish(true); }, jump: function (v) { move(+v); },
    flag: function () { flip(cur.flags, cur.i); save(); again2('flag'); act('flag').focus({ preventScroll: true }); }, scene: function () { P.plain = !P.plain; save(); room(); act('scene').focus({ preventScroll: true }); }, zoom: function () { st.zoom = st.zoom >= 1.3 ? 1 : st.zoom + .15; room(); act('zoom').focus({ preventScroll: true }); },
    peek: function () { ui.peek = true; again2('knew', 1); }, knew: function (v) { answer(v ? 'I knew it' : 'Not yet', !!v); },
    mterm: function (v) { ui.link = ui.link === +v ? null : +v; again2('mterm', v); },
    mdef: function (v) { var m = ui.pairs; if (ui.link === null) { var g = Object.keys(m).filter(function (t) { return m[t] === +v; })[0]; if (g === undefined) return api.toast(T('Choose a term first.')); delete m[g]; } else { Object.keys(m).forEach(function (t) { if (m[t] === +v) delete m[t]; }); m[ui.link] = +v; var n = cur.qs[cur.i].pairs.findIndex(function (p, i) { return m[i] === undefined; }); ui.link = n < 0 ? null : n; } again2('mdef', v); },
    mcheck: function () { var q = cur.qs[cur.i], pr = q.pairs.map(function (p, i) { return { fact: p.fact, right: ui.pairs[i] === i }; }); answer('matching', pr.every(function (p) { return p.right; }), { pairs: pr, map: Object.assign({}, ui.pairs) }); },
    retry: function (v) { if (v) { delete OWN[v]; plan(); refresh(); return pump(); } st.c = cur.ck; begin(choose(again(), 20), T('What I missed')); }, ten: function () { st.c = cur.ck; st.mode = 'practice'; begin(choose(pool(), 10), T('Mixed practice')); },
    read: function (v, b) { root.StudyLibrary.openAt(api, v, +b.dataset.p); }, note: function (v) { hide(); root.StudyLibrary.show(v); }
  };
  delete A.retry1;
  function onClick(e) {
    if (Date.now() - justDragged < 80) return; if (e.target.tagName === 'DIALOG') return e.target.close();
    var b = e.target.closest('[data-act]'), k = !b && e.target.closest('.bk[data-book]'); if (k) return A.res(k.dataset.book); if (b && !b.disabled && A[b.dataset.act]) A[b.dataset.act](b.dataset.v, b);
  }
  function onKey(e) { // on the window, so 1 to 4 work wherever the focus is; the page behind never sees these keys
    if (!cur || !roomHost.isConnected || root.StudyReader.isOpen() || dlgOpen() || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.composedPath()[0], b; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '')) return; if (cur.done) return e.key === 'Escape' ? leave() : undefined;
    if (/^[1-4]$/.test(e.key)) { b = $$('.opts button:not(:disabled)', rm)[e.key - 1]; if (b) b.click(); } else if (e.key === ' ' && act('peek') && !(t.closest && t.closest('button'))) A.peek(); else if (e.key === 'ArrowRight' && cur.i < cur.qs.length - 1) move(cur.i + 1); else if (e.key === 'ArrowLeft' && cur.i) move(cur.i - 1); else return; e.preventDefault(); e.stopPropagation();
  }
  function dark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }
  function shell(inner) { return '<style>' + STYLE + '</style><div class="qm">' + inner + '<div id="live" class="sr" aria-live="polite"></div><dialog></dialog></div>'; }
  function wire(h, p) { h.className = 'ph-no-capture'; h.dir = 'ltr'; p.addEventListener('click', onClick); h.addEventListener('keydown', function (e) { e.stopPropagation(); }); p.addEventListener('change', function (e) { if (e.target.id === 'file' && e.target.files[0]) take(e.target.files[0]); }); }
  function createRoom() {
    roomHost = document.createElement('div'); roomHost.id = 'sqRoom'; roomHost.setAttribute('role', 'dialog'); roomHost.setAttribute('aria-modal', 'true'); roomHost.setAttribute('aria-label', T('Quiz')); roomHost.style.cssText = 'position:fixed;inset:0;z-index:1500;overflow:auto;overscroll-behavior:contain;background:#0b1733'; var sr = roomHost.attachShadow({ mode: 'open' }); sr.innerHTML = shell('<div id="stage"></div>'); rm = sr.querySelector('.qm'); wire(roomHost, rm);
    rm.addEventListener('submit', function (e) { e.preventDefault(); var v = $('#fill', rm).value.trim(); if (!v) return $('#fill', rm).focus(); var m = Q.mark(v, cur.qs[cur.i]); answer(v, m.right, { spelling: m.spelling }); }); rm.addEventListener('input', function (e) { if (e.target.id === 'fill') ui.typed = e.target.value; });
  }
  function create() {
    host = document.createElement('div'); host.id = 'sqRoot'; var sr = host.attachShadow({ mode: 'open' }); sr.innerHTML = shell('<div id="main"></div>'); page = sr.querySelector('.qm'); wire(host, page); page.classList.toggle('dark', dark());
    page.addEventListener('input', function (e) { if (e.target.id === 'find') { st.find = e.target.value; material(); } });
    page.addEventListener('dragover', function (e) { e.preventDefault(); }); page.addEventListener('drop', function (e) { e.preventDefault(); var f = e.dataTransfer && e.dataTransfer.files[0]; if (f) take(f); });
    function hov(e, on) { var b = e.target.closest('.bk'); if (b) b.closest('.sl').style.setProperty('--up', on ? '-7px' : '0px'); } page.addEventListener('mouseover', function (e) { hov(e, 1); }); page.addEventListener('mouseout', function (e) { hov(e, 0); });
    addEventListener('pointermove', moveDrag); addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag); addEventListener('keydown', onKey, true);
    addEventListener('popstate', function () { var on = (history.state || {}).sqRoom; if (cur && !on) hide(); else if (on && !cur && host.isConnected) reopen(); }); addEventListener('hashchange', function () { if (cur && !/^#\/learn/.test(location.hash)) hide(); });
    var was = 0; new ResizeObserver(function () { var w = page.clientWidth; if (!w || w === was) return; was = w; requestAnimationFrame(function () { if (host.isConnected && $('.shelf')) { place(); edges($('.shelf')); } }); }).observe(page);
    new MutationObserver(function () { page.classList.toggle('dark', dark()); if (rm) rm.classList.toggle('dark', dark()); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  root.StudyQuiz = {
    ok: function () { return !!(L && Q && root.QuizFiles && root.StudyLibrary && root.StudyPdf && 'attachShadow' in Element.prototype && 'ResizeObserver' in root); },
    // The note review from before stays below, folded: ideas, decks and the week's record come from the student's notes.
    view: function (a, rest) { return '<style>.sq-old{margin-top:26px}.sq-old>summary{cursor:pointer;font:700 17px Manrope,system-ui,sans-serif;color:var(--cp-ink);min-height:44px;display:flex;align-items:center;gap:10px;list-style:none}.sq-old>summary::-webkit-details-marker{display:none}.sq-old>summary::after{content:"";width:8px;height:8px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg);margin-top:-4px}.sq-old[open]>summary::after{transform:rotate(225deg);margin-top:4px}</style><div id="sqRoot"></div><details class="sq-old"' + (st.old ? ' open' : '') + '><summary>' + a.esc(a.T('quiz.notes-record', 'Your notes: ideas, decks and this week')) + '</summary>' + rest + '</details>'; },
    after: function (a) {
      api = a; S = a.S; H = a.H; if (!host) create(); if (!P || st.uid !== key()) { st.uid = key(); load(); }
      document.getElementById('sqRoot').replaceWith(host); var old = document.querySelector('.sq-old'); if (old) old.addEventListener('toggle', function () { st.old = old.open; });
      made.fix = null; gather(); if (!$('#build') || st.drawn !== st.count + '|' + st.c + '|' + courses.length) { setup(); st.drawn = st.count + '|' + st.c + '|' + courses.length; } else if (!cur) refresh(true);
      if (!opened) recall().then(function () { opened = true; plan(); if (host.isConnected) refresh(true); pump(); reopen(); }); else pump();
    },
    // Everything this device remembers about the student's material and quizzes.
    forget: function () { OWN = {}; made = {}; st.sel = null; st.known = null; P = { sessions: [], goal: 5, bad: [] }; if (api) save(); hide(); return store('readwrite', function (o) { o.clear(); }).catch(function () { /* nothing was kept */ }); }
  };
  var STYLE = `.qm{--ink:#0f2460;--soft:#46557d;--line:#d3dbea;--faint:#eef3fa;--paper:#fff;--act:#0b5fb0;--act-ink:#fff;--act-soft:#e3eefb;--bad:#a8321f;--bad-soft:#fbebe6;--mark:#ffe9a8;--field:#0f2460;--field-ink:#fff;--field-soft:#bccbf0;--field-line:rgba(255,255,255,.28);--sky:#6cc6f2;
--sans:Manrope,system-ui,Arial,sans-serif;--serif:"Source Serif 4",Georgia,serif;color-scheme:light}
.qm.dark{--ink:#eaf1ff;--soft:#a9b9dc;--line:#2b3f6e;--faint:#13244b;--paper:#0c1937;--act:#6cc6f2;--act-ink:#06122d;--act-soft:#17325f;--bad:#ffab98;--bad-soft:#3a2230;--mark:#5b4a12;--field:#152b5e;color-scheme:dark}
*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}
.qm{color:var(--ink);font:500 16px/1.5 var(--sans);text-align:left}
h1,h2,h3,p,ul,ol,dl,dd,fieldset{margin:0;padding:0;border:0}ul,ol{list-style:none}
button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer;background:none;border:0;padding:0;text-align:start}
:focus-visible{outline:3px solid var(--act);outline-offset:2px;border-radius:6px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
/* shared controls */
[tabindex="-1"]:focus-visible{outline:0}mark{background:var(--mark);color:var(--ink);padding:1px 2px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:0 20px;border-radius:10px;background:var(--act);color:var(--act-ink);font-weight:700;text-align:center}
.btn:hover{filter:brightness(1.09)}.btn:disabled{opacity:.45;cursor:not-allowed;filter:none}
.btn.two{background:none;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--line)}.btn.two:hover{box-shadow:inset 0 0 0 1.5px var(--act);filter:none}
.lnk{color:var(--act);font-weight:650;text-decoration:underline;text-underline-offset:3px;min-height:44px;display:inline-flex;align-items:center}
.soft{color:var(--soft)}.small{font-size:14px}
h1{font:600 34px/1.1 var(--serif);letter-spacing:-.01em}h2{font:600 23px/1.2 var(--serif)}h3{font:700 16px/1.35 var(--sans)}
.ico{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
input[type=text],input[type=search],textarea{width:100%;min-height:46px;padding:9px 13px;border:1.5px solid var(--line);border-radius:10px;background:var(--paper);font-size:16px}textarea{min-height:88px;resize:vertical;line-height:1.5}
input::placeholder,textarea::placeholder{color:var(--soft);opacity:1}
.ck{width:22px;height:22px;border:2px solid var(--soft);border-radius:6px;display:grid;place-items:center;flex:none}.ck svg{width:14px;stroke:var(--act-ink);stroke-width:3.5;fill:none;opacity:0}[aria-checked=true]>.ck,[aria-pressed=true]>.ck{background:var(--act);border-color:var(--act)}[aria-checked=true]>.ck svg,[aria-pressed=true]>.ck svg{opacity:1}
/* Quiz Studio */
.courses{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none}.courses button{flex:none;min-height:48px;padding:0 16px;font-weight:700;color:var(--soft);white-space:nowrap;border-bottom:3px solid transparent}.courses button small{font-weight:500;font-size:13px;margin-inline-start:6px}.courses [aria-pressed=true]{color:var(--ink);border-color:var(--act)}
.daily{background:var(--field);color:var(--field-ink);display:grid;grid-template-columns:minmax(0,1fr) 268px}
.daily .q{padding:30px 34px 32px}.daily .side{padding:30px 28px;border-inline-start:1px solid var(--field-line);display:flex;flex-direction:column;gap:16px}
.daily .q>p:first-child{color:var(--field-soft);font-size:15px;margin-bottom:10px}.daily .q h2{font:500 clamp(22px,2.3vw,29px)/1.28 var(--serif);max-width:25em;text-wrap:pretty}
.daily .o{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:22px}.daily .o button{min-height:52px;padding:10px 16px;border:1.5px solid var(--field-line);border-radius:10px;font-weight:650;display:flex;gap:12px;align-items:center}.daily .o button:hover{border-color:var(--sky);background:rgba(255,255,255,.07)}.daily .o kbd{font:700 14px var(--sans);color:var(--sky)}
.daily .n{font:600 54px/1 var(--serif)}.daily .side li{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-top:1px solid var(--field-line);font-size:14.5px}.daily .side li b{font-weight:750}.daily .side .btn{background:#fff;color:#0f2460;margin-top:auto;min-height:54px;font-size:17px}.daily .side .lnk{color:#fff;justify-content:center}.daily .goal{display:flex;align-items:center;gap:4px;font-size:14px;color:var(--field-soft)}.daily .goal span{flex:1}.daily .goal button{min-width:42px;min-height:40px;border-radius:8px;text-align:center;font-weight:700}.daily .goal [aria-pressed=true]{color:#fff;box-shadow:inset 0 0 0 1.5px #fff}.daily .wt{font-size:14px;color:var(--field-soft);line-height:1.4}.daily :focus-visible{outline-color:var(--sky)}
.from{display:none}
.cols{display:grid;grid-template-columns:minmax(0,1fr) 372px}.cols>section{padding:28px 34px}.cols>section+section{border-inline-start:1px solid var(--line);background:var(--faint)}
.bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 14px;margin-bottom:10px}
.seg{display:inline-flex;flex:none;max-width:100%;border:1.5px solid var(--line);border-radius:10px;background:var(--paper);overflow:hidden}.seg button{white-space:nowrap;min-height:42px;padding:0 14px;font-weight:650;font-size:14.5px;flex:1 1 auto;text-align:center}.seg button+button{border-inline-start:1.5px solid var(--line)}.seg [aria-pressed=true],.seg [aria-checked=true]{background:var(--ink);color:var(--paper)}.seg :focus-visible{outline-offset:-4px}
.res{border-top:1px solid var(--line);padding:12px 0;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 18px;align-items:start}.res:last-child{border-bottom:1px solid var(--line)}
.res .pick{display:flex;gap:13px;align-items:flex-start;min-height:44px}.res .pick .ck{margin-top:2px}.res b{font-weight:700;display:block;line-height:1.35}.res .pick small{font-size:14px;color:var(--soft)}
.res .num{text-align:end;font-size:14px;color:var(--soft);line-height:1.45}.res .num b{color:var(--ink);font-size:15px}
.res .more{grid-column:1/-1;padding-inline-start:35px}.res.off .pick{cursor:default}.res .why{color:var(--bad);font-size:14px;font-weight:600}
.chs{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}.chs button{min-height:40px;padding:5px 12px;border:1.5px solid var(--line);border-radius:8px;font-size:14px;font-weight:600;display:inline-flex;gap:8px;align-items:center}.chs [aria-pressed=true]{border-color:var(--act);background:var(--act-soft)}.chs .ck{width:18px;height:18px;border-radius:5px}.chs .ck svg{width:11px}
.modes{display:grid;margin:8px -12px 0}.modes button{padding:10px 12px;border-radius:10px;display:grid;grid-template-columns:22px 1fr auto;gap:0 12px;align-items:center;min-height:52px}.modes button:hover{background:var(--paper)}.modes [aria-checked=true]{background:var(--paper);box-shadow:inset 0 0 0 2px var(--act)}.modes b{font-weight:700;line-height:1.3}.modes small{grid-column:2/-1;color:var(--soft);font-size:14px;line-height:1.35}.modes i{font-style:normal;font-size:14px;color:var(--soft)}.modes button:disabled{opacity:.5;cursor:not-allowed}.modes .ico{color:var(--act)}
.fld{margin-top:18px}.fld>span,.fld>label{display:block;font-weight:700;font-size:15px;margin-bottom:7px}.fld .seg{display:flex}
.go{margin:20px -34px -28px;padding:14px 34px 20px;background:var(--faint);border-top:1px solid var(--line)}.go .btn{width:100%;min-height:54px;font-size:17px}.go p{margin-top:8px;font-size:14px;color:var(--soft)}
.types{display:grid;grid-template-columns:1fr 1fr;gap:2px 10px}.types button{display:flex;gap:10px;align-items:center;min-height:44px;font-size:15px;font-weight:600}
.note{padding:12px 14px;border-radius:10px;background:var(--act-soft);font-size:14.5px;margin-top:14px}.note.bad{background:var(--bad-soft)}.note b{font-weight:700}
.low{padding:28px 34px 40px;border-top:1px solid var(--line)}.tabs{display:flex;flex-wrap:wrap;gap:2px 6px;margin-bottom:12px}.tabs button{min-height:44px;padding:0 14px;font-weight:700;color:var(--soft);border-bottom:3px solid transparent}.tabs [aria-selected=true]{color:var(--ink);border-color:var(--act)}
.pr{display:grid;grid-template-columns:minmax(0,1fr) 170px 130px 116px;gap:6px 18px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}.pr .btn{min-height:42px;padding:0 16px;font-size:15px}
.qrow{padding:14px 0;border-top:1px solid var(--line);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 20px}.qrow p:first-child{font:500 18px/1.4 var(--serif)}.tag{display:inline-block;font-size:13px;font-weight:700;padding:2px 9px;border-radius:6px;background:var(--faint);color:var(--ink);white-space:nowrap}.tag.ai{background:var(--ink);color:var(--paper)}.tag.tutor{background:var(--act);color:var(--act-ink)}
.none{padding:46px 34px 54px;max-width:680px}.none h2{font-size:29px;margin-bottom:10px}.none .btn{vertical-align:top;margin:20px 10px 0 0}
/* Focus Room */
.room{position:relative;min-height:100%;display:flex;flex-direction:column;background:#0b1733;isolation:isolate}
.room::before{content:"";position:fixed;inset:0;z-index:-1;background:linear-gradient(rgba(7,18,48,.34),rgba(7,18,48,.34)),url(media/quiz/room-day.webp) 60% 30%/cover}.dark .room::before{background:linear-gradient(rgba(7,18,48,.3),rgba(7,18,48,.3)),url(media/quiz/room-night.webp) 45% 40%/cover}
.room.plain::before{background:var(--faint)}
.rh{display:flex;align-items:center;gap:8px 18px;padding:8px 28px;min-height:58px;background:rgba(7,18,48,.84);color:#fff}.rh .t{flex:1;font-weight:650;font-size:15px;color:#c3cfe8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rh .clock{font:700 17px var(--sans);font-variant-numeric:tabular-nums}.rh .clock.late{color:#ffab98}.rh :focus-visible,.prog :focus-visible{outline-color:#6cc6f2}
.rh button{min-height:44px;padding:0 12px;border-radius:8px;font-weight:650;font-size:15px;display:inline-flex;gap:8px;align-items:center}.rh button:hover{background:rgba(255,255,255,.12)}
.prog{display:flex;gap:4px;padding:0 28px 4px;background:rgba(7,18,48,.84)}.prog button{flex:1;height:26px;display:grid;align-items:center}.prog button::before{content:"";height:6px;border-radius:3px;background:#47588a}.prog .r::before{background:#6cc6f2}.prog .x::before{background:#ff9d86}.prog .d::before{background:#c3cfe8}.prog [aria-current]::before{outline:2px solid #fff;outline-offset:2px}.prog .f{box-shadow:inset 0 -3px #ffab98}
.desk{flex:1;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,820px) minmax(0,1fr);padding:clamp(18px,4.5vh,52px) 28px 48px;align-content:start}.desk.said{grid-template-columns:minmax(0,1fr) minmax(0,760px) minmax(0,380px) minmax(0,1fr);column-gap:18px}
.ask,.src,.end,.wait{background:var(--paper);border-radius:6px;box-shadow:0 1px 0 rgba(255,255,255,.5),0 26px 60px rgba(3,9,28,.42)}.plain :is(.ask,.src,.end,.wait){box-shadow:0 0 0 1px var(--line)}.dark :is(.ask,.src,.end,.wait){box-shadow:0 0 0 1px var(--line),0 26px 60px rgba(0,0,0,.5)}
.ask{grid-column:2;padding:46px 54px 30px;min-height:min(600px,calc(100vh - 200px));display:flex;flex-direction:column;animation:in .22s ease-out}.ask .foot{margin-top:auto;padding-top:30px}
/* the moment of the answer: the right option fills, the tick is drawn, the sentence is marked in the source */
.now .opts .yes{animation:fill .42s cubic-bezier(.2,.7,.3,1)}@keyframes fill{from{background-size:0 100%}}.now .opts .yes .ico path{stroke-dasharray:24;animation:draw .3s .22s ease-out backwards}@keyframes draw{from{stroke-dashoffset:24}}
.src mark{background:linear-gradient(var(--mark),var(--mark)) no-repeat 0 0/100% 100%}.now .src mark{animation:fill .55s .3s ease-out backwards}.now .src{animation:page .38s cubic-bezier(.2,.7,.3,1)}@keyframes page{from{transform:translateX(-26px);opacity:0}}.now .ask{animation:none!important}@keyframes in{from{transform:translateY(8px)}}
.ask .lead{color:var(--soft);font-weight:650;font-size:16px;margin-bottom:12px}.ask .stem{font:400 19px/1.55 var(--serif);margin-bottom:18px;padding-bottom:18px;border-bottom:1px solid var(--line)}
.ask h1{font:500 calc(34px*var(--z,1))/1.26 var(--serif);letter-spacing:-.005em;text-wrap:pretty;outline:0}.ask h1.long{font-size:calc(27px*var(--z,1))}.gap{display:inline-block;min-width:4.5em;border-bottom:3px solid var(--act);height:.9em}
.opts{margin-top:30px;display:grid;gap:10px}.opts.tf{grid-template-columns:1fr 1fr}
.opts button{display:flex;align-items:center;gap:16px;min-height:60px;padding:12px 18px;border-radius:12px;box-shadow:inset 0 0 0 1.5px var(--line);font-size:calc(17px*var(--z,1));font-weight:600;line-height:1.4;width:100%}.opts button>span{flex:1}.opts button:not(:disabled):hover{box-shadow:inset 0 0 0 2px var(--act);background:var(--faint)}
.opts kbd{font:700 14px var(--sans);width:26px;height:26px;border-radius:6px;display:grid;place-items:center;background:var(--faint);color:var(--soft);flex:none}.opts em{font-style:normal;font-size:14px;font-weight:700;display:flex;gap:6px;align-items:center}
.opts .yes{color:var(--act-ink);background:linear-gradient(var(--act),var(--act)) no-repeat 0 0/100% 100%}.opts .yes kbd{background:var(--act-ink);color:var(--act)}.opts .yes em{color:inherit}.opts .no{box-shadow:inset 0 0 0 2px var(--bad);background:var(--bad-soft)}.opts .no em{color:var(--bad)}.opts .dim{color:var(--soft)}.opts .me{box-shadow:inset 0 0 0 2.5px var(--ink)}.opts button:disabled{cursor:default}
.fill{display:flex;gap:10px;margin-top:30px}.fill input{font-size:19px;min-height:58px}.fill .btn{min-height:58px}
.verd{margin-top:22px;font-size:17px;line-height:1.55}.verd b{font-weight:750}.verd .k{font-weight:800}.verd .k.no{color:var(--bad)}.verd .k.ok{color:var(--act)}
.foot{display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;margin-top:28px}.foot .btn{min-height:54px;padding:0 28px;font-size:17px}.foot .push{margin-inline-start:auto}
.src{grid-column:3;padding:34px 30px 22px;align-self:start;z-index:-1}.src h2{font:700 15px var(--sans);margin-bottom:4px}.src blockquote{margin:12px 0 0;padding:0;font:400 17px/1.6 var(--serif)}.src mark{background:var(--mark);color:var(--ink);padding:1px 2px}.src hr{border:0;border-top:1px solid var(--line);margin:18px 0}.src li{padding:7px 0;font-size:14.5px;line-height:1.5}.src li b{font-weight:700}
.back{font:400 calc(23px*var(--z,1))/1.45 var(--serif);margin-top:26px;padding-top:26px;border-top:2px solid var(--act)}
.mt{display:grid;grid-template-columns:minmax(0,220px) minmax(0,1fr);gap:20px;margin-top:20px}.mt>div{display:grid;gap:10px;align-content:start}.mt button{min-height:58px;padding:10px 14px;border-radius:10px;box-shadow:inset 0 0 0 1.5px var(--line);font-weight:650;display:flex;align-items:center;gap:10px;line-height:1.35;width:100%}.mt .m{font:400 16.5px/1.45 var(--serif)}.mt [aria-pressed=true]{box-shadow:inset 0 0 0 2.5px var(--act);background:var(--act-soft)}.mt i{font:700 14px var(--sans);min-width:26px;height:26px;border-radius:6px;background:var(--ink);color:var(--paper);display:grid;place-items:center;flex:none}.mt .w{box-shadow:inset 0 0 0 2px var(--bad);background:var(--bad-soft)}.mt .g{box-shadow:inset 0 0 0 2px var(--act)}
.keys{margin-top:14px;padding-top:14px;border-top:1px solid var(--line);font-size:14px;color:var(--soft)}.keys kbd{font:700 13px var(--sans);padding:1px 7px;border:1px solid var(--line);border-radius:5px}
.end{width:min(1120px,calc(100% - 56px));margin:36px auto 56px;padding:48px 54px 54px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:40px 64px}.end .big{font:500 clamp(46px,6vw,76px)/1.02 var(--serif)}.end .full{grid-column:1/-1}
.end .tp{padding:12px 0;border-top:1px solid var(--line);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px}.dots{display:flex;flex-wrap:wrap;gap:4px;grid-column:1/-1}.dots i{width:16px;height:8px;border-radius:2px;background:var(--act)}.dots i.x{background:none;box-shadow:inset 0 0 0 2px var(--bad)}.dots i.u{background:none;box-shadow:inset 0 0 0 1.5px var(--line)}
.rv{padding:18px 0;border-top:1px solid var(--line);display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:8px 40px}.rv .qq{font:500 19px/1.4 var(--serif)}
.wait{width:min(760px,calc(100% - 36px));margin:auto;padding:54px}.wait h1{margin-bottom:12px}.wait .btn{margin:22px 10px 0 0}
/* dialog, toast */
dialog{width:min(640px,calc(100vw - 24px));max-height:calc(100dvh - 24px);padding:28px 30px;border:0;border-radius:16px;background:var(--paper);color:var(--ink);box-shadow:0 30px 90px rgba(4,12,38,.5)}dialog::backdrop{background:rgba(4,12,38,.6)}dialog h2{margin-bottom:6px;padding-inline-end:40px}dialog .x{position:absolute;top:14px;inset-inline-end:14px;width:44px;height:44px;font-size:26px;text-align:center;border-radius:8px}dialog .acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}dialog dl{display:grid;grid-template-columns:auto 1fr;gap:7px 18px;margin-top:14px;font-size:15px}dialog dt{color:var(--soft)}dialog dd{font-weight:600}
@media(max-width:1180px){.desk.said{grid-template-columns:minmax(0,1fr) minmax(0,310px);column-gap:14px}.ask{padding:36px 36px 26px}.src{padding:28px 24px 18px}.desk.said .ask{grid-column:1}.desk.said .src{grid-column:2}}
@media(max-width:1000px){.cols{grid-template-columns:minmax(0,1fr)}.cols>section+section{border-inline-start:0;border-top:1px solid var(--line)}.daily{grid-template-columns:minmax(0,1fr)}.daily .side{border-inline-start:0;border-top:1px solid var(--field-line);padding:18px 34px 26px}.daily .side .n{font-size:40px}.cols .mat{display:none}.cols.open .mat{display:block;scroll-margin-top:104px}.cols>section+section{border-top:0}.from{display:flex;width:100%;justify-content:space-between;align-items:center;gap:12px;min-height:52px;margin-top:10px;padding:0 14px;border:1.5px solid var(--line);border-radius:10px;background:var(--paper)}.from u{color:var(--act);font-weight:650;font-size:15px;text-underline-offset:3px}.go{position:sticky;bottom:0;z-index:5}}
@media(max-width:820px){.desk,.desk.said{display:block;padding-inline:20px}.src{margin-top:14px}.keys{display:none}.end{grid-template-columns:minmax(0,1fr);width:auto;margin:20px;padding:30px 26px 40px}.rv{grid-template-columns:minmax(0,1fr)}.pr{grid-template-columns:minmax(0,1fr) auto}}
@media(max-width:600px){.lg{display:none}.rh{gap:4px}.rh button{padding:0 9px}.courses{margin-inline:-18px;padding-inline:18px;width:calc(100% + 36px)}.daily .q{padding:22px 18px}.daily .side{padding:16px 18px 22px}.daily .o{grid-template-columns:minmax(0,1fr);gap:8px}.low{padding-inline:18px}.cols>section{padding:22px 18px}.go{margin:18px -18px -22px;padding:12px 18px 16px}.res .more{padding-inline-start:0}.rh{padding:6px 12px}.rh .t{display:none}.rh .lv{margin-inline-end:auto}.prog{padding:0 14px;gap:3px}.room::before{background-image:linear-gradient(rgba(7,18,48,.34),rgba(7,18,48,.34)),url(media/quiz/room-day-phone.webp)}.dark .room::before{background-image:linear-gradient(rgba(7,18,48,.3),rgba(7,18,48,.3)),url(media/quiz/room-night-phone.webp)}.room.plain::before{background-image:none}.desk,.desk.said{padding:26px 10px 104px}.ask{padding:26px 18px 20px;min-height:0;border-radius:6px}.ask .foot{margin:0;padding-top:10px}.src{padding:22px 18px 14px}.end{margin:10px;padding:26px 18px 34px}.wait{padding:30px 22px}.ask h1{font-size:calc(24px*var(--z,1))}.ask h1.long{font-size:calc(21px*var(--z,1))}.opts{margin-top:22px}.opts button{min-height:56px;padding:10px 14px;gap:12px}.fill{flex-wrap:wrap}.foot{position:fixed;inset:auto 0 0;margin:0;padding:10px 16px calc(12px + env(safe-area-inset-bottom));background:var(--paper);border-top:1px solid var(--line);z-index:6;flex-wrap:nowrap}.foot .btn{flex:1;padding:0 12px}.mt{grid-template-columns:minmax(0,1fr);gap:14px}.none{padding:30px 18px}dialog{padding:24px 20px}}
/* the bookshelf: every book has its own camera, so scrolling only moves finished pictures */
.qm{--ln:var(--line);--card:var(--paper);--mu:var(--soft);--tx:var(--ink);--shade:16,38,78;--sh:.34;--mir:.5;--wall:radial-gradient(90% 80% at 30% 0,#fff,rgba(255,255,255,0) 70%),linear-gradient(#EEF3F9,#D9E5F1);--floor:linear-gradient(#B9CFE4,#D3E1EF 45%,#E4EDF6);--ez:cubic-bezier(.22,.8,.2,1);--disp:var(--sans)}.dark{--shade:2,7,22;--sh:.7;--mir:.48;--wall:radial-gradient(80% 90% at 32% 0,#1B3470,rgba(16,34,74,0) 72%),linear-gradient(#0D1C41,#0B1838);--floor:linear-gradient(#16306B,#10234F 50%,#0B1838)}
.shelf{position:relative;border:1px solid var(--ln);border-top:0;border-bottom:0;overflow:hidden;background:var(--wall);isolation:isolate}
.shelf::before{content:"";position:absolute;inset:var(--fy) 0 0;background:var(--floor)}.shelf::after{content:"";position:absolute;left:0;right:0;top:calc(var(--fy) - 26px);height:52px;background:linear-gradient(transparent,var(--hz) 50%,transparent);z-index:0;pointer-events:none}
.qm{--hz:rgba(226,236,246,.95)}.dark{--hz:rgba(17,36,82,.95)}
.row{position:relative;height:var(--sh2);margin:0 auto}
.fr{left:calc(var(--w)/-2);top:calc(-1*var(--h));width:var(--w);height:var(--h);transform:translateZ(calc(var(--t)/2));background:var(--c);color:var(--k);border-radius:1px 3px 3px 1px;overflow:hidden}
.fr svg{position:absolute;inset:0;width:100%;height:100%;display:block}.fr::after{content:"";position:absolute;inset:0;background:var(--grain)}
.fr::before{content:"";position:absolute;inset:0;z-index:2;background:linear-gradient(90deg,rgba(255,255,255,.2),rgba(0,0,0,.05) 3%,rgba(0,0,0,.24) 5.2%,rgba(255,255,255,.17) 6.6%,rgba(255,255,255,0) 11%),linear-gradient(112deg,rgba(255,255,255,.2),rgba(255,255,255,0) 42%,rgba(0,0,0,.13));box-shadow:inset 0 1px rgba(255,255,255,.35),inset -1px -1px rgba(0,0,0,.22)}
.thin .fr::before{background:linear-gradient(112deg,rgba(255,255,255,.25),rgba(255,255,255,0) 45%,rgba(20,40,80,.09));box-shadow:inset 0 0 0 1px rgba(20,40,80,.14)}
.st>div{position:absolute;top:0;height:100%;display:flex;align-items:center;justify-content:center;color:var(--k);background:linear-gradient(var(--a),var(--a)) 0 4.5%/100% 1.5px no-repeat,linear-gradient(var(--a),var(--a)) 0 6%/100% 4px no-repeat,linear-gradient(var(--a),var(--a)) 0 94%/100% 4px no-repeat,linear-gradient(var(--a),var(--a)) 0 95.5%/100% 1.5px no-repeat}
.thin .st>div{background:none}.thin .st b{font-family:var(--sans)}.st::after{content:"";position:absolute;inset:0;background:var(--l)}
.bk .tp{left:calc(var(--w)/-2 - var(--b));top:calc(-1*var(--h) - var(--t)/2);width:calc(var(--w) + var(--b));height:var(--t);transform:rotateX(90deg);border:3px solid var(--c);border-right:0;border-left-width:calc(var(--b) + 1px);border-radius:calc(var(--b) + 3px) 0 0 calc(var(--b) + 3px)/50% 0 0 50%;filter:brightness(1.12)}
.pg{left:calc(var(--w)/-2);top:calc(-1*var(--h) - var(--t)/2 + 2px);width:calc(var(--w) - 2px);height:var(--t);transform:rotateX(90deg);background:repeating-linear-gradient(rgba(120,96,50,.13) 0 1px,transparent 1px 4px),linear-gradient(90deg,#CDBF9F,#F3EBD8 18%,#F8F2E4)}
.thin .tp{border-width:1px;border-left-width:2px}.thin .pg{top:calc(-1*var(--h) - var(--t)/2)}
.rb{left:calc(var(--w)*.22);top:calc(-1*var(--h) - 17px);width:15px;height:30px;transform:translateZ(0);background:linear-gradient(90deg,#1E9BD6,#49BFF0);clip-path:polygon(0 0,50% 20%,100% 0,100% 100%,0 100%);opacity:0;transition:opacity .3s}.sel .rb{opacity:1}
.gs{left:calc(var(--w)*-.62);top:calc(var(--t)*-.5 - 22px);width:calc(var(--w)*1.3);height:calc(var(--t) + 44px);transform:rotateX(90deg) translateX(8px);background:radial-gradient(closest-side,rgba(var(--shade),calc(var(--sh)*1.25)),rgba(var(--shade),calc(var(--sh)*.75)) 55%,rgba(var(--shade),0));backface-visibility:visible!important;pointer-events:none}
.addb svg{width:26px;height:26px}
.rail{position:relative}.ar{position:absolute;z-index:4;display:grid;place-items:center;width:48px;height:48px;border-radius:50%;border:1px solid var(--ln);background:var(--card);color:var(--act);box-shadow:0 6px 18px -4px rgba(var(--shade),.45)}.ar svg{width:24px;height:24px}.ar.pv{left:12px}.ar.nx{right:12px}@media(hover:hover){.ar:hover{background:var(--soft)}}
.scr{position:relative;z-index:1;overflow-x:auto;overflow-y:hidden}.sl{position:absolute;left:0;top:0;width:0;height:100%;transition:transform .6s var(--ez)}.now .sl,.now .bk,.now .addb{transition:none!important}
.scn{position:absolute;left:0;top:var(--fy);width:0;height:0;perspective:2300px;perspective-origin:0 -620px;transform-style:flat}
.mir{position:absolute;left:-170px;width:340px;top:calc(var(--fy) - 4px);height:92px;overflow:hidden;opacity:var(--mir);-webkit-mask:linear-gradient(#000,transparent);mask:linear-gradient(#000,transparent);pointer-events:none}.mir>div{position:absolute;left:170px;top:4px;width:0;height:0;perspective:2300px;perspective-origin:0 -620px}
.bk{position:absolute;width:0;height:0;transform-style:preserve-3d;transition:transform .6s var(--ez);transform:rotateX(-4deg) translate3d(0,var(--up,0px),var(--z,0px)) rotateY(var(--ry));cursor:pointer}.mir .bk{transform:rotateX(-4deg) translate3d(0,calc(-1*var(--up,0px)),var(--z,0px)) scaleY(-1) rotateY(var(--ry))}
.bk>*{position:absolute;backface-visibility:hidden}
.bd{left:calc(var(--t)/-2);top:calc(-1*var(--h));width:var(--t);height:var(--h);background:var(--c)}
.st{top:calc(-1*var(--h));height:var(--h);overflow:hidden;background:var(--c)}.st b{writing-mode:vertical-rl;font:600 var(--fs)/1 var(--serif);white-space:nowrap}
.cap{position:absolute;left:0;top:calc(var(--fy) + 30px);transform:translateX(-50%);text-align:center}.cap>button:first-child{margin:0 auto}.cap>div{display:flex;flex-direction:column;align-items:center}
.cap>button>span:last-child{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}.cap>button:disabled{cursor:default}.cap>button:disabled .ck{display:none}
.cap small,.sb small{font-size:14px;line-height:1.35;color:var(--tx);font-weight:500}.cap small.warn,.sb small.warn{color:var(--bad)}progress{width:100px;height:5px;accent-color:var(--act);display:block;margin:5px auto 0}.sb progress{margin:5px 0 0}
.addb{position:absolute;left:0;top:calc(var(--fy)*.26);border:2px dashed var(--mu);border-radius:6px;background:none;color:var(--ink);font:700 15px/1.3 var(--sans);display:grid;place-content:center;justify-items:center;gap:8px;padding:8px;transition:transform .6s var(--ez)}.addb svg{width:26px;height:26px}
.scr{scrollbar-width:none;overscroll-behavior-x:contain}.scr::-webkit-scrollbar{display:none}.drag{cursor:grabbing;user-select:none}
.shelf{border:1px solid var(--line);border-radius:12px}.cap>button:first-child{display:flex;align-items:flex-start;gap:8px;padding:4px 2px;min-height:44px;font:700 15px/1.25 var(--sans)}.cap>div small{color:var(--ink)}.bk{border:0}
.cnt{position:absolute;z-index:3;right:14px;top:12px;font-size:14.5px;font-weight:600}.cnt:empty{display:none}
.res .more.flat,.more.flat{padding:0}.fnd{flex:1 1 180px}.courses{margin:0 0 14px;border-bottom:1px solid var(--line)}
.qm .pick>i{width:22px;flex:none}#main{background:var(--paper);border:1px solid var(--line);border-radius:16px;overflow:clip}#main>.courses{padding:6px 20px 0;margin:0;width:auto}
.daily .wy{margin-top:10px;font-size:16.5px;color:var(--field-soft)}.qrow p.h{font:700 16px var(--sans)!important}
.hdw{position:sticky;top:0;z-index:7}.rh>b{font-weight:700}.foot.still{position:static!important;padding:0!important;border:0!important;margin-top:20px!important;flex-wrap:wrap!important;background:none!important}
.sum{font-size:19px;margin-top:10px}.end h2{margin-bottom:12px}.rv .qq+p{margin-top:4px}.end .dots i.r{background:var(--act)}.mt i.e{background:none;box-shadow:inset 0 0 0 1.5px var(--line)}
.why4{display:grid;gap:8px;margin-top:14px}.why4 button{min-height:52px;padding:8px 14px;border-radius:10px;box-shadow:inset 0 0 0 1.5px var(--line);font-weight:700}.why4 button:hover{box-shadow:inset 0 0 0 1.5px var(--act)}
@media(min-width:1001px){.low2{display:none}}.low2{padding:0 34px 24px}@media(max-width:1000px){.go .gen{display:none}}@media(max-width:600px){.low2{padding:0 18px 20px}}@media(max-width:760px){.go{bottom:calc(63px + env(safe-area-inset-bottom))}}
dialog .x{display:grid;place-items:center}#paste{min-height:130px}input[type=file]{width:100%;min-height:46px;padding:9px;border:1.5px solid var(--line);border-radius:10px}
`;
})(window);
