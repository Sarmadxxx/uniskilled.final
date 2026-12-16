/* Study Campus: PDF reading (approved by Sarmad, 16 Dec 2026).
 *
 * window.StudyPdf.read(file)        → { pages, text, cover (Blob), wide } for a PDF the student adds
 * window.StudyReader.open(opts)     → reads a PDF inside an opened book: two facing pages that turn
 *                                     (one page on phones), find, zoom, highlights, notes and questions
 *
 * Uses Mozilla's pdf.js from vendor/pdfjs, loaded only when a PDF is added or opened. Scripts, links and
 * forms inside PDFs are never run. Files come from the student's private storage and stay in the browser. */
(function (root) {
  'use strict';
  var BASE = 'vendor/pdfjs/6.5.438/', lib = null;

  function load() {
    if (!lib) {
      lib = import(new URL(BASE + 'pdf.min.js', document.baseURI).href).then(function (m) {
        m.GlobalWorkerOptions.workerSrc = new URL(BASE + 'pdf.worker.min.js', document.baseURI).href;
        return m;
      });
      lib.catch(function () { lib = null; });
    }
    return lib;
  }
  async function openPdf(bytes) {
    var m = await load();
    return m.getDocument({ data: bytes, enableXfa: false, isEvalSupported: false }).promise;
  }
  function done(doc) { try { if (doc && doc.loadingTask) doc.loadingTask.destroy(); } catch (e) { /* already closed */ } }

  // First page as a picture (the book's cover).
  async function cover(doc) {
    var p = await doc.getPage(1), v = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: 800 / v.height });
    var c = document.createElement('canvas'); c.width = Math.min(1600, Math.round(vp.width)); c.height = Math.round(vp.height);
    await p.render({ canvas: c, viewport: vp }).promise;
    var blob = await new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.84); });
    return { blob: blob, wide: v.width > v.height };
  }
  async function text(doc) {
    var out = [], len = 0, n = Math.min(doc.numPages, 400);
    for (var i = 1; i <= n; i++) {
      var tc = await (await doc.getPage(i)).getTextContent();
      var s = tc.items.map(function (x) { return x.str; }).join(' '); out.push(s); len += s.length;
      if (len > 480000) break;
    }
    return out.join('\n').replace(/\u0000/g, '').replace(/\s+\n/g, '\n').slice(0, 480000).trim() || null;
  }
  async function read(file) {
    var doc = await openPdf(new Uint8Array(await file.arrayBuffer()));
    try {
      var c = null; try { c = await cover(doc); } catch (e) { /* no picture: the drawn cover is used */ }
      var t = null; try { t = await text(doc); } catch (e) { /* scanned or unusual file: still readable */ }
      return { pages: doc.numPages, text: t, cover: c && c.blob, wide: !!(c && c.wide) };
    } finally { done(doc); }
  }
  root.StudyPdf = { read: read, load: load };

  /* ---------------------------------------------------------------- the reader */
  var STYLE = `
.slr{position:fixed;inset:0;z-index:2100;display:grid;grid-template-rows:auto minmax(0,1fr);background:#CFE2F2;color:var(--sl-ink);font-family:var(--sl-sans)}
html[data-theme="dark"] .slr{background:#081228}
.slr-top{display:flex;align-items:center;gap:8px;padding:9px 16px;background:var(--sl-card);border-bottom:1px solid var(--sl-ln)}
.slr-top b{flex:1;min-width:0;font:500 19px/1.2 var(--sl-serif);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 8px}
.slr-top .sl-btn{padding:0 13px}.slr-top .sq{width:44px;padding:0;font-size:20px}
.slr-top input{min-height:44px;border:1px solid var(--sl-ln);border-radius:10px;background:var(--sl-page);font-size:16px;padding:0 10px;color:inherit}
.slr-top .pg{width:68px;text-align:center;font-weight:700}.slr-top .fd{width:180px}.slr-top span{font-size:14.5px;font-weight:600;white-space:nowrap}
.slr-mid{display:flex;min-height:0}.slr-sc{flex:1;min-width:0;overflow:auto;display:flex;position:relative}
.slr-wrap{margin:auto;padding:22px 64px 26px;position:relative}
.slr-bk{position:relative;display:flex;perspective:2400px;box-shadow:0 34px 60px -26px rgba(4,16,46,.6),0 2px 0 rgba(4,16,46,.18);background:#fff;border-radius:3px}
.slr-pp{position:relative;background:#fff;flex:none;overflow:hidden}.slr-pp canvas{display:block;width:100%;height:100%}.slr-pp.end{background:#F2EDE0}
.slr-bk.two .slr-pp::after{content:"";position:absolute;inset:0;pointer-events:none}
.slr-bk.two .slr-pp.l::after{background:linear-gradient(270deg,rgba(4,16,46,.13),rgba(4,16,46,0) 8%)}
.slr-bk.two .slr-pp.r::after{background:linear-gradient(90deg,rgba(4,16,46,.13),rgba(4,16,46,0) 8%)}
.slr-edge{position:absolute;top:3px;bottom:3px;background:repeating-linear-gradient(90deg,#F7F3E8 0 1px,#CFC6AE 1px 2px)}
.slr-leaf{position:absolute;top:0;bottom:0;transform-style:preserve-3d;z-index:5}
.slr-leaf>div{position:absolute;inset:0;backface-visibility:hidden;background:#fff}.slr-leaf canvas{width:100%;height:100%;display:block}
.slr-leaf>div+div{transform:rotateY(180deg)}
.slr .textLayer{position:absolute;inset:0;overflow:clip;line-height:1;text-align:initial;transform-origin:0 0;--min-font-size:1;--text-scale-factor:calc(var(--total-scale-factor)*var(--min-font-size));--min-font-size-inv:calc(1/var(--min-font-size))}
.slr .textLayer :is(span,br){color:transparent;position:absolute;white-space:pre;cursor:text;transform-origin:0 0;-webkit-user-select:text;user-select:text}
.slr .textLayer>:not(.markedContent),.slr .textLayer .markedContent span:not(.markedContent){--font-height:0;font-size:calc(var(--text-scale-factor)*var(--font-height));--scale-x:1;--rotate:0deg;transform:rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv))}
.slr .textLayer .markedContent{display:contents}
.slr .textLayer ::selection{background:rgba(40,169,224,.38);color:transparent}
.slr .textLayer .hit{background:rgba(255,150,0,.38)}
.slr-hl{position:absolute;inset:0;mix-blend-mode:multiply;pointer-events:none}
.slr-hl i{position:absolute;background:#FFE27A}.slr-hl .note{background:#BFE3F7}.slr-hl .quiz{background:#CFEBC4}
.slr-turn{position:absolute;top:50%;translate:0 -50%;width:48px;height:48px;border-radius:50%;border:0;background:#0F2460;color:#fff!important;display:grid;place-items:center;z-index:8;cursor:pointer}
html[data-theme="dark"] .slr-turn{background:#28A9E0;color:#04121F!important}
.slr-turn:disabled{opacity:.25;cursor:default}.slr-turn.pv{left:8px}.slr-turn.nx{right:8px}
.slr-pop{position:fixed;z-index:2200;display:flex;background:#0F2460;border-radius:12px;padding:4px;box-shadow:0 12px 30px rgba(4,16,46,.45)}
.slr-pop button{border:0;background:none;color:#fff!important;font:700 14.5px var(--sl-sans);min-height:44px;padding:0 13px;border-radius:8px;white-space:nowrap;cursor:pointer}
.slr-pop button:hover{background:rgba(255,255,255,.14)}
.slr-pn{width:340px;flex:none;background:var(--sl-card);border-inline-start:1px solid var(--sl-ln);padding:18px;overflow:auto}
.slr-pn h2{margin:0 0 12px;font-size:19px;font-weight:800;color:var(--sl-ink)}
.slr-pn form{display:grid;gap:12px;margin-bottom:18px}.slr-pn label{display:grid;gap:5px;font-weight:700;font-size:14.5px}
.slr-pn textarea{font:500 16px/1.45 var(--sl-sans);color:inherit;border:1px solid var(--sl-ln);border-radius:10px;background:var(--sl-page);padding:10px 12px;resize:vertical}
.slr-pn blockquote{margin:0;font:400 16px/1.45 var(--sl-serif);background:var(--sl-soft);padding:10px 12px;border-radius:6px;color:var(--sl-tx);overflow-wrap:anywhere}
.slr-row{border-top:1px solid var(--sl-ln);padding:12px 0}
.slr-row>button{border:0;background:none;padding:0;text-align:start;width:100%;font:400 16px/1.4 var(--sl-serif);color:var(--sl-tx);cursor:pointer;overflow-wrap:anywhere}
.slr-row div{display:flex;justify-content:space-between;align-items:center;font-size:13.5px;font-weight:700;color:var(--sl-mu)}
.slr-row div button{border:0;background:none;font:700 13.5px var(--sl-sans);color:var(--sl-act)!important;min-height:36px;cursor:pointer}
.slr-msg{margin:auto;font-weight:700;padding:24px;text-align:center;max-width:34em}
@media(min-width:861px){.slr.panel .slr-turn.nx{right:348px}}
@media(max-width:860px){
.slr.panel .slr-turn{display:none}.slr-pn{padding-bottom:calc(84px + env(safe-area-inset-bottom,0px))}
.slr-top{padding:7px 10px;gap:6px}.slr-top b{font-size:17px}.slr-top .fd,.slr-top .zm{display:none}
.slr-wrap{padding:12px 10px 84px}.slr-turn{position:fixed;top:auto;bottom:calc(16px + env(safe-area-inset-bottom,0px));translate:none}
.slr-turn.pv{left:16px}.slr-turn.nx{right:16px}
.slr-top .hb{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:8}
.slr-mid{flex-direction:column}.slr-pn{width:auto;max-height:52vh;border-inline-start:0;border-top:1px solid var(--sl-ln)}
}
`;
  var R = null, node = null, pop = null, picked = null;
  function reduced() { return matchMedia('(prefers-reduced-motion:reduce)').matches; }
  function clamp(a, b, c) { return Math.min(c, Math.max(b, a)); }
  function q(s) { return node.querySelector(s); }
  function T(k, d, v) { return R.api.T('rd.' + k, d, v); }
  function esc(s) { return R.api.esc(s); }
  var ARROW = { pv: 'M6 1 1 6l5 5M1 6h16', nx: 'm12 1 5 5-5 5M17 6H1' };
  function arrow(k) { return '<svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="' + ARROW[k] + '"/></svg>'; }

  function explain(e) {
    if (e && e.name === 'PasswordException') return T('e-lock', 'This PDF is locked with a password. Save a copy without the password and add that one.');
    if (e && e.name === 'InvalidPDFException') return T('e-bad', 'This file is damaged or is not a PDF. Try downloading it again.');
    return T('e-open', 'The PDF could not be opened. Check your connection and try again.');
  }

  /* opts: { api, title, page, highlights, bytes() → Promise<ArrayBuffer|Uint8Array>, onPage(n, total), onHighlights(list),
   *         onNote({page, quote, text}) → Promise, onQuestion({page, quote, q, a}) → Promise, onOpened(doc), onClose() } */
  async function open(opts) {
    if (R) return;
    if (!document.getElementById('slrCss')) { var st = document.createElement('style'); st.id = 'slrCss'; st.textContent = STYLE; document.head.appendChild(st); }
    var me = R = { o: opts, api: opts.api, n: 1, zoom: 1, cache: new Map(), text: [], hl: (opts.highlights || []).slice(), find: '', last: '', busy: false, back: document.activeElement };
    node = document.createElement('div');
    node.className = 'sl slr ph-no-capture'; node.setAttribute('role', 'dialog'); node.setAttribute('aria-modal', 'true'); node.setAttribute('aria-labelledby', 'slrT');
    node.innerHTML = '<div class="slr-top"><button type="button" class="sl-btn" data-r="close">' + esc(T('close', 'Close book')) + '</button><b id="slrT">' + esc(opts.title) + '</b>' +
      '<input class="fd" maxlength="80" autocomplete="off" placeholder="' + esc(T('find', 'Find in this file')) + '" aria-label="' + esc(T('find', 'Find in this file')) + '">' +
      '<button type="button" class="sl-btn sq zm" data-r="out" aria-label="' + esc(T('out', 'Zoom out')) + '">&#8722;</button><button type="button" class="sl-btn sq zm" data-r="in" aria-label="' + esc(T('in', 'Zoom in')) + '">+</button>' +
      '<input class="pg" inputmode="numeric" maxlength="5" aria-label="' + esc(T('page', 'Page')) + '"><span class="of"></span>' +
      '<button type="button" class="sl-btn hb" data-r="panel" aria-pressed="false"></button></div>' +
      '<div class="slr-mid"><div class="slr-sc" dir="ltr"><p class="slr-msg" role="status">' + esc(T('opening', 'Opening the file…')) + '</p></div><aside class="slr-pn" aria-label="' + esc(T('hls', 'Highlights')) + '" hidden></aside></div>' +
      '<button type="button" class="slr-turn pv" data-r="pv" aria-label="' + esc(T('pv', 'Previous page')) + '" disabled>' + arrow('pv') + '</button><button type="button" class="slr-turn nx" data-r="nx" aria-label="' + esc(T('nx', 'Next page')) + '" disabled>' + arrow('nx') + '</button>';
    pop = document.createElement('div'); pop.className = 'sl slr-pop'; pop.hidden = true; pop.setAttribute('role', 'toolbar'); pop.setAttribute('aria-label', T('sel', 'Selected text'));
    pop.innerHTML = '<button type="button" data-h="hl">' + esc(T('hl', 'Highlight')) + '</button><button type="button" data-h="note">' + esc(T('note', 'Make a note')) + '</button><button type="button" data-h="quiz">' + esc(T('quiz', 'Make a question')) + '</button>';
    document.body.appendChild(node); document.body.appendChild(pop);
    node.addEventListener('click', onClick);
    q('.pg').addEventListener('change', function (e) { jump(+e.target.value); });
    q('.fd').addEventListener('keydown', onFind);
    pop.addEventListener('pointerdown', function (e) { e.preventDefault(); });
    pop.addEventListener('click', onPick);
    count(); q('[data-r=close]').focus();
    try {
      var data = await opts.bytes(); if (R !== me) return;
      if (!data) throw new Error('no file');
      var doc = await openPdf(data instanceof Uint8Array ? data : new Uint8Array(data));
      if (R !== me) { done(doc); return; }
      me.doc = doc; me.N = doc.numPages;
      var v = (await doc.getPage(1)).getViewport({ scale: 1 }); if (R !== me) return;
      me.pw = v.width; me.ph = v.height; me.n = clamp(opts.page || 1, 1, me.N);
      lay();
      if (opts.onOpened) opts.onOpened({ pages: me.N, cover: function () { return cover(doc); } });
    } catch (e) {
      if (R === me) q('.slr-sc').innerHTML = '<p class="slr-msg" role="alert">' + esc(explain(e)) + '</p>';
    }
  }
  function close() {
    if (!R) return;
    var r = R; R = null; done(r.doc); node.remove(); pop.remove(); node = pop = picked = null;
    try { getSelection().removeAllRanges(); } catch (e) { /* nothing selected */ }
    if (r.o.onClose) r.o.onClose();
    if (r.back && r.back.isConnected) r.back.focus({ preventScroll: true });
  }

  function lay() {
    var r = R; if (!r || !r.doc) return;
    var b = q('.slr-sc'), phone = innerWidth <= 860, W = b.clientWidth - (phone ? 20 : 132), H = b.clientHeight - (phone ? 96 : 50);
    r.two = !phone && r.pw < r.ph && W > 640;
    r.S = Math.min(H / r.ph, W / (r.two ? 2 : 1) / r.pw);
    if (phone) r.S = Math.max(r.S, W / r.pw);
    r.S = Math.max(.1, r.S * r.zoom);
    r.cache.clear(); r.w = Math.floor(r.pw * r.S); r.h = Math.floor(r.ph * r.S); put();
  }
  function left() { return R.two ? R.n - R.n % 2 : R.n; }
  function page(n) {
    var r = R, o = r.cache.get(n); if (o) return o;
    var e = document.createElement('div'); e.className = 'slr-pp'; e.style.cssText = 'width:' + r.w + 'px;height:' + r.h + 'px';
    o = { e: e, n: n }; r.cache.set(n, o);
    if (n < 1 || n > r.N) { e.classList.add('end'); o.ok = Promise.resolve(); return o; }
    e.dataset.n = n;
    var c = document.createElement('canvas'), t = document.createElement('div'), h = document.createElement('div');
    t.className = 'textLayer'; h.className = 'slr-hl'; e.append(c, h, t); o.cv = c;
    o.ok = (async function () {
      var p = await r.doc.getPage(n), v1 = p.getViewport({ scale: 1 }), S = Math.min(r.w / v1.width, r.h / v1.height), k = Math.min(devicePixelRatio || 1, 2);
      var v = p.getViewport({ scale: S }), vk = p.getViewport({ scale: S * k });
      c.width = Math.floor(vk.width); c.height = Math.floor(vk.height); c.style.cssText = 'width:' + v.width + 'px;height:' + v.height + 'px';
      await p.render({ canvas: c, viewport: vk }).promise;
      t.style.setProperty('--total-scale-factor', S);
      var m = await load(); await new m.TextLayer({ textContentSource: p.streamTextContent(), container: t, viewport: v }).render();
      if (R === r) { marks(o); hits(o); }
    })().catch(function () { /* page left before it finished */ });
    return o;
  }
  function marks(o) {
    var h = o.e.querySelector('.slr-hl'); if (!h) return;
    h.textContent = '';
    R.hl.forEach(function (x) { if (x.n === o.n) (x.r || []).forEach(function (b) { var i = document.createElement('i'); i.className = x.k === 'note' || x.k === 'quiz' ? x.k : ''; i.style.cssText = 'left:' + (+b[0]) + '%;top:' + (+b[1]) + '%;width:' + (+b[2]) + '%;height:' + (+b[3]) + '%'; h.appendChild(i); }); });
  }
  function hits(o) { var w = R.find; o.e.querySelectorAll('.textLayer span').forEach(function (s) { s.classList.toggle('hit', !!w && s.textContent.toLowerCase().indexOf(w) !== -1); }); }
  function side(e, s) { e.classList.remove('l', 'r'); e.classList.add(s); return e; }
  function put() {
    var r = R, l = left(), b = q('.slr-sc'), bk = document.createElement('div'), wrap = document.createElement('div');
    wrap.className = 'slr-wrap'; bk.className = 'slr-bk' + (r.two ? ' two' : ''); bk.appendChild(side(page(l).e, 'l'));
    if (r.two) {
      bk.appendChild(side(page(l + 1).e, 'r'));
      [['right', 2 + l / r.N * 12], ['left', 2 + (1 - l / r.N) * 12]].forEach(function (x) { var i = document.createElement('i'); i.className = 'slr-edge'; i.style.cssText = x[0] + ':100%;width:' + x[1].toFixed(1) + 'px'; bk.appendChild(i); });
    }
    wrap.appendChild(bk); b.replaceChildren(wrap);
    var st = r.two ? 2 : 1;
    [l + st, l + st + 1, l - 1, l - st].forEach(function (n) { if (n > 0 && n <= r.N) page(n); });
    if (r.cache.size > 14) Array.from(r.cache.keys()).forEach(function (n) { if (Math.abs(n - l) > 5) r.cache.delete(n); });
    var end = r.two ? Math.min(l + 1, r.N) : l, at = end >= r.N ? r.N : Math.max(1, l);
    q('.pg').value = Math.max(1, l); q('.of').textContent = T('of', 'of {{n}}', { n: r.N });
    q('.pv').disabled = r.two ? l < 1 : l <= 1; q('.nx').disabled = end >= r.N; pop.hidden = true;
    r.o.onPage(at, r.N);
  }
  async function turn(d) {
    var r = R; if (!r || !r.doc || r.busy) return;
    var l = left(), st = r.two ? 2 : 1, t = l + d * st;
    if (t > r.N || (r.two ? t < 0 : t < 1)) return;
    if (reduced() || !r.two) { r.n = Math.max(1, t); put(); q('.slr-sc').scrollTop = 0; return; }
    r.busy = true;
    var front = page(d > 0 ? l + 1 : l), back = page(d > 0 ? t : t + 1), under = page(d > 0 ? t + 1 : t);
    await Promise.race([Promise.all([back.ok, under.ok]), new Promise(function (z) { setTimeout(z, 900); })]);
    if (R !== r) return;
    var bk = q('.slr-bk'); if (!bk) { r.busy = false; return; }
    function copy(o) {
      var c = document.createElement('canvas'), g; c.width = (o.cv && o.cv.width) || 2; c.height = (o.cv && o.cv.height) || 2; g = c.getContext('2d');
      if (o.cv && o.cv.width) g.drawImage(o.cv, 0, 0); else { g.fillStyle = '#F2EDE0'; g.fillRect(0, 0, 9, 9); }
      return c;
    }
    var leaf = document.createElement('div'); leaf.className = 'slr-leaf';
    leaf.style.cssText = 'width:' + r.w + 'px;' + (d > 0 ? 'left:' + r.w + 'px;transform-origin:0 50%' : 'left:0;transform-origin:100% 50%');
    [front, back].forEach(function (o) { var x = document.createElement('div'); x.appendChild(copy(o)); leaf.appendChild(x); });
    bk.appendChild(leaf); front.e.replaceWith(side(under.e, d > 0 ? 'r' : 'l'));
    try { await leaf.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(' + (-180 * d) + 'deg)' }], { duration: 640, easing: 'cubic-bezier(.45,.05,.3,1)' }).finished; } catch (e) { /* closed mid-turn */ }
    r.busy = false; if (R !== r) return; r.n = Math.max(1, t); put();
  }
  function jump(n) { if (R && R.doc) { R.n = clamp(Math.round(n) || 1, 1, R.N); put(); } }
  function zoom(k) { if (R && R.doc) { R.zoom = clamp(R.zoom * k, .6, 3); lay(); } }

  async function onFind(e) {
    if (e.key !== 'Enter' || !R || !R.doc) return;
    e.preventDefault();
    var r = R, w = e.target.value.trim().toLowerCase(); r.find = w;
    function repaint() { r.cache.forEach(function (o) { if (o.cv) hits(o); }); }
    if (!w) { repaint(); return; }
    var from = left() + (r.last === w ? (r.two ? 2 : 1) : 0); r.last = w;
    for (var i = 0; i < r.N; i++) {
      var n = ((from - 1 + i) % r.N + r.N) % r.N + 1;
      if (r.text[n] == null) r.text[n] = (await (await r.doc.getPage(n)).getTextContent()).items.map(function (x) { return x.str; }).join(' ').toLowerCase();
      if (R !== r) return;
      if (r.text[n].indexOf(w) !== -1) { jump(n); repaint(); r.api.toast(T('found', 'Found on page {{n}}. Press Enter for the next one.', { n: n })); return; }
    }
    r.api.toast(T('nofind', '“{{w}}” is not in this file.', { w: w }));
  }

  /* selected text: highlight, note, question */
  function selected() {
    if (!R || !R.doc) return;
    var s = getSelection(), t = String(s).replace(/\s+/g, ' ').trim();
    if (!t || !s.rangeCount) { pop.hidden = true; return; }
    var range = s.getRangeAt(0), from = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement, e = from && from.closest('.slr-pp');
    if (!e || !node.contains(e) || !e.dataset.n) return;
    var b = e.getBoundingClientRect(), u = [];
    Array.from(range.getClientRects()).forEach(function (x) {
      if (x.width > 2 && x.height > 3 && x.height < b.height * .2 && x.left >= b.left - 2 && x.right <= b.right + 2 && !u.some(function (z) { return Math.abs(z.top - x.top) < 3 && Math.abs(z.left - x.left) < 3; })) u.push(x);
    });
    if (!u.length) return;
    function pc(v) { return Math.round(v * 100) / 100; }
    picked = { n: +e.dataset.n, t: t.slice(0, 400), r: u.slice(0, 30).map(function (x) { return [pc((x.left - b.left) / b.width * 100), pc((x.top - b.top) / b.height * 100), pc(x.width / b.width * 100), pc(x.height / b.height * 100)]; }) };
    pop.hidden = false;
    var w = pop.offsetWidth, x0 = u[0];
    pop.style.left = clamp(x0.left + x0.width / 2 - w / 2, 8, Math.max(8, innerWidth - w - 8)) + 'px';
    pop.style.top = (x0.top > 130 ? x0.top - 62 : u[u.length - 1].bottom + 10) + 'px';
  }
  function add(h) {
    if (R.hl.length >= 300) { R.api.toast(T('hl-max', 'This file has 300 highlights, the most it can hold. Remove one first.')); return false; }
    R.hl.push({ n: h.n, t: h.t, r: h.r, k: h.k }); var o = R.cache.get(h.n); if (o) marks(o); R.o.onHighlights(R.hl.slice()); count(); return true;
  }
  function clear() { getSelection().removeAllRanges(); pop.hidden = true; }
  function count() { var n = R.hl.length; q('.hb').textContent = n ? T('hls-n', 'Highlights {{n}}', { n: n }) : T('hls', 'Highlights'); }
  function onPick(e) {
    var k = e.target.getAttribute('data-h'); if (!k || !picked) return;
    var h = { n: picked.n, t: picked.t, r: picked.r, k: k }; clear();
    if (k === 'hl') { add(h); if (!q('.slr-pn').hidden) panel(); } else panel(h);
  }
  function panel(h) {
    var p = q('.slr-pn'), was = p.hidden, r = R; p.hidden = false; node.classList.add('panel'); q('.hb').setAttribute('aria-pressed', 'true');
    p.innerHTML = (h ? '<form><h2>' + esc(h.k === 'note' ? T('note', 'Make a note') : T('quiz', 'Make a question')) + '</h2>' +
      (h.k === 'note' ? '<blockquote>' + esc(h.t) + '</blockquote><label>' + esc(T('your-note', 'Your note')) + '<textarea name="a" rows="4" maxlength="4000"></textarea></label>'
        : '<label>' + esc(T('question', 'Question')) + '<textarea name="a" rows="2" maxlength="280" required placeholder="' + esc(T('question-ph', 'What should you be able to answer?')) + '"></textarea></label><label>' + esc(T('answer', 'Answer')) + '<textarea name="b" rows="4" maxlength="580" required>' + esc(h.t.slice(0, 580)) + '</textarea></label>') +
      '<div class="sl-ac"><button type="button" class="sl-btn" data-r="cancel">' + esc(R.api.T('cancel', 'Cancel')) + '</button><button class="sl-btn pri">' + esc(h.k === 'note' ? T('save-note', 'Save note') : T('save-q', 'Save question')) + '</button></div></form>' : '') +
      '<h2>' + esc(T('hls', 'Highlights')) + '</h2>' + (R.hl.length ? R.hl.map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) { return a.x.n - b.x.n; }).map(function (z) {
        var kind = z.x.k === 'note' ? T('p-note', 'Page {{n}}, note', { n: z.x.n }) : z.x.k === 'quiz' ? T('p-quiz', 'Page {{n}}, question', { n: z.x.n }) : T('p', 'Page {{n}}', { n: z.x.n });
        return '<div class="slr-row"><div><span>' + esc(kind) + '</span><button type="button" data-del="' + z.i + '">' + esc(T('remove', 'Remove')) + '</button></div><button type="button" data-go="' + (+z.x.n) + '">' + esc(String(z.x.t).slice(0, 180)) + '</button></div>';
      }).join('') : '<p>' + esc(T('none', 'Select text on a page to highlight it, write a note or make a question.')) + '</p>');
    if (was) lay();
    if (!h) return;
    var f = p.querySelector('form'); f.a.focus();
    f.addEventListener('submit', async function (e) {
      e.preventDefault();
      var a = f.a.value.trim(), b = f.b ? f.b.value.trim() : '', btn = f.querySelector('.pri');
      if (h.k === 'quiz' && (!a || !b)) return;
      btn.disabled = true;
      try {
        if (h.k === 'note') await r.o.onNote({ page: h.n, quote: h.t, text: a }); else await r.o.onQuestion({ page: h.n, quote: h.t, q: a, a: b });
        if (R !== r) return;
        add(h); r.api.toast(h.k === 'note' ? T('note-ok', 'Note saved to your Notes shelf.') : T('q-ok', 'Question saved. It is in Quiz me and in Test yourself for this file.')); panel();
      } catch (ex) { btn.disabled = false; r.api.toast(r.api.T('e.save', 'That didn’t save. Please try again.')); }
    });
  }
  function onClick(e) {
    var b = e.target.closest('button'); if (!b) return;
    var a = b.getAttribute('data-r');
    if (a === 'close') root.StudyReader.leave();
    else if (a === 'pv') turn(-1); else if (a === 'nx') turn(1);
    else if (a === 'in') zoom(1.25); else if (a === 'out') zoom(.8);
    else if (a === 'cancel') panel();
    else if (a === 'panel') { if (q('.slr-pn').hidden) panel(); else { q('.slr-pn').hidden = true; node.classList.remove('panel'); b.setAttribute('aria-pressed', 'false'); lay(); } }
    else if (b.hasAttribute('data-go')) jump(+b.getAttribute('data-go'));
    else if (b.hasAttribute('data-del')) { R.hl.splice(+b.getAttribute('data-del'), 1); R.cache.forEach(function (o) { if (o.cv) marks(o); }); R.o.onHighlights(R.hl.slice()); count(); panel(); }
  }
  var selT, sizeT;
  document.addEventListener('selectionchange', function () { if (R) { clearTimeout(selT); selT = setTimeout(selected, 260); } });
  addEventListener('resize', function () { if (R) { clearTimeout(sizeT); sizeT = setTimeout(lay, 180); } });
  document.addEventListener('keydown', function (e) {
    if (!R || document.querySelector('dialog[open]')) return;
    var typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
    if (e.key === 'Escape') { e.preventDefault(); if (!pop.hidden) clear(); else root.StudyReader.leave(); }
    else if (!typing && (e.key === 'ArrowRight' || e.key === 'PageDown')) { e.preventDefault(); turn(1); }
    else if (!typing && (e.key === 'ArrowLeft' || e.key === 'PageUp')) { e.preventDefault(); turn(-1); }
    else if (e.key === 'Tab') trap(e, node);
  });
  function trap(e, box) {
    var f = Array.from(box.querySelectorAll('button:not(:disabled),input,select,textarea,a[href]')).filter(function (x) { return x.offsetParent !== null || getComputedStyle(x).position === 'fixed'; });
    if (!f.length) return;
    var a = document.activeElement, first = f[0], last = f[f.length - 1];
    if (!box.contains(a)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  }
  // leave() is replaced by the library so that the phone's Back button and "Close book" do the same thing.
  root.StudyReader = { open: open, close: close, leave: close, isOpen: function () { return !!R; }, explain: function (e, api) { var r = R; R = R || { api: api }; var s = explain(e); R = r; return s; }, trap: trap };
})(window);
