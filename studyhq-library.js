/* Study Campus: the library (#/library), approved by Sarmad, 16 Dec 2026. Replaces "Notes & files".
 *
 * Everything the student uploaded, wrote or saved stands on a 3D shelf: books, articles, theses, notes,
 * slides and photos, plus one shelf for the next exam when an exam date is saved. The list view shows the
 * same items and is what people see where 3D can't run.
 *
 * Data (read through studyhq.js, api.S): study_files, notes and links in study_items, exam dates.
 * What the library adds per item (shelf, page, highlights, cover) is saved by api.lib.patch.
 * Drawing: three.js (vendor/three, the same copy the brain uses), only while the shelf is on screen.
 *
 *   StudyLibrary.view(api)   → a placeholder for the page
 *   StudyLibrary.after(api)  → puts the (kept) library into it and refreshes it
 *   StudyLibrary.leave()     → called on every other page: stops drawing */
(function (root) {
  'use strict';

  /* ---------------------------------------------------------------- plain rules (tested in tests/site) */
  var SHELVES = ['book', 'article', 'thesis', 'note', 'slide'];
  // Where an item stands when the student has not chosen a shelf.
  function shelfOf(kind, row) {
    var l = (row && row.library) || {};
    if (SHELVES.indexOf(l.shelf) !== -1 && !(kind === 'note')) return l.shelf;
    if (kind === 'note') return 'note';
    if (kind === 'file') {
      if (row.mime !== 'application/pdf') return 'slide';
      if (row.pages >= 80) return 'book';
      return /\b(slides?|folien|lecture \d|vorlesung \d)/i.test(row.name || '') ? 'slide' : 'article';
    }
    var t = String((row.source_meta || {}).type || '');
    return t === 'book' ? 'book' : t === 'dissertation' ? 'thesis' : 'article';
  }
  // The next exam that still lies ahead, or null: the exam shelf only exists when a date is saved.
  function nextExam(exams, now, H) {
    var today = H.startOfDay(now), best = null;
    (exams || []).forEach(function (x) {
      if (!x.exam_date) return;
      var days = Math.round((H.parseDay(x.exam_date) - today) / 86400000), key = x.course_key || H.courseKey(x.course_code || x.title);
      if (days >= 0 && key && (!best || days < best.days)) best = { key: key, days: days, label: x.course_code || x.title };
    });
    return best;
  }
  function authorsOf(m) {
    var a = (m && m.authors) || [], n = a.map(function (x) { return x.family || x.given || ''; }).filter(Boolean);
    return !n.length ? '' : n.length === 1 ? n[0] : n.length === 2 ? n[0] + ' & ' + n[1] : n[0] + ' et al.';
  }
  var PURE = { shelfOf: shelfOf, nextExam: nextExam, authorsOf: authorsOf, SHELVES: SHELVES };
  if (typeof document === 'undefined') { root.StudyLibrary = PURE; return; }

  /* ---------------------------------------------------------------- state */
  var api, S, H, page = null, sheet = null, dlg = null;
  var tab = '', course = '', grp = 'course', view = 'shelf', q = '', shown = 60;
  var all = [], cur = [], groups = [], exam = null, open = null, openFrom = null, depth = 0, swallow = 0;
  var RM = matchMedia('(prefers-reduced-motion:reduce)').matches, FINE = matchMedia('(pointer:fine)').matches;
  var EASE = 'cubic-bezier(.2,.8,.2,1)', SF = 'Source Serif 4', UF = 'Source Sans 3';
  function $(id) { return document.getElementById('sl-' + id); }
  function T(k, d, v) { return api.T('lib.' + k, d, v); }
  function E(s) { return api.esc(s == null ? '' : s); }
  function cl(a, b, c) { return Math.min(c, Math.max(b, a)); }
  function dark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }
  function shelfName(k) { return { book: T('books', 'Books'), article: T('articles', 'Articles'), thesis: T('theses', 'Theses'), note: T('notes', 'Notes'), slide: T('slides', 'Slides & photos') }[k]; }
  function oneName(it) { return it.kind === 'file' && it.mime !== 'application/pdf' ? T('photo', 'Photo') : { book: T('book', 'Book'), article: it.link ? T('link', 'Link') : T('article', 'Article'), thesis: T('thesis', 'Thesis'), note: T('note1', 'Note'), slide: T('slide1', 'Slides') }[it.type]; }

  /* items: one list for files, notes, links and saved sources */
  function gather() {
    var cards = {}, files = {}, out = [], today = H.iso(new Date());
    api.allCards().forEach(function (c) { (cards[c.noteId] = cards[c.noteId] || []).push(c); });
    function due(list) { return list.filter(function (c) { var s = S.cardStates[c.id]; return !s || (!s.dismissed && s.due <= today); }); }
    S.files.forEach(function (f) { files[f.id] = f; });
    var linked = {}, asked = {};
    S.items.forEach(function (i) {
      var l = i.library || {};
      if (i.kind === 'resource' && l.file && files[l.file]) linked[l.file] = 1;
      if (i.kind === 'note' && l.quizFor) (asked[l.quizFor] = asked[l.quizFor] || []).push(i.id);
    });
    function base(kind, row) {
      var l = row.library || {};
      return { key: kind + ':' + row.id, kind: kind, row: row, type: shelfOf(kind, row), course: row.course_label || '', ck: row.course_label ? row.course_key || H.courseKey(row.course_label) || '' : '', at: +l.page || 0, hl: Array.isArray(l.hl) ? l.hl : [], created: row.created_at || '' };
    }
    function finish(it) {
      var src = it.kind === 'note' ? [it.row.id] : asked[it.key] || [];
      it.cards = src.reduce(function (a, id) { return a.concat(cards[id] || []); }, []); it.due = due(it.cards);
      if (it.at > it.pages) it.at = it.pages || 0;
      out.push(it);
    }
    S.files.forEach(function (f) {
      if (linked[f.id]) return;
      var it = base('file', f); it.title = String(f.name || '').replace(/\.pdf$/i, ''); it.file = f; it.mime = f.mime; it.pages = f.mime === 'application/pdf' ? (f.pages || 0) : 0; it.wide = !!(f.library || {}).wide; finish(it);
    });
    S.items.forEach(function (i) {
      if (i.kind !== 'note' && i.kind !== 'resource') return;
      var it = base(i.kind, i); it.title = i.title; it.body = i.body || '';
      if (i.kind === 'resource') {
        var m = i.source_meta || null, f = (i.library || {}).file && files[i.library.file];
        it.url = /^https?:\/\//i.test(i.url || '') ? i.url : ''; it.link = !m; it.by = authorsOf(m); it.year = (m && m.year) || '';
        if (f) { it.file = f; it.mime = f.mime; it.pages = f.pages || 0; it.wide = !!(f.library || {}).wide; }
      }
      finish(it);
    });
    return dress(out);
  }
  // Each new book, article or thesis gets the next cover in a row of colours and layouts, so neighbours in time never look alike.
  // The number is remembered on this device, so a cover keeps its colours when something else is deleted.
  function dress(list) {
    var old = api.lib.recall('looks'), map = {}, top = {}; if (!old || typeof old !== 'object') old = {};
    list.forEach(function (it) { var n = old[it.key]; if (n >= 0 && n === Math.floor(n)) { map[it.key] = n; top[it.type] = Math.max(top[it.type] === undefined ? -1 : top[it.type], n); } });
    list.filter(function (it) { return map[it.key] === undefined; }).sort(function (a, b) { return a.created < b.created ? -1 : a.created > b.created ? 1 : a.key < b.key ? -1 : 1; })
      .forEach(function (it) { map[it.key] = top[it.type] = (top[it.type] === undefined ? -1 : top[it.type]) + 1; });
    list.forEach(function (it) { it.n = map[it.key]; });
    if (JSON.stringify(map) !== JSON.stringify(old)) api.lib.remember('looks', map);
    return list;
  }
  function byKey(k) { return all.filter(function (i) { return i.key === k; })[0] || null; }
  function progress(it) {
    if (it.pages) return it.at >= it.pages ? T('finished', 'Finished') : it.at ? T('stopped', 'You stopped at page {{n}}', { n: it.at }) : T('notstarted', 'Not started');
    if (it.kind === 'note') return it.row.pending ? T('pending', 'Waiting to sync') : T('own', 'Your own note');
    if (it.kind === 'resource') return it.link ? T('savedlink', 'Saved link') : T('fromsources', 'Saved from Find sources');
    return it.mime === 'application/pdf' ? T('ready', 'Ready to read') : T('photo', 'Photo');
  }
  function meta(it) {
    var what = it.by ? it.by + (it.year ? ', ' + it.year : '') : it.pages ? T('pages', '{{n}} pages', { n: it.pages }) : oneName(it);
    return (it.course ? it.course + ', ' : '') + what;
  }
  function state(it) { return !it.pages ? 3 : it.at >= it.pages ? 2 : it.at ? 0 : 1; }
  function stateName(n) { return [T('g-reading', 'Reading'), T('g-not', 'Not started'), T('g-done', 'Finished'), T('g-none', 'No pages to track')][n]; }
  function halfYear(it) {
    var d = new Date(it.created || Date.now()), m = d.getMonth(), y = d.getFullYear(); if (isNaN(y)) return [0, ''];
    if (m >= 3 && m <= 8) return [y * 2, T('summer', 'Summer {{y}}', { y: y })];
    if (m > 8) y += 1; return [y * 2 - 1, T('winter', 'Winter {{a}}/{{b}}', { a: y - 1, b: String(y).slice(2) })];
  }
  function groupOf(it) { // [order, label]
    if (tab === 'exam') return [SHELVES.indexOf(it.type), shelfName(it.type)];
    if (grp === 'term') { var t = halfYear(it); return [-t[0], t[1]]; }
    if (grp === 'state') return [state(it), stateName(state(it))];
    if (grp === 'az') { var c = (it.title.trim()[0] || '#').toUpperCase(); return [c, c]; }
    if (!it.ck) return [9999, T('nocourse', 'No course')];
    var i = S.courses.list.findIndex(function (x) { return x.key === it.ck; }); return [i < 0 ? 9998 : i, it.course];
  }
  function inCourse(it) { return !course || (course === '-' ? !it.ck : it.ck === course); }
  function onTab(it, k) { return k === 'exam' ? !!exam && it.ck === exam.key : it.type === k; }
  function arrange(list) {
    return list.map(function (i) { return [groupOf(i)[0], i]; }).sort(function (a, b) { return (a[0] > b[0]) - (a[0] < b[0]) || (grp === 'az' ? a[1].title.localeCompare(b[1].title) : 0); }).map(function (x) { return x[1]; });
  }

  /* ---------------------------------------------------------------- look */
  var STYLE = `
.sl{--sl-page:#F5F6F3;--sl-card:#fff;--sl-ink:#1A3763;--sl-tx:#22324F;--sl-mu:#5B6B85;--sl-ln:#DFE5EE;--sl-act:#0B6FAF;--sl-on:#fff;--sl-soft:#EAF3FA;--sl-wall:#fff;--sl-floor:#0F2460;--sl-sheet:#fff;--sl-sans:'Source Sans 3',Manrope,system-ui,sans-serif;--sl-serif:'Source Serif 4',Georgia,serif;color:var(--sl-tx);font:500 16px/1.5 var(--sl-sans);text-align:start}
html[data-theme="dark"] .sl{--sl-page:#0A1630;--sl-card:#10224A;--sl-ink:#EEF5FF;--sl-tx:#C9D6EA;--sl-mu:#9FB3CF;--sl-ln:#25396A;--sl-act:#28A9E0;--sl-on:#04121F;--sl-soft:#123257;--sl-wall:#0A1630;--sl-floor:#10224A;--sl-sheet:#0D1B3B}
.sl *{box-sizing:border-box;min-width:0}.sl [hidden]{display:none!important}.sl h2,.sl h3,.sl p{margin:0}.sl svg{display:block}
.sl button,.sl select,.sl input,.sl textarea{font-family:inherit;color:inherit}
.sl :focus-visible{outline:3px solid #28A9E0;outline-offset:2px}
.sl-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--sl-ln);background:var(--sl-card);color:var(--sl-ink)!important;font:700 14.5px var(--sl-sans);white-space:nowrap;cursor:pointer;text-decoration:none}
.sl-btn.pri{background:var(--sl-act);border-color:var(--sl-act);color:var(--sl-on)!important}.sl-btn:disabled{opacity:.6;cursor:default}
.sl-ac{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
.sl-top,.sl-bar2{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px}.sl-bar2{justify-content:space-between}
.sl-find{flex:1 1 240px;display:flex;align-items:center;gap:10px;border:1px solid var(--sl-ln);border-radius:10px;background:var(--sl-card);padding:0 14px}
.sl-find input{flex:1;border:0!important;background:none!important;min-height:44px;outline:0!important;font-size:16px;padding:0}.sl-find:focus-within{outline:3px solid #28A9E0}
.sl-tools{display:flex;gap:8px;flex-wrap:wrap}
.sl select{min-height:44px;border:1px solid var(--sl-ln);border-radius:10px;background:var(--sl-card);padding:0 10px;font-size:14.5px;font-weight:700;max-width:220px}
.sl-seg{display:flex;border:1px solid var(--sl-ln);border-radius:10px;background:var(--sl-card);padding:3px}
.sl-seg button{border:0;background:none;min-height:38px;padding:0 13px;border-radius:7px;font-weight:700;font-size:14.5px;cursor:pointer}.sl-seg [aria-pressed=true]{background:var(--sl-soft);color:var(--sl-act)!important}
.sl-tabs{overflow-x:auto;scrollbar-width:none;max-width:100%}.sl-tabin{position:relative;display:inline-flex;border:1px solid var(--sl-ink);background:var(--sl-card)}
html[data-theme="dark"] .sl-tabin{border-color:#3B5490}
.sl-tabin button{position:relative;border:0;border-inline-start:1px solid var(--sl-ln);background:none;min-height:44px;padding:0 15px;font-weight:700;font-size:14.5px;color:var(--sl-ink);white-space:nowrap;cursor:pointer;transition:color .45s ${EASE}}
.sl-tabin button:first-of-type{border-inline-start:0}.sl-tabin button[aria-pressed=true]{color:var(--sl-on)!important}.sl-tabin em{font-style:normal;opacity:.75;margin-inline-start:7px}
.sl-tabin>i{position:absolute;left:0;top:0;bottom:0;background:var(--sl-act);transition:transform .6s ${EASE},width .6s ${EASE}}
.sl-stage{position:relative;border-radius:18px;overflow:hidden;background:var(--sl-floor);border:1px solid var(--sl-ln);user-select:none;-webkit-user-select:none}
.sl-wall{position:relative;background:var(--sl-wall);touch-action:pan-y;cursor:grab;overflow:hidden;min-height:180px}.sl-wall.drag{cursor:grabbing!important}
.sl-wall canvas{display:block;width:100%;height:100%;clip-path:inset(0 50%);transition:clip-path .9s ${EASE}}
.sl-ledge{height:9px;background:#28A9E0}
.sl-rail{display:flex;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid rgba(255,255,255,.14);padding:0 10px}
.sl-rail button{flex:none;border:0;border-top:3px solid transparent;border-bottom:3px solid transparent;background:none;color:#B9CBE6!important;font-weight:600;font-size:14.5px;min-height:44px;padding:0 13px;white-space:nowrap;cursor:pointer}
.sl-rail button[aria-pressed=true]{color:#fff!important;border-bottom-color:#28A9E0}.sl-rail em{font-style:normal;opacity:.75;margin-inline-start:6px}.sl-rail button:first-child{margin-inline-start:auto}.sl-rail button:last-child{margin-inline-end:auto}
.sl-cap{position:relative;color:#fff;text-align:center;padding:13px 190px 15px;display:grid;justify-items:center;gap:5px}
.sl-ln{overflow:hidden;width:100%;position:relative}.sl-ln>span{display:block;overflow-wrap:anywhere}.sl-ln>span+span{position:absolute;inset:0}
.sl-c1{font:500 30px/1.18 var(--sl-serif);letter-spacing:-.01em;min-height:1.18em}.sl-c2{font-size:15px;font-weight:600;color:#9BE3FF;min-height:1.5em}.sl-c3{font-size:14.5px;color:#C9D6EA}
.sl-cap .sl-btn{background:#fff;color:#0F2460!important;border-color:#fff}.sl-cap .sl-btn.gho{background:none;color:#fff!important;border-color:rgba(255,255,255,.5)}
.sl-ar{position:absolute;width:48px;height:48px;border:1px solid rgba(255,255,255,.35);border-radius:50%;background:none;color:#fff!important;display:grid;place-items:center;cursor:pointer}.sl-ar:disabled{opacity:.3;cursor:default}#sl-pv{left:18px}#sl-nx{right:18px}
#sl-em{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:6px}
.sl.first .sl-tools,.sl.first .sl-tabs,.sl.first .sl-find,.sl.first #sl-fnd,.sl.first #sl-add{display:none}.sl.first .sl-cap{padding:22px 24px 26px}
@media(min-width:701px){.sl-cap #sl-op{position:absolute;right:84px;top:50%;transform:translateY(-50%);min-width:88px}.sl-ar{top:50%;transform:translateY(-50%)}}
.sl-empty{padding:60px 24px;text-align:center;background:var(--sl-card);border:1px solid var(--sl-ln);border-radius:18px;color:var(--sl-mu)}.sl-empty b{display:block;color:var(--sl-ink);font-size:19px;margin-bottom:6px}.sl-empty .sl-ac{justify-content:center;margin-top:16px}
.sl-list{background:var(--sl-card);border:1px solid var(--sl-ln);border-radius:18px;overflow:hidden}
.sl-list h2{font-size:15px;font-weight:700;color:var(--sl-ink);background:var(--sl-soft);padding:9px 18px;border-top:1px solid var(--sl-ln)}.sl-list h2:first-child{border:0}
.sl-row{display:grid;grid-template-columns:52px minmax(0,1fr) 150px auto;gap:16px;align-items:center;padding:12px 18px;border-top:1px solid var(--sl-ln)}
.sl-row .th{height:58px;max-width:52px;justify-self:center}.sl-row .th>svg,.sl-row .th>img{height:58px;width:auto;max-width:52px;object-fit:cover}
.sl-row b{display:block;color:var(--sl-ink);font-weight:700;overflow-wrap:anywhere}.sl-row small{font-size:14px;color:var(--sl-mu)}.sl-row p{font-size:14.5px;margin-top:4px;overflow-wrap:anywhere}
.sl-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-inline-end:7px}
.sl-pb{height:6px;border-radius:3px;background:var(--sl-ln);overflow:hidden}.sl-pb i{display:block;height:100%;background:var(--sl-act)}.sl-pb.fin i{background:#D9A52E}
.sl-dt{position:fixed;inset:0;z-index:2000;background:var(--sl-sheet);overflow:auto;overscroll-behavior:contain}
.sl-dtb{position:sticky;top:0;z-index:2;background:var(--sl-sheet);padding:16px 28px}
.sl-g{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:5vw;max-width:1240px;margin:0 auto;padding:12px 28px 60px;align-items:start}
.sl-g .L{display:grid;gap:18px;max-width:600px}.sl-m{overflow:hidden;padding:4px;margin:-4px}
.sl-g h2{font:500 clamp(34px,4.4vw,60px)/1.08 var(--sl-serif);letter-spacing:-.025em;color:var(--sl-ink);overflow-wrap:anywhere}.sl-g h3{font-size:17px;font-weight:800;color:var(--sl-ink);margin-bottom:8px}
.sl-ct{font-weight:700;font-size:15px;color:var(--sl-act)}.sl-mt{color:var(--sl-mu);font-size:15px}
.sl-pg{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px}.sl-pg input{width:86px;min-height:44px;border:1px solid var(--sl-ln);border-radius:10px;background:var(--sl-card);text-align:center;font-weight:800;font-size:16px}
.sl-body{white-space:pre-wrap;overflow-wrap:anywhere;font-size:17px;line-height:1.6;background:var(--sl-soft);padding:18px 20px;border-radius:4px;color:var(--sl-tx)}
.sl-q{background:#0F2460;color:#fff;border-radius:14px;padding:22px}html[data-theme="dark"] .sl-q{background:#173068}.sl-q p{font:500 21px/1.35 var(--sl-serif);overflow-wrap:anywhere}.sl-q .a{font:500 16px/1.5 var(--sl-sans);color:#C9E9FA;margin-top:12px}
.sl-q div{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;align-items:center}.sl-q .sl-btn{background:#fff;border-color:#fff;color:#0F2460!important}.sl-q .sl-btn.o{background:none;color:#fff!important;border-color:#6F87BF}.sl-q small{font-size:14px;color:#A9C8E0;margin-inline-start:auto}
.sl-lk{display:block;width:100%;text-align:start;border:0;border-top:1px solid var(--sl-ln);background:none;min-height:46px;padding:8px 4px;font:700 16px/1.4 var(--sl-sans);color:var(--sl-ink)!important;cursor:pointer;overflow-wrap:anywhere}
.sl-ft{display:flex;gap:10px;flex-wrap:wrap;align-items:center;font-size:14.5px;font-weight:700}
.sl-R{position:sticky;top:84px;display:grid;place-items:center}.sl-R>svg{max-width:100%;height:min(74vh,640px);width:auto;overflow:visible}
.sl-toast{position:fixed;left:50%;bottom:calc(26px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:3000;background:#04121F;color:#fff!important;border-radius:12px;padding:10px 18px;font-size:14.5px;font-weight:600;display:flex;gap:14px;align-items:center;max-width:calc(100vw - 32px);box-shadow:0 12px 34px rgba(0,0,0,.35)}.sl-toast button{border:0;background:none;color:#9BE3FF;font:800 14.5px var(--sl-sans);min-height:36px;cursor:pointer}
dialog.sl{border-radius:18px;background:var(--sl-card);color:var(--sl-tx);width:min(500px,calc(100vw - 24px));padding:24px}dialog.sl h2{font-size:21px;font-weight:800;color:var(--sl-ink);margin-bottom:14px}
dialog.sl form{display:grid;gap:14px}dialog.sl label{display:grid;gap:5px;font-weight:700;font-size:14.5px}dialog.sl select{max-width:none}dialog.sl input[type=text]{min-height:44px;border:1px solid var(--sl-ln);border-radius:10px;background:var(--sl-page);padding:0 12px;font-size:16px}
.sl-drop{border:2px dashed var(--sl-act);border-radius:12px;padding:22px;text-align:center;background:var(--sl-soft);color:var(--sl-ink);cursor:pointer;overflow-wrap:anywhere}.sl-drop:focus-within{outline:3px solid #28A9E0}
.sl .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:820px){.sl-toast{bottom:calc(84px + env(safe-area-inset-bottom,0px))}}
@media(max-width:700px){
.sl-find{flex:1 1 100%}.sl-top .sl-btn{flex:1}.sl-top{gap:8px;margin-bottom:8px}.sl-bar2{gap:8px;margin-bottom:10px}.sl-bar2>*{flex:1 1 100%}.sl-tools{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;order:-1}.sl select{max-width:100%;width:100%}.sl-tabin button{padding:0 13px}
.sl-cap{padding:14px 16px 18px}.sl-c1{font-size:23px;min-height:0}.sl-cap #sl-op{margin-top:6px;min-width:120px}.sl-ar{bottom:16px;width:46px;height:46px}
.sl-row{grid-template-columns:44px minmax(0,1fr) auto;gap:12px;padding:12px}.sl-row .sl-pb{display:none}
.sl-g{grid-template-columns:minmax(0,1fr);gap:24px;padding:4px 20px 40px}.sl-R{order:-1;position:static}.sl-R>svg{height:42vh}.sl-dtb{padding:12px 20px}
}
@media(prefers-reduced-motion:reduce){.sl *,.sl-wall canvas{transition:none!important}}
`;

  /* ---------------------------------------------------------------- covers, drawn as SVG (a PDF's own first page when there is one) */
  function mix(a, b, k) { function h(x) { return [1, 3, 5].map(function (i) { return parseInt(x.substr(i, 2), 16); }); } var A = h(a), B = h(b); return '#' + A.map(function (v, i) { return Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0'); }).join(''); }
  function tone(it) { var c = it.ck ? api.colorOf(it.ck) : '#0F2460'; if (!/^#[0-9a-f]{6}$/i.test(c)) c = '#0F2460'; return c; }
  function hash(s) { var n = 0; for (var i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) >>> 0; return n; }
  // Covers: [cloth, lettering, second colour, accent]. Lettering on cloth is at least 4.5 to 1.
  var CLOTH = [['#0B5C8E', '#F9F4E6', '#62B6DD', '#F4C552'], ['#B2382A', '#FBF3E4', '#EE8A6C', '#FFD79A'], ['#1B6548', '#F7F3E3', '#79C39A', '#F5CC6A'], ['#F0B42B', '#2A1D05', '#CB7A12', '#8C2F1B'],
    ['#6A2C6C', '#FBF1EC', '#C28BC6', '#F5B79C'], ['#93CDEB', '#0A2946', '#2C7DB4', '#FFF4CC'], ['#A84509', '#FFF4E2', '#F29A54', '#FFE08F'], ['#0E6F69', '#F4F7EA', '#69CBBF', '#FFDF88'],
    ['#F39382', '#3B0E0A', '#C7483F', '#FFE6CC'], ['#3A399C', '#F6F3FF', '#908FE8', '#FF9F7C'], ['#9BD9BF', '#0B3A2D', '#2B9A75', '#FFF1C8'], ['#9A1D49', '#FFF2EC', '#E77C9C', '#F8CA76'],
    ['#566319', '#FAF6E0', '#B2C158', '#F7E5A6'], ['#15245E', '#F6F1E4', '#5F7CDA', '#F6BB4C']];
  var DEEP = ['#101F52', '#4A1220', '#0F3B2E', '#3A1747', '#0B3A4A', '#43260F', '#33401A', '#232A3A'];
  function pal(it) { return CLOTH[(it.n || 0) % CLOTH.length]; }
  function motif(it) { return ART[((it.n || 0) * 3 + 5) % ART.length]; }
  function wrap(t, m) { var o = ['']; String(t).split(/\s+/).forEach(function (w) { while (w.length > m + 4) { if (o[o.length - 1]) o.push(''); o[o.length - 1] = w.slice(0, m); w = w.slice(m); o.push(''); } var l = o.length - 1; if ((o[l] + ' ' + w).trim().length > m && o[l]) o.push(w); else o[l] = (o[l] + ' ' + w).trim(); }); return o.filter(Boolean); }
  function cut(lines, n) { if (lines.length > n) { lines = lines.slice(0, n); lines[n - 1] = lines[n - 1].replace(/[\s.,;:]+$/, '') + '…'; } return lines; }
  function line(t, x, y, s, f, fam, wt, mid) { return '<text x="' + x + '" y="' + y + '"' + (mid ? ' text-anchor="middle"' : '') + ' font-family="\'' + fam + '\'" font-weight="' + wt + '" font-size="' + s + '" fill="' + f + '" letter-spacing="' + (mid ? 0 : -s * .012) + '">' + E(t) + '</text>'; }
  function txt(t, x, y, s, m, f, fam, wt, lh, mx) { return cut(wrap(t, m), mx).map(function (l, i) { return line(l, x, y + i * s * lh, s, f, fam, wt); }).join(''); }
  function R(x, y, w, h, f, r) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + f + '" rx="' + (r || 0) + '"/>'; }
  function C(x, y, r, f) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '"/>'; }
  function P(d, f, x) { return '<path d="' + d + '" fill="' + f + '" ' + (x || '') + '/>'; }
  function rep(k, f) { var s = ''; for (var i = 0; i < k; i++) s += f(i); return s; }
  var ART = [
    function (b, i, a, c) { return rep(6, function (k) { var h = 230 - k * 38, s = 40 + k * 4, d = 'M0 450'; for (var x = 0; x <= 306; x += 6) d += 'L' + x + ' ' + (450 - h * Math.exp(-Math.pow(x - 153, 2) / (2 * s * s * 1.4))).toFixed(1); return P(d + 'L306 450Z', k === 3 ? c : k % 2 ? b : a); }); },
    function (b, i, a, c) { return rep(48, function (k) { var x = k % 6, y = k / 6 | 0; return C(40 + x * 45, 196 + y * 33, (3 + 12 * Math.exp(-(Math.pow(x - 2.5, 2) + Math.pow(y - 3.5, 2)) / 7)).toFixed(1), k === 26 ? c : (x + y) % 2 ? a : i); }); },
    function (b, i, a, c) { return P('M0 170H306V450H0Z', c) + P('M0 190 306 420V450H270L0 244Z', a) + P('M306 190 0 420v30h36L306 244Z', i) + C(153, 318, 30, b); },
    function (b, i, a, c) { return rep(4, function (k) { var x = 28 + (k % 2) * 128, y = 170 + (k >> 1) * 124, d = k === 0 || k === 3; return R(x, y, 118, 118, d ? a : c) + P('M' + x + ' ' + y + 'h118L' + x + ' ' + (y + 118) + 'Z', d ? c : b); }); },
    function (b, i, a, c) { return [[0, 170], [1, 120], [2, 104], [2, 60], [1, 140], [2, 90], [0, 110]].map(function (z, k) { return R(28 + z[0] * 38, 180 + k * 33, z[1], 20, k % 3 === 2 ? a : i, 10); }).join(''); },
    function (b, i, a, c) { return rep(11, function (k) { var h = 26 + k * 19; return R(22 + k * 24, 410 - h, 19, h, k % 3 === 0 ? c : a); }); },
    function (b, i, a, c) { return rep(4, function (k) { var s = 1 - k * .21, w = 125 * s, h = 250 * s; return P('M' + (153 - w) + ' 450V' + (450 - h * .55) + 'Q' + (153 - w) + ' ' + (450 - h * .85) + ' 153 ' + (450 - h) + 'Q' + (153 + w) + ' ' + (450 - h * .85) + ' ' + (153 + w) + ' ' + (450 - h * .55) + 'V450Z', [a, c, i, b][k]); }); },
    function (b, i, a, c) { return rep(34, function (k) { var x = 18 + (k * 83) % 272, y = 400 - x * .62 + ((k * 47) % 90 - 45); return C(x, y.toFixed(1), 5 + k % 4 * 2, k % 3 ? a : c); }) + P('M-5 414 311 218', 'none', 'stroke="' + i + '" stroke-width="9"'); }
  ];
  function isImg(it) { return it.kind === 'file' && it.mime !== 'application/pdf'; }
  function wide(it) { return isImg(it) || it.wide || (it.type === 'slide' && !covers[it.key]); }
  function vw(it) { return it.type === 'slide' || isImg(it) ? (wide(it) ? 600 : 318) : it.type === 'book' ? 306 : 318; }
  function art(it, pic) {
    var w = vw(it), c = tone(it), s = '', src = pic === false ? '' : covers[it.key] || '';
    if (src) return R(0, 0, w, 450, '#fff') + '<image href="' + E(src) + '" x="' + (isImg(it) ? 14 : 0) + '" y="' + (isImg(it) ? 14 : 0) + '" width="' + (isImg(it) ? w - 28 : w) + '" height="' + (isImg(it) ? 422 : 450) + '" preserveAspectRatio="xMidYMid slice"/>';
    if (it.type === 'book') {
      var p = pal(it), big = it.title.length <= 24, fs = big ? 35 : 29, m = big ? 13 : 16, n = cut(wrap(it.title, m), 4).length, win = mix(p[0], p[2], .16), by = it.by ? it.by + (it.year ? ', ' + it.year : '') : '', lay = (it.n || 0) % 3;
      var draw = function (x, y, w, h, box, bg) { return '<svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" viewBox="' + box + '" preserveAspectRatio="xMidYMid slice">' + R(0, 0, 306, 460, bg) + motif(it)(bg, p[1], p[2], p[3]) + '</svg>'; }, hinge = R(0, 0, 8, 450, 'rgba(0,0,0,.14)');
      var name = function (y) { return txt(it.title, 26, y, fs, m, p[1], SF, 600, 1.1, 4) + (by ? txt(by, 26, y + 25 + (n - 1) * fs * 1.1, 13.5, 32, p[1], UF, 600, 1.2, 1) : ''); };
      // 1: the drawing runs off the cover. 2: the drawing on top, the title below. 0: the drawing in a frame.
      if (lay === 1) return R(0, 0, 306, 450, p[0]) + draw(0, 196, 306, 216, '0 186 306 216', p[0]) + R(0, 410, 306, 40, p[0]) + name(56) + txt(it.course, 26, 435, 13.5, 30, p[1], UF, 700, 1, 1) + hinge;
      if (lay === 2) return R(0, 0, 306, 450, p[0]) + draw(0, 0, 306, 222, '0 170 306 222', win) + R(0, 222, 306, 7, p[3]) + name(272 - (n > 3 ? 8 : 0)) + txt(it.course, 26, 434, 13.5, 30, p[1], UF, 700, 1, 1) + hinge;
      return R(0, 0, 306, 450, p[0]) + name(56) + draw(26, 188, 254, 206, '0 162 306 248', win) + R(26, 410, 254, 1.2, p[2]) + txt(it.course, 26, 432, 13.5, 30, p[1], UF, 700, 1, 1) + hinge;
    }
    if (it.type === 'thesis') {
      var g = '#E6C36A', l = cut(wrap(it.title, 16), 6), y = 150 - l.length * 6;
      return R(0, 0, w, 450, DEEP[(it.n || 0) % DEEP.length]) + '<rect x="18" y="18" width="' + (w - 36) + '" height="414" fill="none" stroke="' + g + '" stroke-width="2"/><rect x="24" y="24" width="' + (w - 48) + '" height="402" fill="none" stroke="' + g + '" stroke-width=".8"/>' +
        line(it.course.slice(0, 30), w / 2, 70, 14, g, UF, 700, true) + l.map(function (t, i) { return line(t, w / 2, y + i * 33, 28, g, SF, 600, true); }).join('') + R(w / 2 - 30, 336, 60, 1.5, g) + line(T('thesis', 'Thesis'), w / 2, 362, 17, g, SF, 500, true) + (it.by ? line(it.by.slice(0, 34), w / 2, 388, 14, g, UF, 600, true) : '') + (it.year ? line(it.year, w / 2, 408, 14, g, UF, 600, true) : '');
    }
    if (it.type === 'article') {
      var q = pal(it), an = cut(wrap(it.title, 21), 4).length, qb = mix(q[0], q[2], .3);   // a journal issue: colour and a drawing above, the paper below
      return R(0, 0, w, 450, '#FDFDFB') + R(0, 0, w, 200, q[0]) + txt(it.title, 26, 56, 25, 21, q[1], SF, 600, 1.15, 4) + (it.by ? txt(it.by + (it.year ? ', ' + it.year : ''), 26, 60 + an * 29, 13, 40, q[1], UF, 700, 1.2, 1) : '') +
        '<svg x="0" y="200" width="' + w + '" height="104" viewBox="0 262 306 100" preserveAspectRatio="xMidYMid slice">' + R(0, 0, 306, 460, qb) + motif(it)(qb, q[1], q[2], q[3]) + '</svg>' +
        rep(2, function (k) { return rep(9, function (j) { return R(26 + k * 138, 326 + j * 12, j === 8 ? 70 : (j * 7) % 4 ? 126 : 112, 4.5, j === 0 && !k ? q[2] : '#BCC5D2'); }); });
    }
    if (it.type === 'note') {
      s = R(0, 0, w, 450, '#FFFDF2') + rep(14, function (k) { return R(0, 92 + k * 25.6, w, 1.2, '#BFD6EA'); }) + R(0, 0, w, 40, c) + rep(11, function (k) { return C(20 + k * 28, 40, 5, '#0A1630'); }) + txt(it.title, 24, 84, 23, 25, '#14243B', SF, 600, 1, 1);
      var ny = 112.5; String(it.body || '').split('\n').forEach(function (t) { wrap(t, 36).forEach(function (z) { if (ny < 435) s += line(z, 24, ny, 15.5, '#33486A', UF, 500); ny += 25.6; }); });
      return s;
    }
    return R(0, 0, w, 450, '#fff') + R(0, 0, w * .326, 450, c) + txt(it.title, w * .376, 96, w > 400 ? 42 : 24, w > 400 ? 15 : 14, '#14243B', SF, 600, 1.1, 4) + txt(it.course, w * .04, 60, w > 400 ? 24 : 13, 11, '#fff', UF, 800, 1.1, 2) + rep(3, function (k) { return C(w * .39, 300 + k * 40, w * .01, c) + R(w * .424, 294 + k * 40, w * [.45, .366, .3][k], 11, '#C7D0DD', 5); });
  }
  function svg(it, x) { return '<svg viewBox="0 0 ' + vw(it) + ' 450" preserveAspectRatio="none" aria-hidden="true" ' + (x || '') + '>' + art(it) + '</svg>'; }

  // Cover pictures: a photo is its own cover; a PDF has a small picture of its first page in the student's storage.
  var covers = {}, asking = {};
  function wantCover(it) {
    if (covers[it.key] || asking[it.key] || !it.file) return;
    if (!isImg(it) && !((it.file.library || {}).cover)) return;
    asking[it.key] = 1;
    api.lib.cover(it.file, isImg(it)).then(async function (u) { if (!u || (['book', 'article', 'thesis'].indexOf(it.type) >= 0 && !isImg(it) && await plain(u))) return; covers[it.key] = u; drop(it.key); later(); document.querySelectorAll('[data-slc]').forEach(function (e) { if (e.dataset.slc === it.key) e.innerHTML = mini(it); }); }, function () { /* the drawn cover stays */ });
  }
  // A first page that is mostly white paper makes a dull cover: those books get a drawn one. Real, coloured covers are kept.
  function plain(u) {
    return new Promise(function (ok) {
      var im = new Image(); im.onerror = function () { ok(false); };
      im.onload = function () { try { var c = document.createElement('canvas'), g = c.getContext('2d'), n = 0; c.width = 36; c.height = 50; g.drawImage(im, 0, 0, 36, 50); var d = g.getImageData(0, 0, 36, 50).data; for (var i = 0; i < d.length; i += 4) if (Math.min(d[i], d[i + 1], d[i + 2]) > 222) n++; ok(n / 1800 > .6); } catch (e) { ok(false); } };
      im.src = u;
    });
  }
  var lt; function later() { clearTimeout(lt); lt = setTimeout(function () { if (!page || !page.isConnected) return; if (view === 'list' || q) list(); else { build(true); wake(); } }, 120); }

  /* ---------------------------------------------------------------- the 3D shelf */
  var TH = null, gl = null, glState = 'new', scene, cam, vcam, books, floor, shF, shW, rt, ray, sun, pageTex, HU = 1.47, HX = 300, stageW = 1, cyy = .405;
  var els = [], cache = new Map(), pend = 0, s = 0, t_ = 0, act = -2, hov = -1, tx = 0, ty = 0, mx = -999, my = -999, raf = 0, last = 0, drag = null, moved = false, opening = null, starters = null;
  function dim3(it) { var b = it.type === 'book', h = b ? .88 + ((it.title.length * 7) % 13) / 100 : { article: .9, thesis: .97, note: .8, slide: .72 }[it.type]; return { h: h, cw: h * vw(it) / 450, t: b ? .085 + Math.min(it.pages || 260, 700) / 5000 : it.type === 'thesis' ? .115 : .085 }; }

  async function start3d() {
    if (glState !== 'new') return; glState = 'loading';
    try {
      TH = await import(new URL('vendor/three/0.170.0/three.module.min.js', document.baseURI).href);
      await Promise.all(['600 20px "' + SF + '"', '500 20px "' + SF + '"', '600 20px "' + UF + '"', '800 20px "' + UF + '"'].map(function (f) { return document.fonts.load(f); })).catch(function () { /* system fonts are used */ });
      init3d(); glState = 'on';
    } catch (e) { glState = 'off'; gl = null; }
    if (page && page.isConnected) { controls(); refresh(false); if (front) { var f = front; front = null; showItem(f.key, f.ck); } }
  }
  function init3d() {
    var probe = document.createElement('canvas'); if (!probe.getContext('webgl2')) throw new Error('no webgl');
    gl = new TH.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    gl.shadowMap.enabled = true; gl.shadowMap.type = TH.PCFShadowMap; gl.shadowMap.autoUpdate = false; gl.setClearColor(0, 0);
    gl.domElement.setAttribute('aria-hidden', 'true');
    gl.domElement.addEventListener('webglcontextlost', function (e) { e.preventDefault(); glState = 'off'; gl = null; books = null; cache.clear(); controls(); refresh(true); });
    scene = new TH.Scene(); cam = new TH.PerspectiveCamera(17, 1, .5, 40); vcam = cam.clone(); books = new TH.Group(); scene.add(books); ray = new TH.Raycaster();
    var es = new TH.Scene(); es.background = new TH.Color('#55657f');
    [['#fff', 7, 5, 2.2, -4, 5, 5], ['#d8ecff', 4, 2, 6, 6, 2, 3], ['#fff', 3, 8, 1, 0, 7, -2]].forEach(function (p) { var m = new TH.Mesh(new TH.PlaneGeometry(p[2], p[3]), new TH.MeshBasicMaterial({ color: new TH.Color(p[0]).multiplyScalar(p[1]), side: 2 })); m.position.set(p[4], p[5], p[6]); m.lookAt(0, 0, 0); es.add(m); });
    var pm = new TH.PMREMGenerator(gl); scene.environment = pm.fromScene(es, .03).texture; scene.environmentIntensity = .55; pm.dispose();
    scene.add(new TH.HemisphereLight('#fff', '#c9d6ea', .9)); sun = new TH.DirectionalLight('#fffaf0', 2.3); sun.position.set(-1.9, 3.1, 4.2); sun.castShadow = true;
    var small = innerWidth < 701; sun.shadow.mapSize.set(small ? 1024 : 2048, 1024); sun.shadow.radius = 9; sun.shadow.bias = -.0006; sun.shadow.normalBias = .012; scene.add(sun, sun.target);
    // The mirror: the books seen from below the floor, blurred more the further they are from it.
    rt = new TH.WebGLRenderTarget(4, 4, { type: TH.HalfFloatType, samples: 2 });
    floor = new TH.Mesh(new TH.PlaneGeometry(40, 4.4), new TH.ShaderMaterial({
      uniforms: { t: { value: rt.texture }, res: { value: new TH.Vector2() }, c: { value: new TH.Color() }, w: { value: new TH.Color() }, k: { value: .5 } },
      vertexShader: 'varying vec3 p;void main(){vec4 q=modelMatrix*vec4(position,1.);p=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
      fragmentShader: 'uniform sampler2D t;uniform vec2 res;uniform vec3 c,w;uniform float k;varying vec3 p;void main(){vec2 u=gl_FragCoord.xy/res;u.y=1.-u.y;float d=clamp(p.z/1.9,0.,1.);float b=.0008+.0075*d;vec4 s=vec4(0.);float n=0.;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec2 o=vec2(float(i),float(j));float g=exp(-dot(o,o)/4.);s+=g*texture2D(t,u+o*b*.75*vec2(res.y/res.x,1.));n+=g;}s/=n;vec3 f=mix(w,c,smoothstep(-.95,.15,p.z));float a=k*pow(1.-d,1.25);gl_FragColor=vec4(f*(1.-s.a*a)+s.rgb*a,1.);\n#include <colorspace_fragment>\n}'
    }));
    floor.rotation.x = -Math.PI / 2; floor.position.z = 1.2; scene.add(floor);
    shF = new TH.Mesh(new TH.PlaneGeometry(40, 4.4), new TH.ShadowMaterial({ color: '#04102e' })); shF.rotation.x = -Math.PI / 2; shF.position.set(0, .002, 1.2); shF.receiveShadow = true; scene.add(shF);
    shW = new TH.Mesh(new TH.PlaneGeometry(40, 4), new TH.ShadowMaterial({ color: '#04102e' })); shW.position.set(0, 2, -.95); shW.receiveShadow = true; scene.add(shW);
    pageTex = ctex(128, 32, function (g) { g.fillStyle = '#F4EEDF'; g.fillRect(0, 0, 128, 32); for (var i = 0; i < 128; i += 2) { g.fillStyle = 'rgba(110,92,60,' + (.1 + ((i * 37) % 11) / 34) + ')'; g.fillRect(i, 0, 1, 32); } });
    theme3d();
    new MutationObserver(theme3d).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  function theme3d() { if (!gl) return; var d = dark(); floor.material.uniforms.c.value.set(d ? '#14295C' : '#D3E6F5'); floor.material.uniforms.w.value.set(d ? '#0A1630' : '#FFFFFF'); floor.material.uniforms.k.value = d ? .62 : .6; shF.material.opacity = d ? .5 : .26; shW.material.opacity = d ? .3 : .07; wake(); }
  function ctex(w, h, f) { var c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); var t = new TH.CanvasTexture(c); t.colorSpace = TH.SRGBColorSpace; t.anisotropy = 8; return t; }
  function reveal() { if (gl && pend <= 0) gl.domElement.style.clipPath = 'inset(0)'; }
  function unesc(x) { var d = document.createElement('textarea'); d.innerHTML = x; return d.value; }
  function coverTex(it) {
    var w = vw(it), k = 1.8, words = [], rest = art(it, false).replace(/<text ([^>]*)>([\s\S]*?)<\/text>/g, function (_, a, x) { var o = {}; a.replace(/([\w-]+)="([^"]*)"/g, function (_, n, v) { o[n] = v; }); words.push([o, unesc(x)]); return ''; });
    var t = ctex(Math.round(w * k), Math.round(450 * k), function (g) { g.fillStyle = it.type === 'book' ? pal(it)[0] : '#fff'; g.fillRect(0, 0, 9999, 9999); }), g = t.image.getContext('2d'), im = new Image(), pic = covers[it.key];
    function finish() { t.needsUpdate = true; pend--; reveal(); wake(); }
    pend++;
    im.onerror = finish;
    im.onload = function () {
      g.setTransform(k, 0, 0, k, 0, 0);
      if (pic) { var m = isImg(it) ? 14 : 0, W = w - 2 * m, Hh = 450 - 2 * m, r = Math.max(W / im.width, Hh / im.height); g.fillStyle = '#fff'; g.fillRect(0, 0, w, 450); g.save(); g.beginPath(); g.rect(m, m, W, Hh); g.clip(); g.drawImage(im, m + (W - im.width * r) / 2, m + (Hh - im.height * r) / 2, im.width * r, im.height * r); g.restore(); finish(); return; }
      g.drawImage(im, 0, 0, w, 450);
      words.forEach(function (x) { var o = x[0]; g.font = o['font-weight'] + ' ' + o['font-size'] + 'px ' + o['font-family']; g.fillStyle = o.fill; g.textAlign = o['text-anchor'] === 'middle' ? 'center' : 'left'; if ('letterSpacing' in g) g.letterSpacing = (o['letter-spacing'] || 0) + 'px'; g.fillText(x[1], +o.x, +o.y); });
      finish();
    };
    im.src = pic || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + w * k + '" height="' + 450 * k + '" viewBox="0 0 ' + w + ' 450">' + rest + '</svg>');
    return t;
  }
  function look(it) { var c = tone(it), p; if (it.type === 'book') { p = pal(it); return [p[0], p[1], p[2]]; } return it.type === 'thesis' ? [DEEP[(it.n || 0) % DEEP.length], '#E6C36A', '#E6C36A'] : it.type === 'note' ? [c, '#fff', '#fff'] : it.type === 'article' ? [pal(it)[0], pal(it)[1], pal(it)[3]] : ['#E6EDF4', '#14243B', c]; }
  function spineTex(it, d) {
    var L = look(it), h = 820, bk = it.type === 'book', th = it.type === 'thesis', w = Math.max(64, Math.round(h * d.t / d.h * (bk ? 1.22 : 1)));
    return ctex(w, h, function (g) {
      g.fillStyle = L[0]; g.fillRect(0, 0, w, h); g.fillStyle = L[2];
      if (bk || th) [34, 46, h - 92, h - 80].forEach(function (y) { g.fillRect(0, y, w, y === 34 || y === h - 80 ? 4 : th ? 2 : 7); });
      if (it.type === 'article') g.fillRect(0, 0, w, 58); if (it.type === 'slide') { g.beginPath(); g.arc(w / 2, h - 46, 13, 0, 7); g.fill(); }
      var fam = '"' + (bk || th ? SF : UF) + '"', top = bk || th ? 74 : it.type === 'article' ? 78 : 34, room = h - (bk || th ? 190 : 130), fs = Math.min(w * (bk ? .4 : .46), 58), rows = [it.title];
      function F(x) { g.font = '600 ' + x + 'px ' + fam; } function W(x) { return g.measureText(x).width; }
      F(fs);
      if (W(it.title) > room) {
        var one = fs * room / W(it.title), ws = it.title.split(' '), best = null;
        for (var i = 1; i < ws.length; i++) { var p = [ws.slice(0, i).join(' '), ws.slice(i).join(' ')], m = Math.max(W(p[0]), W(p[1])); if (!best || m < best.m) best = { p: p, m: m }; }
        var two = best ? Math.min(w * .3, fs * room / best.m) : 0; if (two > one || (one < w * .27 && two > one * .9)) { rows = best.p; fs = two; } else fs = one;
      }
      fs = Math.max(fs, 17); F(fs); g.save(); g.translate(w / 2, top); g.rotate(Math.PI / 2); g.fillStyle = L[1]; g.textBaseline = 'middle';
      rows.forEach(function (r, i) { if (W(r) > room) { while (r.length > 3 && W(r + '…') > room) r = r.slice(0, -1); r = r.trim() + '…'; } g.fillText(r, 0, (i - (rows.length - 1) / 2) * fs * 1.08); }); g.restore();
    });
  }
  function make(it, d) {
    var g = new TH.Group(), L = look(it), a = L[0], h = d.h, t = d.t, cw = d.cw, hard = it.type === 'book' || it.type === 'thesis', i;
    function std(o) { return new TH.MeshStandardMaterial(Object.assign({ roughness: .5 }, o)); }
    function add(p, geo, mat, x, y, z) { var m = new TH.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = m.receiveShadow = true; p.add(m); return m; }
    function box(x, y, z) { return new TH.BoxGeometry(x, y, z); }
    var front = std({ map: coverTex(it), roughness: hard ? .38 : .72 }), spine = std({ map: spineTex(it, d), roughness: hard ? .42 : .72 }), edge = std({ color: a }), paper = std({ color: '#F7F2E6', roughness: .95 });
    var pg = it.pages && it.at >= it.pages ? std({ color: '#E0A92E', metalness: .25, roughness: .35 }) : std({ map: pageTex, roughness: .95 });
    if (hard) {
      var bt = .011, oh = .016, bu = it.type === 'book' ? Math.min(.05, t * .3) : .004, N = 14, V = [], U = [], X = [];
      var tp = std({ roughness: .95, map: ctex(300, 440, function (c) { c.fillStyle = '#FAF6EC'; c.fillRect(0, 0, 300, 440); c.fillStyle = '#2A3346'; c.font = '600 25px "' + SF + '"'; c.textAlign = 'center'; cut(wrap(it.title, 17), 5).forEach(function (l, i) { c.fillText(l, 150, 130 + i * 30); }); c.fillStyle = '#7C8496'; c.font = '600 14px "' + UF + '"'; c.fillText(String(it.by || it.course || '').slice(0, 34), 150, 310); }) });
      add(g, box(t - 2 * bt, h - 2 * oh, cw - oh), [tp, paper, pg, pg, pg, pg], 0, 0, oh / 2); add(g, box(bt, h, cw), edge, -t / 2 + bt / 2);
      var pv = new TH.Group(); pv.position.set(t / 2 - bt / 2, 0, cw / 2); g.add(pv); add(pv, box(bt, h, cw), [front, std({ color: it.type === 'thesis' ? '#E9E4D6' : L[1] }), edge, edge, edge, edge], 0, 0, -cw / 2); g.userData.pv = pv;
      for (i = 0; i <= N; i++) { var an = -Math.PI / 2 + Math.PI * i / N, x = Math.sin(an) * t / 2, z = Math.pow(Math.max(0, Math.cos(an)), .8) * bu; V.push(x, -h / 2, z, x, h / 2, z); U.push(i / N, 0, i / N, 1); if (i < N) { var k = i * 2; X.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
      var sg = new TH.BufferGeometry(); sg.setAttribute('position', new TH.Float32BufferAttribute(V, 3)); sg.setAttribute('uv', new TH.Float32BufferAttribute(U, 2)); sg.setIndex(X); sg.computeVertexNormals(); add(g, sg, spine, 0, 0, cw / 2);
      var sh = new TH.Shape(); sh.moveTo(-t / 2, 0); for (i = 0; i <= N; i++) sh.lineTo(V[i * 6], -V[i * 6 + 2]); var cap = add(g, new TH.ShapeGeometry(sh), std({ color: a, side: 2 }), 0, h / 2, cw / 2); cap.rotation.x = -Math.PI / 2;
    } else {
      var sl = it.type === 'slide'; add(g, box(t, h, cw), [front, paper, sl ? edge : pg, pg, spine, sl ? edge : pg]); var me = std({ color: '#C9D0DA', metalness: .35, roughness: .3 });
      if (it.type === 'article') [-1, 1].forEach(function (n) { add(g, box(.006, .05, .007), me, t / 2 + .002, n * h * .27, cw / 2 - .022); });
      if (it.type === 'note') { var tg = new TH.TorusGeometry(t / 2 + .012, .0042, 8, 22); for (i = 0; i < 10; i++) add(g, tg, me, 0, h / 2 - .022, cw * (.43 - i * .0955)); }
    }
    if (it.pages && it.at && it.at < it.pages) add(g, box(.004, .07, .045), std({ color: '#E23D3D', roughness: .6 }), t * .5 - t * (it.at / it.pages), h / 2 + .005, -cw * .22);
    g.rotation.order = 'ZXY'; g.traverse(function (m) { m.userData.g = g; }); return g;
  }
  function keyFor(it) { return [it.type, it.n, it.course, it.ck && tone(it), it.pages, it.at >= it.pages ? 'x' : it.at, it.title, it.body && it.body.slice(0, 300), covers[it.key] ? 1 : 0].join('|'); }
  function drop(id) { var c = cache.get(id); if (!c) return; if (books) books.remove(c.g); c.g.traverse(function (m) { if (!m.isMesh) return; m.geometry.dispose(); [].concat(m.material).forEach(function (x) { if (x.map && x.map !== pageTex) x.map.dispose(); x.dispose(); }); }); cache.delete(id); els.forEach(function (b) { if (b.it.key === id) b.g = null; }); }
  function mesh(b) { var c = cache.get(b.it.key); if (c && c.key !== b.key) { drop(b.it.key); c = null; } if (!c) { c = { g: make(b.it, b.d), key: b.key }; cache.set(b.it.key, c); } b.g = c.g; books.add(b.g); wantCover(b.it); }

  function build(keep) {
    var before = els[Math.round(s)] && els[Math.round(s)].it.key; cur = arrange(all.filter(function (i) { return tab && onTab(i, tab) && inCourse(i); }));
    groups = []; cur.forEach(function (it, i) { var k = groupOf(it)[1]; if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k: k, i: i, n: 0 }); groups[groups.length - 1].n++; });
    $('rail').innerHTML = groups.map(function (g, i) { return '<button type="button" data-g="' + i + '" aria-pressed="false">' + E(g.k) + '<em>' + g.n + '</em></button>'; }).join(''); $('rail').hidden = groups.length < 2;
    if (!gl) return;
    books.clear(); els = cur.map(function (it) { return { it: it, d: dim3(it), key: keyFor(it), g: null, lift: 0, pk: 0 }; }); starter(!all.length);
    var L = els.length, at = keep && before ? cur.findIndex(function (i) { return i.key === before; }) : -1;
    if (at >= 0) { var off = t_ - s; s = at; t_ = Math.abs(off) < .01 ? at : cl(at + Math.round(off), 0, L - 1); }
    else if (!keep) { t_ = cur.reduce(function (b, it, i) { return it.pages && it.at && it.at < it.pages && (b < 0 || String((it.row.library || {}).opened || '') > String((cur[b].row.library || {}).opened || '')) ? i : b; }, -1); if (t_ < 0) t_ = Math.max(0, Math.min(L - 1, L >> 1)); s = t_; }
    t_ = cl(Math.round(t_), 0, Math.max(0, L - 1)); s = cl(s, 0, Math.max(0, L - 1)); act = -2; hov = -1;
    els.forEach(function (b, i) { if (Math.abs(i - s) < 10) mesh(b); }); setTimeout(reveal, 2500); wake();
  }
  function size() {
    var wall = $('wall'); if (!gl || !wall || !wall.clientWidth) return;
    var w = wall.clientWidth, first = !all.length, phone = w < 600;
    HU = first && phone ? .98 : 1.47; cyy = first && phone ? .27 : .405;
    var under = 9 + ($('rail').hidden ? 0 : 47) + (first ? 190 : 92) + 14, room = innerHeight - (wall.getBoundingClientRect().top + scrollY) - under;
    HX = phone ? Math.min(w * .76, 310) : cl(Math.min(w * .315, room / HU), 225, 460);
    var ch = Math.round(HX * HU); wall.style.height = ch + 'px'; stageW = w / HX; gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); gl.setSize(w, ch, false);
    var p = gl.getPixelRatio(); rt.setSize(Math.max(1, w * p * .6 | 0), Math.max(1, ch * p * .6 | 0)); floor.material.uniforms.res.value.set(w * p, ch * p); cam.aspect = vcam.aspect = w / ch; cam.updateProjectionMatrix(); vcam.updateProjectionMatrix();
    var c = sun.shadow.camera, hw = Math.min(stageW / 2 + 1, 4); c.left = -hw; c.right = hw; c.top = 2; c.bottom = -1.6; c.near = .5; c.far = 12; c.updateProjectionMatrix(); wake();
  }
  // First visit: an article, a book and a notepad to start from.
  function starter(on) {
    if (starters) { scene.remove(starters); starters = null; } if (!on) return;
    starters = new TH.Group();
    [{ key: '@a', type: 'article', title: T('st-article', 'Add an article or a paper') }, { key: '@b', type: 'book', title: T('st-book', 'Add your first book') }, { key: '@n', type: 'note', kind: 'note', title: T('st-note', 'Write a note'), body: T('st-body', 'Three key points from today.\nOne question you still have.\nWhat to read before next week.') }].forEach(function (x, i) {
      var it = Object.assign({ kind: 'file', mime: 'application/pdf', course: '', ck: '', pages: 0, at: 0, row: {} }, x), d = dim3(it), c = cache.get(x.key); if (!c) { c = { g: make(it, d), key: '' }; cache.set(x.key, c); }
      c.g.userData.st = i; c.g.userData.kind = x.type; c.g.userData.d = d; c.g.userData.l = 0; c.g.visible = true; starters.add(c.g);
    }); scene.add(starters);
  }
  function ss(x) { return x * x * (3 - 2 * x); }
  function aim(x, y) { var r = gl.domElement.getBoundingClientRect(); ray.setFromCamera(new TH.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), cam); }
  function pick(x, y) { aim(x, y); var h = ray.intersectObjects(books.children, true)[0]; return h ? els.findIndex(function (b) { return b.g === h.object.userData.g; }) : -1; }
  function pickStart(x, y) { aim(x, y); var h = ray.intersectObjects(starters.children, true)[0]; return h ? h.object.userData.g.userData : null; }
  function rectOf(b) {
    var r = gl.domElement.getBoundingClientRect(), o = { left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 };
    [-1, 1].forEach(function (i) { [-1, 1].forEach(function (j) { var v = b.g.localToWorld(new TH.Vector3(b.d.t / 2, i * b.d.h / 2, j * b.d.cw / 2)).project(cam), x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height; o.left = Math.min(o.left, x); o.right = Math.max(o.right, x); o.top = Math.min(o.top, y); o.bottom = Math.max(o.bottom, y); }); });
    o.width = o.right - o.left; o.height = o.bottom - o.top; return o;
  }
  function wake() { if (!raf && gl) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0; if (!gl || !page || !page.isConnected || view !== 'shelf' || q || document.hidden) return;
    var dt = Math.min(.05, (now - last) / 1e3 || .016), L = els.length, busy = false; last = now; function ease(k) { return RM ? 1 : 1 - Math.exp(-k * dt); }
    if (Math.abs(t_ - s) > 16) s = t_ - Math.sign(t_ - s) * 16;
    s += (t_ - s) * ease(drag && moved ? 18 : 5.2); if (Math.abs(t_ - s) < 1e-3) s = t_; else busy = true;
    var ai = cl(Math.round(s), 0, L - 1), ac = els[ai], inside = mx > -900 && !open && FINE;
    hov = inside && L ? pick(mx, my) : -1;
    var on = hov >= 0 && hov === ai && ac && ac.g && !(drag && moved) && Math.abs(t_ - s) < .3, r = on ? rectOf(ac) : null;
    var gx = r ? cl((mx - r.left) / r.width * 2 - 1, -1, 1) * 10 : 0, gy = r ? cl((my - r.top) / r.height * 2 - 1, -1, 1) * 6 : 0; tx += (gx - tx) * ease(7); ty += (gy - ty) * ease(7); if (Math.abs(gx - tx) + Math.abs(gy - ty) > .02) busy = true;
    if (L) $('wall').style.cursor = hov >= 0 ? 'pointer' : '';
    var x = 0; els.forEach(function (b, i) { b.o = ss(Math.max(0, 1 - Math.abs(i - s))); var full = b.d.cw * 1.1 + b.d.t * .6 + .27; b.w = b.d.t + (full - b.d.t) * b.o + .022; if (i && groups.some(function (g) { return g.i === i; })) x += .1; b.x = x + b.w / 2; x += b.w; });
    var f = Math.floor(s), A = els[f] ? els[f].x : 0, n = els[Math.min(f + 1, L - 1)], c0 = A + ((n ? n.x : A) - A) * ss(s - f), D2R = Math.PI / 180;
    els.forEach(function (b, i) {
      var X = b.x - c0 + b.o * .035, o = b.o, to = hov === i && i !== ai ? 1 : 0; b.lift += (to - b.lift) * ease(12); if (Math.abs(to - b.lift) > .01) busy = true;
      var pk = open && b.it.key === opening ? 2.2 : 0; b.pk += (pk - b.pk) * ease(5); if (Math.abs(pk - b.pk) > .01) busy = true;
      if (Math.abs(X) > stageW / 2 + .5) { if (b.g) { books.remove(b.g); b.g = null; if (cache.size > 90) drop(b.it.key); } return; }
      if (!b.g) mesh(b);
      b.g.position.set(X, b.d.h / 2 + o * .06 + b.lift * .05, -b.d.cw / 2 * (1 - o) + o * .3 + b.lift * .05); b.g.rotation.set(ty * o * D2R, (-77 + tx) * o * D2R, 4.5 * o * D2R); if (b.g.userData.pv) b.g.userData.pv.rotation.y = -b.pk * o;
    });
    if (starters) {
      var k = Math.min(1, stageW / 2.35), hit = inside ? pickStart(mx, my) : null; starters.scale.setScalar(k); $('wall').style.cursor = hit ? 'pointer' : 'default';
      starters.children.forEach(function (g, i) { var u = g.userData, to = hit === u ? 1 : 0; u.l += (to - u.l) * ease(10); if (Math.abs(to - u.l) > .01) busy = true; g.position.set((i - 1) * .79, u.d.h / 2 + .012 + u.l * .05, (i === 1 ? .22 : -.02) + u.l * .1); g.rotation.set(0, (-90 + [20, 12, -14][i] * (1 - u.l * .5)) * D2R, 0); });
    }
    var D = HU / 2 / Math.tan(8.5 * D2R), el = .17; cam.position.set(0, cyy + D * Math.sin(el), D * Math.cos(el)); cam.lookAt(0, cyy, 0); vcam.position.set(0, -cam.position.y, cam.position.z); vcam.lookAt(0, -cyy, 0); gl.shadowMap.needsUpdate = true;
    floor.visible = shF.visible = shW.visible = false; gl.setRenderTarget(rt); gl.clear(); gl.render(scene, vcam); gl.setRenderTarget(null); floor.visible = shF.visible = shW.visible = true; gl.render(scene, cam);
    var a = L ? ai : -1;
    if (a !== act) {
      caption(els[a] && els[a].it, Math.sign(t_ - s) || 1, act < 0); act = a; var gi = -1; groups.forEach(function (g, i) { if (g.i <= a) gi = i; }); var rl = $('rail');
      rl.querySelectorAll('button').forEach(function (b, i) { b.setAttribute('aria-pressed', i === gi); if (i === gi) rl.scrollTo({ left: b.offsetLeft - rl.clientWidth / 2 + b.offsetWidth / 2, behavior: RM ? 'auto' : 'smooth' }); });
    }
    $('pv').disabled = t_ <= 0; $('nx').disabled = t_ >= L - 1; if (busy || drag) wake();
  }
  function caption(it, dir, first) {
    var none = !all.length, n = it ? it.due.length : 0, v = it ? [it.title, meta(it) + '. ' + progress(it) + (n ? '. ' + (n === 1 ? T('q1', '1 question to practise') : T('qn', '{{n}} questions to practise', { n: n })) : ''), ''] : none ? [T('start', 'Start your library'), T('start-2', 'Pick one to begin, or search for a source.'), T('start-3', 'Only you can see what you add.')]
      : tab === 'exam' ? [T('exam-none', 'Nothing here for this exam yet'), T('exam-none2', 'Add files or sources to {{c}} and they appear here.', { c: exam ? exam.label : '' }), ''] : [T('empty', 'This shelf is empty'), T('empty-2', 'Add a file, or choose another course.'), ''];
    $('op').hidden = !it; $('em').hidden = !none; $('pv').hidden = $('nx').hidden = !it;
    ['c1', 'c2', 'c3'].forEach(function (id, i) {
      var m = $(id), e = document.createElement('span'); e.textContent = v[i]; m.hidden = !v[i];
      if (RM || first) { m.replaceChildren(e); return; }
      Array.from(m.children).forEach(function (o) { if (o.slOut) return; o.slOut = 1; o.animate([{ transform: getComputedStyle(o).transform }, { transform: 'translateY(' + (-dir * 105) + '%)' }], { duration: 650, easing: EASE, fill: 'both' }).onfinish = function () { o.remove(); }; });
      m.append(e); e.animate([{ transform: 'translateY(' + dir * 105 + '%)' }, { transform: 'none' }], { duration: 650, easing: EASE, fill: 'both' });
    });
  }
  function go(d) { t_ = cl(Math.round(t_) + d, 0, Math.max(0, els.length - 1)); wake(); }
  function showItem(key, ck) { // put this item in front on its shelf (only this course's items, when ck is given)
    var it = byKey(key); if (!it) return; q = ''; if ($('q')) $('q').value = ''; course = ck || ''; tab = it.type; if (gl && !ck) view = 'shelf'; refresh(false);
    var i = cur.findIndex(function (x) { return x.key === key; }); if (i >= 0) { s = t_ = i; act = -2; els.forEach(function (b, n) { if (gl && Math.abs(n - s) < 10 && !b.g) mesh(b); }); wake(); }
  }

  /* ---------------------------------------------------------------- list and search */
  function thumb(it) { wantCover(it); return '<span class="th">' + (covers[it.key] ? '<img alt="" src="' + E(covers[it.key]) + '">' : svg(it)) + '</span>'; }
  function list() {
    var snip = {}, rows;
    if (q) {
      var lower = q.toLowerCase(), found = all.filter(function (i) { return (i.title + ' ' + i.course + ' ' + (i.by || '')).toLowerCase().indexOf(lower) !== -1; }).map(function (i) { return i.key; });
      api.lib.search(q).forEach(function (h) { var it = byKey(h.key) || all.filter(function (x) { return x.file && 'file:' + x.file.id === h.key; })[0]; if (!it) return; snip[it.key] = h.snippet; if (found.indexOf(it.key) === -1) found.push(it.key); });
      rows = found.map(byKey).filter(inCourse);
    } else rows = arrange(all.filter(function (i) { return tab && onTab(i, tab) && inCourse(i); }));
    $('list').innerHTML = rows.length ? '<div class="sl-list">' + rows.slice(0, shown).map(function (i, k) {
      var g = groupOf(i)[1], head = !q && (!k || groupOf(rows[k - 1])[1] !== g) ? '<h2>' + E(g) + '</h2>' : '';
      return head + '<div class="sl-row">' + thumb(i) + '<div><b>' + E(i.title) + '</b><small><i class="sl-dot" style="background:' + (i.ck ? tone(i) : '#8A99B5') + '"></i>' + E(i.course || T('nocourse', 'No course')) + ', ' + E(oneName(i)) + '. ' + E(progress(i)) + '</small>' + (snip[i.key] ? '<p>' + E(snip[i.key]) + '</p>' : '') + '</div>' +
        '<div>' + (i.pages ? '<div class="sl-pb' + (i.at >= i.pages ? ' fin' : '') + '"><i style="width:' + i.at / i.pages * 100 + '%"></i></div>' : '') + '</div><button type="button" class="sl-btn" data-open="' + E(i.key) + '" aria-label="' + E(T('open-x', 'Open {{t}}', { t: i.title })) + '">' + E(T('open', 'Open')) + '</button></div>';
    }).join('') + '</div>' + (rows.length > shown ? '<button type="button" class="sl-btn" data-more style="margin:14px auto;display:flex">' + E(T('more', 'Show {{n}} more', { n: Math.min(60, rows.length - shown) })) + '</button>' : '')
      : '<div class="sl-empty"><b>' + E(q ? T('nomatch', 'Nothing matches that search') : all.length ? T('empty', 'This shelf is empty') : T('start', 'Start your library')) + '</b>' + E(q ? T('nomatch2', 'Try a shorter word, or search all courses.') : T('empty-3', 'Add a PDF, a photo or a note and it will appear here.')) + (q ? '' : '<div class="sl-ac"><button type="button" class="sl-btn pri" data-new="file">' + E(T('add', 'Add a file')) + '</button><button type="button" class="sl-btn" data-new="note">' + E(T('st-note', 'Write a note')) + '</button><a class="sl-btn" href="#/sources">' + E(T('find', 'Find sources')) + '</a></div>') + '</div>';
  }

  /* ---------------------------------------------------------------- the page */
  function courseOpts(v, every) { return (every ? '<option value="">' + E(T('allcourses', 'All courses')) + '</option>' : '<option value="">' + E(T('nocourse', 'No course')) + '</option>') + S.courses.list.map(function (c) { var val = every ? c.key : c.label; return '<option value="' + E(val) + '"' + (val === v ? ' selected' : '') + '>' + E(c.label) + '</option>'; }).join('') + (every ? '<option value="-"' + (v === '-' ? ' selected' : '') + '>' + E(T('nocourse', 'No course')) + '</option>' : ''); }
  function arrow(d) { return '<svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="' + (d < 0 ? 'M6 1 1 6l5 5M1 6h16' : 'm12 1 5 5-5 5M17 6H1') + '"/></svg>'; }
  function create() {
    var st = document.createElement('style'); st.textContent = STYLE; document.head.appendChild(st);
    page = document.createElement('div'); page.className = 'sl';
    page.innerHTML = '<h1 class="sr">' + E(T('h', 'My library')) + '</h1><div class="sl-top"><label class="sl-find"><span class="sr">' + E(T('search', 'Search your library')) + '</span>' + api.ic('search', 17) + '<input id="sl-q" type="search" maxlength="200" placeholder="' + E(T('search', 'Search your library')) + '" autocomplete="off"></label>' +
      '<a class="sl-btn" id="sl-fnd" href="#/sources">' + E(T('find', 'Find sources')) + '</a><button type="button" class="sl-btn" id="sl-note" data-new="note">' + E(T('st-note', 'Write a note')) + '</button><button type="button" class="sl-btn pri" id="sl-add" data-new="file">' + E(T('add', 'Add a file')) + '</button></div>' +
      '<div class="sl-bar2"><nav class="sl-tabs" aria-label="' + E(T('shelves', 'Shelves')) + '"><div class="sl-tabin" id="sl-tabs"><i></i></div></nav><div class="sl-tools"><select id="sl-course" aria-label="' + E(T('course', 'Course')) + '"></select><select id="sl-grp" aria-label="' + E(T('arrange', 'Arrange by')) + '">' +
      [['course', T('by-course', 'By course')], ['term', T('by-term', 'By semester')], ['state', T('by-state', 'By progress')], ['az', T('by-az', 'A to Z')]].map(function (x) { return '<option value="' + x[0] + '">' + E(x[1]) + '</option>'; }).join('') + '</select>' +
      '<div class="sl-seg" role="group" aria-label="' + E(T('view', 'View')) + '" id="sl-view"><button type="button" data-v="shelf">' + E(T('shelf', 'Shelf')) + '</button><button type="button" data-v="list">' + E(T('list', 'List')) + '</button></div></div></div>' +
      '<section id="sl-shelf" aria-label="' + E(T('shelf', 'Shelf')) + '"><div class="sl-stage"><div class="sl-wall" id="sl-wall" dir="ltr"></div><div class="sl-ledge"></div><div class="sl-rail" id="sl-rail" role="group" aria-label="' + E(T('jump', 'Jump to')) + '"></div>' +
      '<div class="sl-cap"><button type="button" class="sl-ar" id="sl-pv" aria-label="' + E(T('prev', 'Previous')) + '">' + arrow(-1) + '</button><button type="button" class="sl-ar" id="sl-nx" aria-label="' + E(T('next', 'Next')) + '">' + arrow(1) + '</button><div aria-live="polite" style="width:100%;display:grid;gap:5px"><div class="sl-ln sl-c1" id="sl-c1"></div><div class="sl-ln sl-c2" id="sl-c2"></div><div class="sl-ln sl-c3" id="sl-c3"></div></div>' +
      '<button type="button" class="sl-btn" id="sl-op">' + E(T('open', 'Open')) + '</button><div id="sl-em" hidden><button type="button" class="sl-btn" data-new="file">' + E(T('add', 'Add a file')) + '</button><a class="sl-btn gho" href="#/sources">' + E(T('find', 'Find sources')) + '</a></div></div></div></section>' +
      '<section id="sl-list" aria-label="' + E(T('list', 'List')) + '" hidden></section>';
    page.addEventListener('click', onClick); page.addEventListener('change', onChange); page.addEventListener('focusin', function (e) { focusKept = e.target; }); page.addEventListener('focusout', function () { if (page.isConnected) setTimeout(function () { if (page.isConnected && !page.contains(document.activeElement)) focusKept = null; }, 0); });
    page.addEventListener('input', function (e) { if (e.target.id === 'sl-q') { q = e.target.value.trim(); shown = 60; clearTimeout(qt); qt = setTimeout(function () { refresh(true); }, 160); } });
    page.addEventListener('dragover', function (e) { e.preventDefault(); }); page.addEventListener('drop', function (e) { e.preventDefault(); var f = e.dataTransfer && e.dataTransfer.files[0]; if (f) addDialog('', f); });
  }
  var qt, focusKept = null, lastW = 0;
  function stageEvents() {
    var wall = $('wall'); if (wall.slOn) return; wall.slOn = 1;
    addEventListener('pointermove', function (e) { if (!page.isConnected || open) return; var inW = wall.contains(e.target); mx = inW || drag ? e.clientX : -999; my = inW || drag ? e.clientY : -999; if (drag) { var dx = e.clientX - drag.x; if (Math.abs(dx) > 5) moved = true; if (moved) { t_ = cl(drag.t - dx / (HX * .2), -.3, els.length - .7); wall.classList.add('drag'); } } if (inW || drag) wake(); });
    wall.addEventListener('pointerleave', function () { if (!drag) { mx = my = -999; wake(); } });
    wall.addEventListener('pointerdown', function (e) { if (e.button) return; moved = false; drag = { x: e.clientX, t: t_ }; });
    function up() { if (!drag) return; drag = null; t_ = cl(Math.round(t_), 0, Math.max(0, els.length - 1)); wall.classList.remove('drag'); wake(); } addEventListener('pointerup', up); addEventListener('pointercancel', up);
    wall.addEventListener('click', function (e) { if (moved || !gl) return; if (starters) { var h = pickStart(e.clientX, e.clientY); if (h) { if (h.kind === 'note') newNote(); else addDialog(h.kind); } return; } var b = pick(e.clientX, e.clientY); if (b < 0) return; if (b === act && Math.abs(b - s) < .5) $('op').click(); else { t_ = b; wake(); } });
    var wt; wall.addEventListener('wheel', function (e) { if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); t_ = cl(t_ + e.deltaX / (HX * .4), 0, Math.max(0, els.length - 1)); wake(); clearTimeout(wt); wt = setTimeout(function () { t_ = Math.round(t_); wake(); }, 160); }, { passive: false });
    new ResizeObserver(function () { var w = wall.clientWidth; if (w && w !== lastW) { lastW = w; size(); tabsUI(); if (raf) { cancelAnimationFrame(raf); raf = 0; } frame(performance.now()); } }).observe(wall);
    document.addEventListener('visibilitychange', wake);
  }
  function examLabel() { return exam.days === 0 ? T('exam-0', '{{c}} exam today', { c: exam.label }) : exam.days === 1 ? T('exam-1', '{{c}} exam tomorrow', { c: exam.label }) : T('exam-n', '{{c}} exam in {{n}} days', { c: exam.label, n: exam.days }); }
  function tabsUI() {
    var box = $('tabs'), keys = SHELVES.concat(exam ? ['exam'] : []), sig = keys.join() + (exam ? examLabel() : '');
    if (box.slSig !== sig) { box.slSig = sig; box.querySelectorAll('button').forEach(function (b) { b.remove(); }); box.insertAdjacentHTML('beforeend', keys.map(function (k) { return '<button type="button" data-tab="' + k + '"><span>' + E(k === 'exam' ? examLabel() : shelfName(k)) + '</span><em></em></button>'; }).join('')); }
    var on = null; box.querySelectorAll('button').forEach(function (b) { var k = b.dataset.tab, a = k === tab; b.setAttribute('aria-pressed', a); b.lastChild.textContent = all.filter(function (i) { return onTab(i, k) && (k === 'exam' || inCourse(i)); }).length; if (a) on = b; });
    var i = box.querySelector('i'); if (on && on.offsetWidth) { i.style.width = on.offsetWidth + 'px'; i.style.transform = 'translateX(' + on.offsetLeft + 'px)'; }
  }
  function controls() { if (!page) return; var can = glState !== 'off'; $('view').hidden = !can; if (!can) view = 'list'; $('view').querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === view); }); }
  function refresh(keep) {
    if (!page || !page.isConnected) return;
    if (!keep) shown = 60;
    page.classList.toggle('first', !all.length && glState !== 'off'); $('note').hidden = !all.length && glState !== 'off';
    $('course').innerHTML = courseOpts(course, true); $('grp').value = grp; $('grp').disabled = tab === 'exam';
    controls(); tabsUI(); var l = view === 'list' || !!q; $('shelf').hidden = l; $('list').hidden = !l; build(keep);
    if (l) list(); else { if (gl && gl.domElement.parentNode !== $('wall')) $('wall').appendChild(gl.domElement); stageEvents(); size(); }
  }
  function load() {
    all = gather(); exam = nextExam(S.exams, new Date(), H);
    if (tab === 'exam' && !exam) tab = '';
    if (!tab) { var reading = all.filter(function (i) { return i.pages && i.at && i.at < i.pages; }).sort(function (a, b) { return String((b.row.library || {}).opened || '').localeCompare(String((a.row.library || {}).opened || '')); })[0]; tab = reading ? reading.type : SHELVES.filter(function (k) { return all.some(function (i) { return i.type === k; }); })[0] || 'book'; return false; }
    return true;
  }
  function onClick(e) {
    var b = e.target.closest('button,a'); if (!b) return; var d = b.dataset;
    if (d.tab) { tab = d.tab; q = $('q').value = ''; if (tab === 'exam') course = ''; refresh(false); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    else if (d.v) { view = d.v; q = $('q').value = ''; api.lib.remember('view', view); refresh(true); }
    else if (d.g) { t_ = groups[d.g].i; wake(); }
    else if (d.open) { var it = byKey(d.open); if (it) openItem(it, b.closest('.sl-row').querySelector('.th')); }
    else if ('more' in d) { shown += 60; list(); }
    else if (d.new === 'note') newNote(); else if (d.new) addDialog('');
    else if (b.id === 'sl-pv') go(-1); else if (b.id === 'sl-nx') go(1);
    else if (b.id === 'sl-op') { var x = els[act]; if (x) openItem(x.it, function () { return x.g && x.g.parent ? rectOf(x) : null; }, x); }
  }
  function onChange(e) {
    if (e.target.id === 'sl-course') { course = e.target.value; if (tab === 'exam' && course) tab = 'book'; refresh(false); }
    if (e.target.id === 'sl-grp') { grp = e.target.value; api.lib.remember('grp', grp); refresh(true); }
  }
  document.addEventListener('keydown', function (e) {
    if (root.StudyReader && root.StudyReader.isOpen()) return;
    if (open) { if (document.querySelector('dialog[open]')) return; if (e.key === 'Escape') { e.preventDefault(); back(); } else if (e.key === 'Tab') root.StudyReader.trap(e, sheet); return; }
    if (!page || !page.isConnected || view !== 'shelf' || q || !gl || document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !(page.contains(e.target) || e.target === document.body || e.target.id === 'main')) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
  });

  /* ---------------------------------------------------------------- an opened item. The phone's Back button closes the reader, then the item. */
  function push() { depth++; try { history.pushState({ sl: depth }, ''); } catch (e) { /* Back then leaves the page, as before */ } }
  // A reload while an item is open keeps its history mark; without clearing it, the next Back would land on that mark and close nothing.
  try { if ((history.state || {}).sl) history.replaceState(null, ''); } catch (e) { /* history blocked */ }
  // One step at a time: a double click on Close must not go back twice and leave the library.
  var going = 0;
  function back() { if (going) return; if (!(history.state || {}).sl) return closeTo(depth - 1); going = setTimeout(function () { going = 0; }, 600); history.back(); }
  function closeTo(n) { while (depth > n && depth > 0) { depth--; if (root.StudyReader.isOpen()) root.StudyReader.close(); else if (open) closeItem(); } }
  addEventListener('popstate', function (e) { clearTimeout(going); going = 0; if (!depth) return; var n = (e.state || {}).sl || 0; if (n < depth && !document.querySelector('dialog[open]')) { e.stopImmediatePropagation(); closeTo(n); } });
  function leaveReader() { back(); }

  var BLOBS = [[.32, .37, 0], [.72, .67, 120], [.53, .13, 220], [.19, .84, 300], [.84, .28, 360], [.55, .95, 420], [.48, .52, 180]], qi = 0;
  function clipTo(r) { return 'inset(' + Math.max(0, r.top) + 'px ' + Math.max(0, innerWidth - r.right) + 'px ' + Math.max(0, innerHeight - r.bottom) + 'px ' + Math.max(0, r.left) + 'px round 3px)'; }
  function rectFrom(f) { var r = typeof f === 'function' ? f() : f && f.isConnected && f.getClientRects().length ? f.getBoundingClientRect() : null; return r || { left: innerWidth / 2 - 60, right: innerWidth / 2 + 60, top: innerHeight / 2 - 90, bottom: innerHeight / 2 + 90, width: 120, height: 180 }; }
  function quizHtml(it) {
    if (!it.cards.length) return '<p class="sl-mt">' + E(it.kind === 'note' ? T('noq-note', 'No questions yet. Add lines that start with Q: and A: to this note.') : it.file || it.pages ? T('noq', 'No questions yet. Open the file, select a sentence and choose Make a question.') : T('noq-src', 'No questions yet. Add the PDF to make some from its text.')) + '</p>';
    if (!it.due.length) return '<div class="sl-q"><p>' + E(T('alldone', 'Nothing left to practise today.')) + '</p></div>';
    var c = it.due[qi % it.due.length]; return '<div class="sl-q"><p>' + E(c.front) + '</p><div><button type="button" class="sl-btn" data-a="show">' + E(T('show', 'Show answer')) + '</button><small>' + E(T('left', '{{n}} left', { n: it.due.length })) + '</small></div></div>';
  }
  function detail(it, inked) {
    var w = vw(it), fromHere = all.filter(function (n) { return n.kind === 'note' && n.key !== it.key && (n.row.library || {}).from === it.key; }), same = it.ck ? all.filter(function (n) { return n.kind === 'note' && n.key !== it.key && n.ck === it.ck && fromHere.indexOf(n) === -1 && !(n.row.library || {}).quizFor; }).slice(0, 4) : [];
    function M(h) { return '<div class="sl-m"><div>' + h + '</div></div>'; }
    function links(l) { return l.map(function (n) { return '<button type="button" class="sl-lk" data-it="' + E(n.key) + '">' + E(n.title) + '</button>'; }).join(''); }
    var canRead = it.file && it.file.mime === 'application/pdf', cite = it.kind === 'resource' && !it.link ? it.body.split('\n')[0] : '';
    $('g').innerHTML = '<div class="L">' + M('<span class="sl-ct">' + E(it.course || T('nocourse', 'No course')) + '</span>') + M('<h2 id="sl-dtt">' + E(it.title) + '</h2>') + M('<span class="sl-mt">' + E(oneName(it)) + (it.pages ? ', ' + E(T('pages', '{{n}} pages', { n: it.pages })) : '') + (it.file ? ', ' + E(api.bytes(it.file.size_bytes || 0)) : '') + '</span>') +
      (canRead ? M((it.pages ? '<div class="sl-pb' + (it.at >= it.pages ? ' fin' : '') + '"><i id="sl-pb" style="width:' + it.at / it.pages * 100 + '%"></i></div>' : '') + '<div class="sl-pg">' + (it.pages ? '<label for="sl-pn">' + E(T('istopped', 'I stopped at page')) + '</label><input id="sl-pn" type="number" min="0" max="' + it.pages + '" value="' + it.at + '">' : '') + '<button type="button" class="sl-btn pri" data-a="read">' + E(it.at && it.at < it.pages ? T('continue', 'Continue reading') : T('read', 'Read')) + '</button></div>') : '') +
      (isImg(it) ? M('<button type="button" class="sl-btn pri" data-a="photo">' + E(T('openphoto', 'Open the photo')) + '</button>') : '') +
      (cite ? M('<div class="sl-body">' + E(cite) + '</div><div class="sl-pg"><button type="button" class="sl-btn" data-a="cite">' + E(T('copycite', 'Copy citation')) + '</button>' + (it.url ? '<a class="sl-btn" href="' + E(it.url) + '" target="_blank" rel="noopener noreferrer">' + E(T('opensource', 'Open the source')) + '</a>' : '') + (it.file ? '' : '<label class="sl-btn">' + E(T('addpdf', 'Add the PDF')) + '<input class="sr" type="file" id="sl-ap" accept="application/pdf,.pdf"></label>') + '</div>') : '') +
      (it.link && it.kind === 'resource' ? M((it.body ? '<div class="sl-body">' + E(it.body) + '</div>' : '') + '<div class="sl-pg">' + (it.url ? '<a class="sl-btn pri" href="' + E(it.url) + '" target="_blank" rel="noopener noreferrer">' + E(T('openlink', 'Open the link')) + '</a>' : '') + '<button type="button" class="sl-btn" data-a="edit">' + E(T('edit', 'Edit')) + '</button></div>') : '') +
      (it.kind === 'note' ? M('<div class="sl-body">' + E(it.body || T('emptynote', 'This note is empty.')) + '</div>' + (it.row.pending ? '' : '<div class="sl-pg"><button type="button" class="sl-btn" data-a="edit">' + E(T('editnote', 'Edit note')) + '</button></div>')) : '') +
      (isImg(it) || it.link ? '' : M('<h3>' + E(T('test', 'Test yourself')) + '</h3><div id="sl-qz">' + quizHtml(it) + '</div>')) +
      (it.hl.length ? M('<h3>' + E(T('hls', 'Your highlights')) + '</h3>' + it.hl.slice().sort(function (a, b) { return a.n - b.n; }).slice(0, 8).map(function (x) { return '<button type="button" class="sl-lk" data-pg="' + (+x.n) + '"><span class="sl-mt">' + E(T('page', 'Page {{n}}', { n: +x.n })) + '</span> ' + E(String(x.t).slice(0, 110)) + '</button>'; }).join('')) : '') +
      (fromHere.length ? M('<h3>' + E(T('notes-here', 'Notes from this file')) + '</h3>' + links(fromHere)) : '') + (same.length ? M('<h3>' + E(T('notes-for', 'Your notes for {{c}}', { c: it.course })) + '</h3>' + links(same)) : '') +
      (it.row.pending ? '' : M('<div class="sl-ft"><label for="sl-cs">' + E(T('course', 'Course')) + '</label><select id="sl-cs">' + (it.course && !S.courses.list.some(function (c) { return c.label === it.course; }) ? '<option selected>' + E(it.course) + '</option>' : '') + courseOpts(it.course) + '</select>' + (it.kind === 'note' ? '' : '<label for="sl-mv">' + E(T('shelf', 'Shelf')) + '</label><select id="sl-mv">' + SHELVES.filter(function (k) { return k !== 'note'; }).map(function (k) { return '<option value="' + k + '"' + (k === it.type ? ' selected' : '') + '>' + E(shelfName(k)) + '</option>'; }).join('') + '</select>') + '<button type="button" class="sl-btn" data-a="rm">' + E(T('delete', 'Delete')) + '</button></div>')) +
      '</div><div class="sl-R"><svg viewBox="0 0 ' + w + ' 450" width="' + w + '" height="450" aria-hidden="true">' + (inked ? '<defs><filter id="sl-ink" x="-50%" y="-50%" width="200%" height="200%"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="90" xChannelSelector="R" yChannelSelector="G"/></filter><mask id="sl-im" maskUnits="userSpaceOnUse" x="-100" y="-100" width="' + (w + 200) + '" height="650"><g filter="url(#sl-ink)" fill="#fff">' + BLOBS.map(function (b) { return '<circle cx="' + b[0] * w + '" cy="' + b[1] * 450 + '" r="0"/>'; }).join('') + '</g></mask></defs>' : '') + '<g id="sl-po"' + (inked ? ' mask="url(#sl-im)"' : '') + '>' + art(it) + '</g></svg></div>';
  }
  function ink() {
    var c = Array.from($('g').querySelectorAll('mask circle')), t0 = performance.now() + 520;
    requestAnimationFrame(function st(t) { if (!c[0] || !c[0].isConnected) return; var fin = true; c.forEach(function (e, i) { var p = cl((t - t0 - BLOBS[i][2]) / 1250, 0, 1); if (p < 1) fin = false; e.setAttribute('r', Math.max(0, (1 - Math.pow(1 - p, 3)) * 420)); }); if (fin) $('po').removeAttribute('mask'); else requestAnimationFrame(st); });
  }
  function openItem(it, from, b) { if (open) return; open = it.key; opening = it.key; openFrom = from; qi = 0; t_ = Math.round(t_); wake(); setTimeout(function () { showSheet(it); }, b && b.g && b.g.userData.pv && !RM ? 430 : 0); }
  var sheetBack = null;
  function showSheet(it) {
    var r = rectFrom(openFrom); sheetBack = document.activeElement;
    sheet = document.createElement('div'); sheet.className = 'sl sl-dt ph-no-capture'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'sl-dtt');
    sheet.innerHTML = '<div class="sl-dtb"><button type="button" class="sl-btn" data-a="close">' + E(T('back', 'Back to the library')) + '</button></div><div class="sl-g" id="sl-g"></div>'; document.body.appendChild(sheet);
    sheet.addEventListener('click', onSheet); sheet.addEventListener('change', onSheetChange); detail(it, !RM); document.documentElement.style.overflow = 'hidden'; push();
    sheet.style.transformOrigin = (r.left + r.width / 2) + 'px ' + (r.top + r.height / 2) + 'px';
    sheet.animate([{ clipPath: clipTo(r), transform: 'rotate(-4.5deg)' }, { clipPath: 'inset(0 0 0 0 round 0)', transform: 'none' }], { duration: RM ? 1 : 1050, easing: 'cubic-bezier(.76,0,.18,1)', fill: 'backwards' });
    if (!RM) { $('g').querySelectorAll('.sl-m>div').forEach(function (e, i) { e.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], { duration: 900, delay: 620 + i * 75, easing: EASE, fill: 'backwards' }); }); ink(); }
    sheet.querySelector('[data-a=close]').focus({ preventScroll: true });
  }
  function closeItem() {
    var d = sheet, r; if (!d) { open = null; return; } sheet = null; var key = open;
    all = gather(); r = rectFrom(openFrom); d.style.transformOrigin = (r.left + r.width / 2) + 'px ' + (r.top + r.height / 2) + 'px';
    d.animate([{ clipPath: 'inset(0 0 0 0 round 0)', transform: 'none' }, { clipPath: clipTo(r), transform: 'rotate(-4.5deg)' }], { duration: RM ? 1 : 850, easing: 'cubic-bezier(.76,0,.18,1)', fill: 'both' }).onfinish = function () {
      d.remove(); document.documentElement.style.overflow = ''; open = opening = null; load(); refresh(true);
      var f = sheetBack && sheetBack.isConnected ? sheetBack : page.querySelector('[data-open="' + CSS.escape(key) + '"]') || $('op'); if (f && f.offsetParent) f.focus({ preventScroll: true });
    };
  }
  function redraw() { all = gather(); var it = open && byKey(open); if (it && sheet) detail(it, false); else if (open && sheet) back(); return it; }
  function fail() { api.toast(api.T('e.save', 'That didn’t save. Please try again.')); }
  async function onSheet(e) {
    var b = e.target.closest('button'); if (!b) return; var a = b.dataset.a, it = byKey(open); if (a === 'close') return back(); if (!it) return;
    try {
      if (b.dataset.it) { open = opening = b.dataset.it; qi = 0; detail(byKey(open), false); sheet.scrollTop = 0; sheet.querySelector('[data-a=close]').focus(); }
      else if (b.dataset.pg) readIt(it, +b.dataset.pg);
      else if (a === 'read') readIt(it, it.at || 1);
      else if (a === 'photo') { var u = covers[it.key] || await api.lib.cover(it.file, true); if (u) window.open(u, '_blank', 'noopener'); else api.toast(api.T('sample-file', 'This is a sample file in the preview.')); }
      else if (a === 'cite') { await navigator.clipboard.writeText(it.body.split('\n')[0]).then(function () { api.toast(T('cited', 'Citation copied')); }, function () { api.toast(T('nocopy', 'Copying is blocked here. Select the text instead.')); }); }
      else if (a === 'edit') api.lib.edit(it.row.id);
      else if (a === 'show') { var c = it.due[qi % it.due.length]; $('qz').innerHTML = '<div class="sl-q"><p>' + E(c.front) + '</p><p class="a">' + E(c.back) + '</p><div><button type="button" class="sl-btn" data-a="ok">' + E(T('knew', 'I knew it')) + '</button><button type="button" class="sl-btn o" data-a="no">' + E(T('again', 'Not yet')) + '</button></div></div>'; $('qz').querySelector('button').focus(); }
      else if (a === 'ok' || a === 'no') { b.disabled = true; await api.lib.grade(it.due[qi % it.due.length].id, a === 'ok'); all = gather(); it = byKey(open); qi = 0; $('qz').innerHTML = quizHtml(it); var n = $('qz').querySelector('button'); if (n) n.focus(); }
      else if (a === 'rm') {
        if (!confirm(api.T('confirm-del', 'Delete “{{t}}”? This can’t be undone.', { t: it.title }))) return;
        await api.lib.remove(it); drop(it.key); if (covers[it.key]) { URL.revokeObjectURL(covers[it.key]); delete covers[it.key]; delete asking[it.key]; } api.toast(api.T('deleted', 'Deleted')); back();
      }
    } catch (x) { if (b.isConnected) b.disabled = false; fail(); }
  }
  async function onSheetChange(e) {
    var it = byKey(open), id = e.target.id; if (!it) return;
    try {
      if (id === 'sl-pn') { var n = cl(Math.round(+e.target.value || 0), 0, it.pages); e.target.value = n; $('pb').style.width = n / it.pages * 100 + '%'; await api.lib.patch(it, { page: n, opened: new Date().toISOString() }); all = gather(); }
      if (id === 'sl-mv') { await api.lib.patch(it, { shelf: e.target.value }); drop(it.key); redraw(); tab = byKey(open).type; $('mv').focus(); api.toast(T('moved', 'Moved to {{s}}.', { s: shelfName(tab) })); }
      if (id === 'sl-cs') { await api.lib.setCourse(it, e.target.value); drop(it.key); it = redraw(); $('cs').focus(); api.toast(it.course ? T('moved-c', 'Moved to {{c}}.', { c: it.course }) : T('moved-n', 'Taken out of the course. It stays in your library.')); }
      if (id === 'sl-ap' && e.target.files[0]) { await attach(it, e.target.files[0]); }
    } catch (x) { redraw(); if (!(x && x.said)) fail(); }
  }

  /* ---------------------------------------------------------------- reading */
  function readIt(it, at) {
    if (!it.file || root.StudyReader.isOpen()) return; var key = it.key, pageNow = it.at, timer = null;
    function save() { clearTimeout(timer); timer = null; var x = byKey(key); if (x && pageNow && pageNow !== +((x.row.library || {}).page || 0)) return api.lib.patch(x, { page: pageNow, opened: new Date().toISOString() }).catch(function () { /* saved at the next page turn */ }); return Promise.resolve(); }
    push();
    root.StudyReader.open({
      api: api, title: it.title, page: at, highlights: it.hl, bytes: function () { return api.lib.bytes(it.file); },
      onPage: function (n) { pageNow = n; clearTimeout(timer); timer = setTimeout(save, 1500); },
      onHighlights: function (l) { api.lib.patch(byKey(key), { hl: l }).then(function () { all = gather(); }, fail); },
      onNote: async function (n) { await api.lib.addNote({ title: (T('note-title', 'Page {{n}}: {{t}}', { n: n.page, t: it.title })).slice(0, 200), body: ((n.text ? n.text + '\n\n' : '') + '“' + n.quote + '”\n' + it.title + ', ' + T('page-s', 'page {{n}}', { n: n.page })).slice(0, 20000), course_label: it.course || null }, { from: key, page: n.page }); all = gather(); },
      onQuestion: async function (n) { await api.lib.addQuestion(byKey(key), n.q, n.a, T('q-title', 'Questions: {{t}}', { t: it.title }).slice(0, 200)); all = gather(); },
      onOpened: async function (d) { // older uploads: learn the page count and make a cover now that the file is here
        var f = it.file; try { if (f.pages !== d.pages) await api.lib.setPages(f, d.pages); if (!(f.library || {}).cover && !f.sample) { var c = await d.cover(); await api.lib.saveCover(f, c.blob, c.wide); } } catch (e) { /* the drawn cover stays */ }
      },
      onClose: function () { save().then(function () { drop(key); redraw(); }); redraw(); }
    });
  }

  /* ---------------------------------------------------------------- adding */
  function newNote() { api.newNote({ course_label: course && course !== '-' && S.courses.byKey[course] ? S.courses.byKey[course].label : '' }); }
  function say(m) { var e = new Error(m); e.said = true; api.toast(m); return e; }
  async function prepare(file) { // → what the file is, or an error the student can act on
    if (file.size > 20 * 1048576) throw say(api.T('e.big', 'That file is over 20 MB. Please choose a smaller one.'));
    var b = new Uint8Array(await file.slice(0, 5).arrayBuffer()), pdf = String.fromCharCode.apply(null, b) === '%PDF-' || /\.pdf$/i.test(file.name || '');
    if (!pdf) { if (!/^image\//.test(file.type)) throw say(T('e-type', 'That file type is not supported. Choose a PDF or a photo.')); return { pdf: false }; }
    try { return Object.assign({ pdf: true }, await root.StudyPdf.read(file)); } catch (e) { throw say(root.StudyReader.explain(e, api)); }
  }
  async function attach(it, file) {
    api.toast(api.T('uploading', 'Saving…')); var d = await prepare(file); if (!d.pdf) throw say(api.T('e.notpdf', 'That file is not a PDF.'));
    var f = await api.lib.addPdf(file, { name: it.title, course: it.course, data: d }); await api.lib.patch(it, { file: f.id, page: 0 }); drop(it.key); delete asking[it.key]; redraw(); wantCover(byKey(open)); api.toast(T('pdf-added', 'PDF added. You can read it here now.'));
  }
  var picked = null, pickedData = null, token = 0;
  function addDialog(shelf, file) {
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.className = 'sl ph-no-capture'; dlg.setAttribute('aria-labelledby', 'sl-dh');
      dlg.innerHTML = '<form><h2 id="sl-dh">' + E(T('add', 'Add a file')) + '</h2><label class="sl-drop"><span id="sl-dn" role="status"></span><input class="sr" type="file" id="sl-fi" accept="application/pdf,.pdf,image/*"></label><label>' + E(T('title', 'Title')) + '<input type="text" id="sl-ti" maxlength="180" required></label><label>' + E(T('course', 'Course')) + '<select id="sl-fc"></select></label><label>' + E(T('shelf', 'Shelf')) + '<select id="sl-fs"></select></label><div class="sl-ac"><button type="button" class="sl-btn" data-x>' + E(api.T('cancel', 'Cancel')) + '</button><button class="sl-btn pri" id="sl-ok">' + E(T('addshelf', 'Add to shelf')) + '</button></div></form>';
      document.body.appendChild(dlg);
      dlg.querySelector('[data-x]').addEventListener('click', function () { dlg.close(); }); dlg.addEventListener('close', function () { token++; });
      $('fi').addEventListener('change', function (e) { if (e.target.files[0]) take(e.target.files[0]); });
      dlg.addEventListener('dragover', function (e) { e.preventDefault(); }); dlg.addEventListener('drop', function (e) { e.preventDefault(); var f = e.dataTransfer.files[0]; if (f) take(f); });
      dlg.querySelector('form').addEventListener('submit', saveNew);
    }
    picked = pickedData = null; token++; $('fi').value = ''; $('ti').value = ''; $('ok').disabled = true; $('dn').textContent = T('choose', 'Choose a PDF or a photo, or drop it here');
    $('fc').innerHTML = courseOpts(tab === 'exam' && exam && S.courses.byKey[exam.key] ? S.courses.byKey[exam.key].label : course && S.courses.byKey[course] ? S.courses.byKey[course].label : ''); $('fs').innerHTML = SHELVES.filter(function (k) { return k !== 'note'; }).map(function (k) { return '<option value="' + k + '">' + E(shelfName(k)) + '</option>'; }).join(''); $('fs').value = shelf || (tab === 'exam' || tab === 'note' || !tab ? 'article' : tab);
    dlg.showModal(); if (file) take(file);
  }
  async function take(f) {
    var me = ++token; picked = pickedData = null; $('ok').disabled = true; $('dn').textContent = T('reading', 'Reading {{f}}…', { f: f.name || '' });
    try {
      var d = await prepare(f); if (me !== token) return; picked = f; pickedData = d; if (!$('ti').value.trim()) $('ti').value = String(f.name || '').replace(/\.\w+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 180);
      $('fs').value = !d.pdf || d.wide ? 'slide' : d.pages >= 80 ? ($('fs').value === 'thesis' ? 'thesis' : 'book') : $('fs').value === 'thesis' ? 'thesis' : 'article';
      $('dn').textContent = (f.name || T('photo', 'Photo')) + (d.pdf ? ', ' + T('pages', '{{n}} pages', { n: d.pages }) : ''); $('ok').disabled = false;
    } catch (e) { if (me === token) $('dn').textContent = e && e.said ? e.message : T('e-read', 'That file could not be read. Please try another one.'); }
  }
  async function saveNew(e) {
    e.preventDefault(); var title = $('ti').value.trim(); if (!picked || !title) return; $('ok').disabled = true; $('dn').textContent = api.T('uploading', 'Saving…');
    try {
      var o = { name: title, course: $('fc').value, shelf: $('fs').value, data: pickedData }, f = pickedData.pdf ? await api.lib.addPdf(picked, o) : await api.lib.addPhoto(picked, o);
      dlg.close(); api.render(); all = gather(); showItem('file:' + f.id); api.toast(T('added', 'Added to {{s}}.', { s: shelfName(o.shelf) }));
    } catch (x) { $('ok').disabled = false; $('dn').textContent = x && x.said ? x.message : navigator.onLine === false ? api.T('e.offline-file', 'You are offline. Files upload once you are back online.') : api.T('e.save', 'That didn’t save. Please try again.'); }
  }

  /* ---------------------------------------------------------------- the library inside My courses
   * A course page shows that course's shelf; the My courses page shows what each course has. Both lead here, filtered to the course. */
  var SHELF_CSS = `
.slc{display:flex;gap:18px;overflow-x:auto;align-items:flex-end;padding:8px 4px 0;margin:0 -4px;scrollbar-width:thin;border-bottom:8px solid #28A9E0;scroll-padding:4px}
.slc-b{all:unset;box-sizing:border-box;flex:none;cursor:pointer;border-radius:4px 4px 0 0;transition:transform .25s}
.slc-b:hover{transform:translateY(-6px)}.slc-b:focus-visible{outline:3px solid var(--cp-act,#0B6FAF);outline-offset:3px}
.slc-c{display:block;overflow:hidden;border-radius:3px 4px 0 0;box-shadow:0 6px 16px rgba(10,24,56,.22)}.slc-c svg,.slc-c img{display:block;width:100%;height:100%;object-fit:cover}
.slc-n{display:flex;gap:18px;padding:0}.slc-t{display:block;width:112px;padding:0 0 10px;font:700 13px/1.35 Manrope,system-ui,sans-serif;color:var(--cp-ink,#1A3763)}
.slc-t span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.slc-t small{display:block;margin-top:2px;font-weight:600;font-size:12px;color:var(--cp-mu,#5B6B85)}
.slc-more{align-self:stretch;display:grid;place-content:center;width:96px;text-align:center;font:700 13px/1.4 Manrope,system-ui,sans-serif;color:var(--cp-act,#0B6FAF)}
.slc-bar{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}
.slc-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.slc-k{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:18px;background:var(--cp-card,#fff);border:1px solid var(--cp-ln,#E3E8F0);transition:transform .2s,border-color .2s}
.slc-k:hover{transform:translateY(-2px);border-color:var(--cp-act,#0B6FAF)}.slc-k:focus-visible{outline:3px solid var(--cp-act,#0B6FAF);outline-offset:2px}
.slc-k b{display:flex;align-items:center;gap:8px;font:800 15px Manrope,system-ui,sans-serif;color:var(--cp-ink,#1A3763)}.slc-k b i{width:10px;height:10px;border-radius:50%}
.slc-k small{font:600 13px/1.45 Manrope,system-ui,sans-serif;color:var(--cp-mu,#5B6B85)}
.slc-f{display:flex;align-items:flex-end;height:104px;gap:8px;border-bottom:5px solid #28A9E0;padding:0 4px}.slc-f .slc-c{flex:none}
.slc-f em{align-self:center;margin:auto;font:600 13px Manrope,system-ui,sans-serif;color:var(--cp-mu,#5B6B85)}
html[data-theme="dark"] .slc-k{border-color:rgba(155,227,255,.12)}html[data-theme="dark"] .slc-more{color:#9BE3FF}
@media(prefers-reduced-motion:reduce){.slc-b,.slc-k{transition:none}.slc-b:hover,.slc-k:hover{transform:none}}`;
  function mini(it) { return covers[it.key] ? '<img alt="" src="' + E(covers[it.key]) + '">' : svg(it); }
  function small(it, h) { var w = Math.round(h * vw(it) / 450); return '<span class="slc-c" data-slc="' + E(it.key) + '" style="width:' + w + 'px;height:' + h + 'px">' + mini(it) + '</span>'; }
  function ready(a) { api = a; S = a.S; H = a.H; if (!document.getElementById('slc-css')) { var s = document.createElement('style'); s.id = 'slc-css'; s.textContent = SHELF_CSS; document.head.appendChild(s); } return gather(); }
  function newest(x, y) { var a = String((x.row.library || {}).opened || x.created), b = String((y.row.library || {}).opened || y.created); return a < b ? 1 : a > b ? -1 : 0; }
  function countOf(list) {
    var one = { book: T('n1-book', '1 book'), article: T('n1-article', '1 article'), thesis: T('n1-thesis', '1 thesis'), note: T('n1-note', '1 note'), slide: T('n1-slide', '1 slide or photo') },
      many = { book: '{{n}} books', article: '{{n}} articles', thesis: '{{n}} theses', note: '{{n}} notes', slide: '{{n}} slides and photos' };
    return SHELVES.map(function (k) { var n = list.filter(function (i) { return i.type === k; }).length; return !n ? '' : n === 1 ? one[k] : T('nn-' + k, many[k], { n: n }); }).filter(Boolean).join(', ');
  }
  // On a course page: everything of this course except its notes, which have their own section there.
  function courseShelf(a, m) {
    var list = ready(a).filter(function (i) { return i.ck === m.key; }), things = list.filter(function (i) { return i.type !== 'note'; }).sort(newest), dc = ' data-course="' + E(m.label) + '"', off = a.storageOff();
    return '<section class="gd-card" id="courseLibrary"><h2>' + E(T('title', 'Library')) + (list.length ? '<button type="button" class="shq-btn ghost small" data-act="lib-course" data-id="' + E(m.key) + '">' + a.ic('books', 14) + E(T('open-course', 'Open in library')) + '</button>' : '') + '</h2>' +
      '<div class="slc-bar"><button type="button" class="shq-btn primary small" data-act="upload" data-kind="pdf"' + dc + off + '>' + a.ic('upload', 14) + E(T('add-pdf', 'Add a PDF')) + '</button><button type="button" class="shq-btn ghost small" data-act="upload" data-kind="photo"' + dc + off + '>' + a.ic('camera', 14) + E(a.T('cap-photo', 'Slide photo')) + '</button>' +
      '<button type="button" class="shq-btn ghost small" data-act="add" data-kind="resource"' + dc + off + '>' + a.ic('link', 14) + E(a.T('link-s', 'Link')) + '</button><a class="shq-btn ghost small" href="#/sources">' + a.ic('search', 14) + E(T('find', 'Find sources')) + '</a></div>' +
      (things.length ? '<div class="slc ph-no-capture" role="group" aria-label="' + E(T('course-shelf', 'Library of {{c}}', { c: m.label })) + '">' + things.slice(0, 12).map(function (it) {
        return '<button type="button" class="slc-b" data-act="lib-open" data-id="' + E(it.key) + '" aria-label="' + E(T('open-x', 'Open {{t}}', { t: it.title })) + '"><span class="slc-t"><span>' + E(it.title) + '</span><small>' + E(oneName(it) + (it.pages ? ', ' + (it.at ? T('page-of', 'page {{p}} of {{n}}', { p: it.at, n: it.pages }) : T('pages', '{{n}} pages', { n: it.pages })) : '')) + '</small></span>' + small(it, 158) + '</button>';
      }).join('') + (things.length > 12 ? '<button type="button" class="slc-b slc-more" data-act="lib-course" data-id="' + E(m.key) + '">' + E(T('more-n', '{{n}} more', { n: things.length - 12 })) + '</button>' : '') + '</div>'
        : '<p class="gd-muted">' + E(T('course-empty', 'Nothing here yet. Add a PDF, a slide photo or a link, or find sources for this course.')) + '</p>') + '</section>';
  }
  // On the My courses page: one tile per course with its newest covers.
  function coursesShelf(a) {
    var all = ready(a), tiles = S.courses.list.map(function (c) { return { key: c.key, label: c.label, color: a.colorOf(c.key), list: all.filter(function (i) { return i.ck === c.key; }) }; }), none = all.filter(function (i) { return !i.ck; });
    if (none.length) tiles.push({ key: '-', label: T('nocourse', 'No course'), color: '#8A99B5', list: none });
    if (!tiles.length) return '';
    return '<div class="cp-sec" id="coursesLibrary"><h2>' + E(T('title', 'Library')) + '</h2><span class="m">' + E(T('courses-sub', 'What you have for each course. Open one to see only its books, articles and notes.')) + '</span><a class="cp-btn" href="#/library">' + a.ic('books', 16) + E(T('whole', 'Whole library')) + '</a></div>' +
      '<div class="slc-g ph-no-capture">' + tiles.map(function (t) {
        var pics = t.list.filter(function (i) { return i.type !== 'note'; }).sort(newest), room = 222, row = '';
        pics.every(function (it) { var w = Math.round(92 * vw(it) / 450) + 8; if (w > room) return false; room -= w; row += small(it, 92); return true; });
        return '<button type="button" class="slc-k" data-act="lib-course" data-id="' + E(t.key) + '" aria-label="' + E(T('open-lib-x', 'Library of {{c}}: {{n}}', { c: t.label, n: countOf(t.list) || T('nothing', 'nothing yet') })) + '"><b><i style="background:' + E(t.color) + '"></i>' + E(t.label) + '</b><span class="slc-f">' + (row || '<em>' + E(t.list.length ? T('only-notes', 'Only notes so far') : T('nothing-c', 'Nothing yet')) + '</em>') + '</span><small>' + E(countOf(t.list) || T('add-some', 'Add files or sources to fill this shelf')) + '</small></button>';
      }).join('') + '</div>';
  }
  function fill(a) { if (document.querySelector('[data-slc]')) ready(a).forEach(function (it) { if (document.querySelector('[data-slc="' + CSS.escape(it.key) + '"]')) wantCover(it); }); }   // real covers, once their pictures arrive
  function actOutside(b) {
    var id = b.getAttribute('data-id'), act = b.getAttribute('data-act');
    if (act === 'lib-course') pendingCourse = id;
    else if (act === 'lib-open') { var r = (b.querySelector('.slc-c') || b).getBoundingClientRect(), it = gather().filter(function (i) { return i.key === id; })[0]; pendingOpen = { key: id, ck: it ? it.ck : '', rect: r }; }
    else return;
    location.hash = '#/library';
  }
  var pendingCourse = null, pendingOpen = null, front = null;

  /* ---------------------------------------------------------------- what studyhq.js calls */
  root.StudyLibrary = Object.assign({}, PURE, {
    view: function () { return '<div id="slibRoot" class="ph-no-capture"></div>'; },
    after: function (a) {
      api = a; S = a.S; H = a.H; root.StudyReader.leave = leaveReader;
      if (!page) create();
      if (!page.slInit) { page.slInit = 1; view = api.lib.recall('view') === 'list' ? 'list' : 'shelf'; grp = api.lib.recall('grp') || 'course'; if (['course', 'term', 'state', 'az'].indexOf(grp) === -1) grp = 'course'; }
      var f = focusKept, fresh = !page.slSeen; document.getElementById('slibRoot').replaceWith(page); page.slSeen = 1;
      var keep = load() && !fresh; if (glState === 'new') start3d();
      if (glState === 'loading') { page.classList.toggle('first', !all.length); $('op').hidden = true; tabsUI(); $('course').innerHTML = courseOpts(course, true); controls(); if (view === 'list') refresh(keep); } else if (!open) refresh(keep); else if (sheet && !root.StudyReader.isOpen()) redraw();
      if (f && page.contains(f) && (document.activeElement === document.body || !document.activeElement)) f.focus({ preventScroll: true });
    },
    leave: function () { if (depth || open) { if (root.StudyReader.isOpen()) root.StudyReader.close(); if (sheet) { sheet.remove(); sheet = null; } open = opening = null; depth = 0; document.documentElement.style.overflow = ''; } if (raf) { cancelAnimationFrame(raf); raf = 0; } focusKept = null; },
    // For Quiz me (studyhq-quiz.js): the same items, the same covers and the same reader.
    items: function (a) { return ready(a).slice().sort(newest); },
    draw: function (it) { var p = it.type === 'book' ? pal(it) : it.type === 'thesis' ? [DEEP[(it.n || 0) % DEEP.length], '#E6C36A', '#E6C36A', '#E6C36A'] : it.type === 'article' ? ['#F4F6FA', '#14243B', pal(it)[0], pal(it)[0]] : ['#F4F6FA', '#14243B', tone(it), tone(it)]; return { w: vw(it), svg: svg(it), c: p[0], ink: p[1], ac: p[3] }; },
    picture: function (it, then) { if (covers[it.key]) return; wantCover(it); var n = 0, t = setInterval(function () { if (covers[it.key]) { clearInterval(t); then(); } else if (++n > 40) clearInterval(t); }, 250); },
    openAt: function (a, key, at) { ready(a); all = gather(); if (!page) create(); root.StudyReader.leave = leaveReader; var it = byKey(key); if (it && it.file) readIt(it, at); return !!(it && it.file); },
    courseShelf: courseShelf, coursesShelf: coursesShelf, fill: fill, act: actOutside,
    next: function (key) { pendingShow = key; }, // in front when the library opens next
    show: function (key) { pendingShow = key; if (location.hash === '#/library') { load(); showItem(key); pendingShow = null; } else location.hash = '#/library'; }
  });
  var pendingShow = null;
  var base = root.StudyLibrary.after; root.StudyLibrary.after = function (a) {
    var c = pendingCourse, o = pendingOpen; pendingCourse = pendingOpen = null;
    if (c !== null) { var mine = ready(a).filter(function (i) { return c === '-' ? !i.ck : i.ck === c; }); course = c; q = ''; if ($('q')) $('q').value = ''; tab = SHELVES.filter(function (k) { return mine.some(function (i) { return i.type === k; }); })[0] || 'book'; }
    base(a);
    if (o && byKey(o.key)) {
      if (glState === 'loading') { front = o; tab = byKey(o.key).type; course = o.ck; } else showItem(o.key, o.ck);
      openItem(byKey(o.key), function () { return o.rect; });
    }
    if (pendingShow && glState !== 'loading' && glState !== 'new') { var k = pendingShow; pendingShow = null; showItem(k); } else if (pendingShow) { var it = byKey(pendingShow); if (it) tab = it.type; } };
})(typeof window !== 'undefined' ? window : globalThis);
