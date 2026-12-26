/* UniSkilled classroom with a shared paper (page: classroom-next.html).
 * sync.js keeps the paper the same on both sides, link.js carries it, pdf.js opens files, draw.js draws. */
{
'use strict';
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(8))).map((x) => x.toString(16).padStart(2, '0')).join('');
const mmss = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600); return (h ? h + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'); };
const el = (tag, text, parent, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; if (parent) parent.append(n); return n; };
const first = (n) => String(n || '').trim().split(/\s+/)[0] || '', initial = (n) => (first(n)[0] || '?').toUpperCase();
const cv = $('#cv'), desk = $('#desk');

let cfg = null, room = null, doc = null, device = null, store = null, storeRev = 0;
let view = 'before', tool = 'pen', color = NAVY, zoom = 1, tab = 'plan', pageId = 'first', joinedAt = 0, left = false;
let pages = [], undo = [], redo = [], draft = null, laser = [], peerLaser = [], peerDraft = null, peerAt = null, peerCur = null, follow = false, clockGap = 0, unread = 0;
const files = new Map(); // fingerprint → { bytes, name } while the page is open
const peerName = () => first(room?.peer?.name || cfg?.other?.name) || RT('other', 'the other person');
const peerRole = () => cfg.me.role === 'tutor' ? 'student' : 'tutor';

let tt; function say(m, ms = 3500) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, ms); }

/* ── Pages: view objects that stay the same while their content changes ── */
const seenPage = new Map();
function refresh() {
  pages = doc.pages().map((r) => { let p = seenPage.get(r.id); if (!p) seenPage.set(r.id, p = { id: r.id, items: [] }); p.bg = r.bg; p.h = r.h; p.f = r.f; p.n = r.n; if (r.bg === 'code') { p.code = doc.codeOf(r.id); fitCode(p); } return p; });
  if (!pages.some((p) => p.id === pageId)) pageId = (pages.find((p) => p.id === last.board?.id) || pages[0]).id;
}
const load1 = (p) => { p.items = doc.items(p.id).map((r) => Object.assign({ key: r.key }, r.d)); };
const now = () => pages.find((p) => p.id === pageId) || pages[0], num = (p) => pages.indexOf(p);
const kind = (p) => p.bg === 'code' ? 'code' : p.f ? 'doc' : 'board', last = {};

let dirty = new Set(), queued = 0, struct = false;
function onDoc(keys, mine) {
  for (const k of keys) { const [t, a] = k.split(':'); if (t === 'p') struct = true; if (t === 'p' || t === 'i' || t === 'c') dirty.add(a); if (t === 'm' || t === 'w') dirty.add('#side'); if (t === 't') dirty.add('#turn'); }
  if (!queued) queued = requestAnimationFrame(flush);
  // Background tabs get no animation frames; the paper must still be up to date when saved.
  if (document.hidden) { cancelAnimationFrame(queued); flush(); }
  if (mine || view === 'lesson') saveSoon();
}
function flush() {
  queued = 0; const d = dirty, st = struct; dirty = new Set(); struct = false; const was = pageId; refresh();
  for (const p of pages) if (d.has(p.id) || (st && !p.loaded)) { p.loaded = true; load1(p); }
  if (view === 'lesson') { if (st) thumbs(); if (was !== pageId) go(pageId, true); else if (d.has(pageId) || st) { size(); keepCaret(); } for (const id of d) if (!st && pages.some((p) => p.id === id)) thumb(id); }
  if (d.has('#side')) side(); if (d.has('#turn')) turnShow();
}
const sync = () => { if (queued) { cancelAnimationFrame(queued); flush(); } };

/* ── My changes: each goes out at once and can be undone (only mine, never the other person's) ── */
const send = (ops) => room && room.sendPaper({ ops });
const hist = () => { $('[data-x=undo]').disabled = !undo.length; $('[data-x=redo]').disabled = !redo.length; };
function remember(u) { undo.push(u); if (undo.length > 200) undo.shift(); redo = []; hist(); }
function change(list, keep = true) {
  const recs = list.map(([k, d]) => { const from = doc.get(k), op = doc.set(k, d); return { op, k, from, v: op.v }; });
  send(recs.map((r) => r.op)); if (keep) remember({ page: pageId, recs: recs.map(({ k, from, v }) => ({ k, d: from, v })) }); return recs;
}
function step(a, b) {
  const u = a.pop(); if (!u) return; hist();
  if (u.code) { const r = doc.unsplice(u.code); send([r.op]); b.push({ page: u.page, code: r.back }); }
  else {
    // Skip anything the other person has changed since.
    const ok = u.recs.filter((r) => String(doc.ver(r.k)) === String(r.v));
    if (!ok.length) { hist(); return step(a, b); }
    const recs = ok.map((r) => { const from = doc.get(r.k), op = doc.set(r.k, r.d); return { op, k: r.k, d: from, v: op.v }; });
    send(recs.map((r) => r.op)); b.push({ page: u.page, recs: recs.map(({ k, d, v }) => ({ k, d, v })) });
    if (u.twin) b[b.length - 1].twin = 1;
  }
  sync(); if (u.page !== pageId && pages.some((p) => p.id === u.page)) go(u.page); hist();
}
const addItem = (d) => change([[`i:${pageId}:${uid()}`, d]]);
function addPages(list, after = pageId) {
  const pos = doc.slots(after, list.length), ids = list.map(() => uid());
  // The first page exists on both sides without a record; give it one so the order is clear.
  const start = !doc.get('p:first') && doc.keys('p:').length === 0 ? [['p:first', { pos: 1, h: H, bg: 'grid' }]] : [];
  if (start.length) { send([doc.set(...start[0])]); }
  change(list.map((d, i) => ['p:' + ids[i], { ...d, pos: pos[i] }])); sync(); return ids;
}
const blank = (code) => code ? { h: H, bg: 'code' } : { h: H, bg: 'grid' };

/* ── Files ── */
async function bytesOf(hash) {
  if (files.has(hash)) return files.get(hash);
  const f = device && await device.getFile(hash); if (f && f.bytes) { files.set(hash, f); return f; }
  return null;
}
async function openFile(hash, bytes, name) {
  if (!files.has(hash)) files.set(hash, { bytes, name });
  const r = await Pdf.register(hash, bytes, name || RT('this-file', 'This file')); if (device) device.putFile(hash, bytes, name);
  if (view === 'lesson') { draw(); pages.forEach((p) => { if (p.f === hash) thumb(p.id); }); } else if (view === 'after') after();
  return r;
}
const missing = new Set();
async function fetchFile(hash) {
  const f = await bytesOf(hash); if (f) return openFile(hash, f.bytes, f.name).catch(() => gone(hash));
  if (store) { const b = await store.getFile(hash).catch(() => null); if (b && await PaperLink.sha(b) === hash) return openFile(hash, b, '').catch(() => gone(hash)); }
  missing.add(hash); room.ask(hash);
}
function gone(hash) { Pdf.state(hash, 'none'); redrawFile(hash); }
const redrawFile = (hash) => { if (now()?.f === hash) draw(); };
Pdf.onask = fetchFile;
Pdf.onready = (p) => { if (view === 'after') return redo2(p); if (p.id === pageId) draw(); const r = $('#pages').getBoundingClientRect(), q = $(`#pages [data-i="${p.id}"]`)?.getBoundingClientRect(); if (q && q.bottom > r.top - 150 && q.top < r.bottom + 150 && q.right > r.left - 150 && q.left < r.right + 150) thumb(p.id); };
async function add(list) {
  list = [...list]; if (!list.length) return; const load = $('#load'); load.hidden = false; let at = null, opened = null, n = 0, cut = false; const notes = [];
  for (const f of list) {
    load.textContent = RT('opening', 'Opening {{name}}', { name: f.name });
    try {
      Pdf.check(f); const bytes = new Uint8Array(await f.arrayBuffer()), hash = await PaperLink.sha(bytes), r = await openFile(hash, bytes, f.name);
      const ids = addPages(r.pages.map((p) => ({ h: p.h, bg: 'plain', f: hash, n: p.n, name: f.name.slice(0, 200) })), at || pageId);
      at = ids[ids.length - 1]; opened ??= ids[0]; n += ids.length;
      if (r.total > r.pages.length) { cut = true; notes.push(RT('first-pages', '{{name}} has {{total}} pages. The first {{n}} were added.', { name: f.name, total: r.total, n: r.pages.length })); }
      keepFile(hash, bytes, r.type === 'pdf' ? 'application/pdf' : f.type || 'image/jpeg');
    } catch (e) { if (!e.plain) console.error(e); notes.push(e.plain ? e.message : RT('not-opened', '{{name}} could not be opened.', { name: f.name })); }
  }
  load.hidden = true; if (opened) go(opened);
  const added = opened && RT('added', { one: 'Page added.', other: '{{count}} pages added.' }, { count: n }); if (notes.length) say((added && !cut ? added + ' ' : '') + notes.join(' '), 7000); else if (opened) say(added);
}
$('#file').onchange = (e) => { add(e.target.files); e.target.value = ''; };
let over = 0; addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); $('#drop').hidden = view !== 'lesson'; clearTimeout(over); over = setTimeout(() => $('#drop').hidden = true, 250); } });
addEventListener('drop', (e) => { if (e.dataTransfer?.files.length) { e.preventDefault(); $('#drop').hidden = true; if (view === 'lesson') add(e.dataTransfer.files); } });

/* ── Saving: on this device straight away; with the lesson too once the database part is switched on ── */
let st1 = 0, st2 = 0, saving = false, unsaved = false;
function saveSoon() { unsaved = true; clearTimeout(st1); st1 = setTimeout(saveDevice, 700); if (store) { clearTimeout(st2); st2 = setTimeout(saveLesson, 4000); } }
const saveDevice = () => { clearTimeout(st1); return device ? device.save({ doc: doc.snapshot() }) : null; };
async function saveLesson() {
  if (!store || saving) return; saving = true; clearTimeout(st2); unsaved = false;
  try {
    for (let i = 0; i < 4; i++) {
      const rev = await store.save(storeRev, doc.snapshot()); if (rev !== null && rev !== undefined) { storeRev = rev; $('#saved').textContent = RT('saved', 'Saved'); break; }
      const d = await store.load(); if (d) { storeRev = d.rev; doc.apply(d.doc); }
    }
  } catch (e) { console.warn('saving with the lesson:', e.message); unsaved = true; $('#saved').textContent = RT('not-saved', 'Not saved yet'); clearTimeout(st2); st2 = setTimeout(saveLesson, 15000); }
  finally { saving = false; if (unsaved && !st2) saveSoon(); }
}
const keepFile = (h, b, type) => { if (store) store.putFile(h, b, type).catch((e) => console.warn('file not saved with the lesson:', e.message)); };
addEventListener('pagehide', () => { if (doc && view !== 'before') saveDevice(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && doc && view !== 'before') { saveDevice(); if (unsaved) saveLesson(); } });

/* ── Drawing the page ── */
function paint(c, pg, w, extra, full) {
  const h = ht(pg), d = Math.min(devicePixelRatio || 1, Math.sqrt(16e6 / (w * w * h / W))); c.style.aspectRatio = W + '/' + h; c.width = Math.max(1, Math.round(w * d)); c.height = Math.max(1, Math.round(w * d * h / W));
  const g = c.getContext('2d'); g.direction = 'ltr'; g.scale(c.width / W, c.height / h); // the paper reads the same on every language page
  if (pg.f) { g.fillStyle = '#fff'; g.fillRect(0, 0, W, h); Pdf.paper(g, pg, W, h, full); } else if (pg.bg === 'code') codePaper(g, pg); else { g.fillStyle = '#fff'; g.fillRect(0, 0, W, h); paper(g, pg.bg); }
  pg.items.forEach((t) => item(g, t)); if (extra) extra(g);
}
function trail(g, l) { const n = performance.now(); g.lineCap = 'round'; for (let i = 1; i < l.length; i++) { if (l[i].b) continue; g.globalAlpha = Math.max(0, 1 - (n - l[i].t) / 900); g.strokeStyle = '#ff2d55'; g.lineWidth = 9; g.beginPath(); g.moveTo(l[i - 1].x, l[i - 1].y); g.lineTo(l[i].x, l[i].y); g.stroke(); } g.globalAlpha = 1; }
let need = 0;
function draw() {
  if (need) return;
  need = requestAnimationFrame(() => {
    need = 0; if (view !== 'lesson') return; const w = cv.clientWidth, pg = now(); if (!w || !pg) return;
    paint(cv, pg, w, (g) => {
      if (draft) item(g, draft); if (peerDraft && peerDraft.p === pg.id) item(g, peerDraft.d);
      const n = performance.now(); laser = laser.filter((q) => n - q.t < 900); peerLaser = peerLaser.filter((q) => n - q.t < 900);
      trail(g, laser); if (peerLaser.length && peerLaser[0].p === pg.id) trail(g, peerLaser); if (laser.length || peerLaser.length) setTimeout(draw, 16);
    }, true);
  });
}
function size() {
  const w = desk.clientWidth, h = desk.clientHeight, pg = now(); if (!w || !pg) return;
  const p = ht(pg) / W, fit = Math.min(w - 8, (h - 10) / p), base = p > .95 ? Math.min(w - 8, 1000) : innerWidth < 641 ? Math.max(fit, Math.min(h / p, w * 1.7)) : fit, z = base * zoom;
  $('#sheet').style.width = z + 'px'; $('#sheet').style.height = z * p + 'px'; codebox(); draw(); cursor();
}
let seen = null;
function thumbs() {
  const b = $('#pages'); seen?.disconnect(); b.textContent = '';
  pages.forEach((p, i) => { const n = el('button', '', b); n.dataset.i = p.id; n.setAttribute('aria-label', RT('page-n', 'Page {{n}}', { n: i + 1 })); const c = el('canvas', '', n); c.style.aspectRatio = W + '/' + ht(p); });
  const a = el('button', '', b); a.id = 'add'; a.title = RT('add-page', 'Add a blank page'); a.setAttribute('aria-label', a.title); a.innerHTML = I.in;
  seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) thumb(e.target.dataset.i); }), { root: b, rootMargin: '150px' }); b.querySelectorAll('[data-i]').forEach((x) => seen.observe(x)); here(); where();
}
const slow = new Map();
function thumb(id) { if (slow.has(id)) return; slow.set(id, setTimeout(() => { slow.delete(id); const p = pages.find((q) => q.id === id), c = p && $(`#pages [data-i="${id}"] canvas`); if (!c) return; if (p.f) Pdf.want(p, false); paint(c, p, 110); }, 120)); }
function here() {
  const p = now(); last[kind(p)] = p; $$('#mode button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === kind(p))); $$('#pages [data-i]').forEach((b) => b.setAttribute('aria-current', b.dataset.i === pageId));
  const b = $(`#pages [data-i="${pageId}"]`), r = $('#pages'); if (b) { r.scrollTop = b.offsetTop - r.clientHeight / 2; r.scrollLeft = b.offsetLeft - r.clientWidth / 2; } $('[data-x=bin]').disabled = pages.length < 2;
}
let back = null;
function go(id, quiet) {
  if (!pages.some((p) => p.id === id)) return; if (id !== pageId) { finishType(); draft = null; drag = null; } pageId = id;
  const code = now().bg === 'code'; if (code && back === null) { back = tool; tool = 'text'; } else if (!code && back !== null) { tool = back; back = null; }
  tools(); size(); desk.scrollTo(0, 0); here(); where(); if (!quiet) room?.sendPaper({ l: 'at', p: id });
}
/* Moving to another page by hand stops following; "Go to ..." starts it again. */
const visit = (id) => { follow = id === peerAt; go(id); };
$('#pages').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'add') { const id = addPages([blank(kind(now()) === 'code')])[0]; visit(id); } else visit(b.dataset.i); };
$('#mode').onclick = (e) => { const k = e.target.closest('button')?.dataset.k; if (!k) return; if (!$('#faces').hidden) faces(false); if (kind(now()) === k) return; const p = pages.includes(last[k]) ? last[k] : pages.find((q) => kind(q) === k); if (p) visit(p.id); else if (k === 'doc') $('#file').click(); else visit(addPages([blank(k === 'code')])[0]); };
function where() {
  $$('#pages em').forEach((n) => n.remove()); const w = $('#where'), at = peerAt && pages.find((p) => p.id === peerAt); w.hidden = !at || peerAt === pageId || !room?.peer;
  if (at) { const b = $(`#pages [data-i="${peerAt}"]`); if (b) { const m = el('em', initial(room?.peer?.name), b, peerRole()); m.title = RT('is-here', '{{name}} is here', { name: peerName() }); } w.textContent = RT('go-to', 'Go to {{name}} on page {{n}}', { name: peerName(), n: num(at) + 1 }); }
}
$('#where').onclick = () => { follow = true; go(peerAt); };

/* ── Tools ── */
$('#pens').innerHTML = PEN.map((p, i) => `<button data-i="${i}" aria-label="${p[2]}" title="${p[2]}">${penArt(p[0], p[3] || p[1])}</button>`).join('');
const TL = [['file', RT('tool-file', 'Add a PDF or photo')], ['move', RT('tool-move', 'Move')], ['text', RT('tool-text', 'Write text')], ['arrow', RT('tool-arrow', 'Arrow')], ['box', RT('tool-box', 'Box')], ['oval', RT('tool-oval', 'Circle')], ['math', RT('tool-math', 'Write a formula')], ['graph', RT('tool-graph', 'Plot a graph')], ['undo', RT('tool-undo', 'Undo')], ['redo', RT('tool-redo', 'Redo')], ['out', RT('tool-out', 'Zoom out')], ['in', RT('tool-in', 'Zoom in')], ['bin', RT('tool-bin', 'Remove this page')]];
$('#tools').innerHTML = TL.map((t) => `<button data-x="${t[0]}" aria-label="${t[1]}" title="${t[1]}">${I[t[0]]}</button>`).join('');
function tools() { $$('#pens button').forEach((b, i) => { const p = PEN[i]; b.setAttribute('aria-pressed', tool === p[0] && (p[0] !== 'pen' || color === p[1])); }); $$('#tools button').forEach((b) => { if (['move', 'text', 'arrow', 'box', 'oval'].includes(b.dataset.x)) b.setAttribute('aria-pressed', tool === b.dataset.x); }); cv.style.cursor = { move: 'grab', text: 'text', erase: 'cell' }[tool] || 'crosshair'; codebox(); }
$('#pens').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const p = PEN[b.dataset.i]; tool = p[0]; if (p[0] === 'pen') color = p[1]; tools(); };
$('#tools').onclick = (e) => {
  const x = e.target.closest('button')?.dataset.x; if (!x) return;
  if (x === 'file') $('#file').click();
  else if (x === 'bin') { if (pages.length > 1) { const p = now(), next = pages[num(p) + 1] || pages[num(p) - 1]; change([['p:' + p.id, null]]); pageId = next.id; sync(); go(next.id); say(RT('page-removed', 'Page removed for both of you. Undo brings it back.')); } }
  else if (x === 'undo') step(undo, redo); else if (x === 'redo') step(redo, undo);
  else if (x === 'in' || x === 'out') { zoom = Math.max(.5, Math.min(4, zoom * (x === 'in' ? 1.25 : .8))); size(); }
  else if (x === 'math') { $('#gpop').hidden = true; $('#mpop').hidden = !$('#mpop').hidden; if (!$('#mpop').hidden) { mshow(true); $('#mf').focus(); } }
  else if (x === 'graph') { $('#mpop').hidden = true; $('#gpop').hidden = !$('#gpop').hidden; if (!$('#gpop').hidden) $('#gf').focus(); }
  else { tool = x; tools(); }
};

/* ── Pointer, pen and touch ── */
const r1 = (v) => Math.round(v * 10) / 10, at = (e) => { const r = cv.getBoundingClientRect(); return [r1((e.clientX - r.left) * W / r.width), r1((e.clientY - r.top) * W / r.width)]; };
let drag = null, two = null, pen = false, sent = 0, liveAt = 0; const pts = new Map(), pick = (x, y) => now().items.findLastIndex((t) => hit(t, x, y));
const live = (m) => room && room.sendLive(m), often = (ms) => { const n = performance.now(); if (n - liveAt < ms) return false; liveAt = n; return true; };
const mid = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
const drop = () => { if (draft) live({ l: 'x' }); draft = null; drag = null; };
cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'pen') pen = true; if (e.pointerType !== 'touch') return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { drop(); two = mid(); draw(); e.stopImmediatePropagation(); } });
cv.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (!two || pts.size < 2) return; const m = mid(), r = cv.getBoundingClientRect(), fx = (two.x - r.left) / r.width, fy = (two.y - r.top) / r.height; zoom = Math.max(.5, Math.min(4, zoom * m.d / two.d)); size(); const q = cv.getBoundingClientRect(); desk.scrollLeft += q.left + fx * q.width - m.x; desk.scrollTop += q.top + fy * q.height - m.y; two = m; });
for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, (e) => { pts.delete(e.pointerId); if (!pts.size) two = null; });
desk.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); zoom = Math.max(.5, Math.min(4, zoom * Math.exp(-e.deltaY / 300))); size(); }, { passive: false });
const pan = (e) => ({ id: e.pointerId, pan: [e.clientX, e.clientY, desk.scrollLeft, desk.scrollTop] });
cv.addEventListener('pointerdown', (e) => {
  if (e.button || drag || two) return; if (pen && e.pointerType === 'touch') { drag = pan(e); return; }
  const [x, y] = at(e), pg = now(); if (tool === 'text') { e.preventDefault(); pg.bg === 'code' ? $('#code').focus() : openType(x, y); return; }
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ } drag = { id: e.pointerId, x, y, page: pg.id };
  if (tool === 'pen' || tool === 'mark') { draft = { t: 'pen', c: tool === 'mark' ? '#ffd84d' : color, w: tool === 'mark' ? 30 : 4.5, p: [x, y], ...(tool === 'mark' ? { a: .5 } : {}) }; begin(); }
  else if (tool === 'laser') { laser.push({ x, y, t: performance.now(), b: 1 }); live({ l: 'z', p: pg.id, x, y, b: 1 }); }
  else if (tool === 'erase') { drag.cut = []; rub(x, y); }
  else if (tool === 'move') { const i = pick(x, y); if (i >= 0) { const t = pg.items[i]; drag.key = t.key; drag.from = doc.get(t.key); drag.v0 = doc.ver(t.key); } else drag = pan(e); }
  else { draft = { t: tool, c: color, w: 4.5, p: [x, y, x, y] }; begin(); }
  draw();
});
function begin() { sent = draft.p.length; live({ l: 'd', p: pageId, d: draft }); }
function rub(x, y) { const i = pick(x, y); if (i < 0) return; const t = now().items[i]; now().items.splice(i, 1); drag.cut.push(...change([[t.key, null]], false)); }
const moved = (t, dx, dy) => { const c = { ...t }; delete c.key; delete c.end; delete c.box; if (c.p) c.p = c.p.map((v, i) => r1(v + (i % 2 ? dy : dx))); else { c.x = r1(c.x + dx); c.y = r1(c.y + dy); } return c; };
cv.addEventListener('pointermove', (e) => {
  if (two) return; const [x, y] = at(e);
  if (!drag && tool !== 'laser' && e.pointerType !== 'touch' && often(45)) live({ l: 'c', p: pageId, x, y });
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.pan) { desk.scrollLeft = drag.pan[2] - (e.clientX - drag.pan[0]); desk.scrollTop = drag.pan[3] - (e.clientY - drag.pan[1]); return; }
  if (draft?.t === 'pen') {
    const c = e.getCoalescedEvents?.() || []; for (const q of c.length ? c : [e]) { const [a, b] = at(q), n = draft.p.length; if (Math.hypot(a - draft.p[n - 2], b - draft.p[n - 1]) >= 1) draft.p.push(a, b); }
    if (often(35) && draft.p.length > sent) { live({ l: 'a', n: sent, a: draft.p.slice(sent) }); sent = draft.p.length; }
    if (draft.p.length > 12000) { const d = draft; addItem(d); draft = { ...d, p: d.p.slice(-2) }; begin(); }
  } else if (draft) { draft.p[2] = x; draft.p[3] = y; if (often(35)) live({ l: 'd', p: pageId, d: draft }); }
  else if (tool === 'laser') { laser.push({ x, y, t: performance.now() }); if (often(25)) live({ l: 'z', p: pageId, x, y }); }
  else if (tool === 'erase') rub(x, y);
  else if (drag.key) { const d = moved(drag.from, x - drag.x, y - drag.y), i = now().items.findIndex((t) => t.key === drag.key); drag.to = d; if (i >= 0) now().items[i] = { key: drag.key, ...d }; if (often(70)) { drag.any = true; change([[drag.key, d]], false); } }
  draw();
});
function up(e) {
  if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null;
  if (draft) { const q = draft, p = q.p; draft = null; if (e.type === 'pointerup' && (q.t === 'pen' || Math.hypot(p[2] - p[0], p[3] - p[1]) > 8)) addItem(q); else live({ l: 'x' }); }
  if (d.cut?.length) remember({ page: pageId, recs: d.cut.map(({ k, from, v }) => ({ k, d: from, v })) });
  if (d.to) { const [r] = change([[d.key, d.to]], false); remember({ page: pageId, recs: [{ k: d.key, d: d.from, v: r.v }] }); }
  sync(); draw();
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => live({ l: 'c', p: '' }));
function finishType() { $('#type')?.blur(); }
function openType(x, y) {
  const old = $('#type'); if (old) { old.blur(); return; } const k = cv.clientWidth / W, page = pageId, n = document.createElement('input'); n.id = 'type'; n.type = 'text'; n.maxLength = 400; n.setAttribute('aria-label', RT('text', 'Text')); n.style.cssText = `left:${x * k}px;top:${y * k - 26}px;font-size:${Math.max(16, 44 * k)}px;color:${color}`;
  let over1 = false; const c = color, fin = (keep) => { if (over1) return; over1 = true; const v = n.value.trim(); n.remove(); if (keep && v) change([[`i:${page}:${uid()}`, { t: 'text', x, y: y + 14, v, c, s: 44 }]]); };
  n.onblur = () => fin(true); n.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') fin(true); if (e.key === 'Escape') fin(false); }; $('#sheet').append(n); n.focus();
}
addEventListener('keydown', (e) => { if (/INPUT|TEXTAREA/.test(e.target.tagName) && e.target.id !== 'code' || view !== 'lesson') return; const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? step(redo, undo) : step(undo, redo); } if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); step(redo, undo); } });

/* ── Graphs and formulas ── */
$('#gpop').onsubmit = (e) => {
  e.preventDefault();
  try { const f = $('#gf').value, fn = parse(f), a = +$('#g0').value, b = +$('#g1').value; if (!(b > a)) throw Error(RT('g-range', 'The second x value has to be larger than the first.')); let ok = 0; for (let i = 0; i < 50; i++) ok += isFinite(fn(a + (b - a) * i / 49)); if (!ok) throw Error(RT('g-empty', 'That has no values in this range.')); let k = 1, p; for (k of [1, .8, .62, .5]) if ((p = free(now(), 660 * k, 430 * k, true))) break; if (!p) { k = .62; p = free(now(), 660 * k, 430 * k); } addItem({ t: 'graph', x: p[0], y: p[1], w: 660 * k, h: 430 * k, f: [f], a, b }); $('#gerr').textContent = ''; $('#gpop').hidden = true; tool = 'move'; tools(); show1(p[0], p[1], 660 * k, 430 * k); say(RT('g-drag', 'Drag the graph to place it.')); } catch (x) { $('#gerr').textContent = x.message; }
};
/* The empty spot nearest to the middle of what is on screen. */
function free(pg, w, h, only) {
  const q = W / cv.clientWidth, mx = (desk.scrollLeft + Math.min(desk.clientWidth, cv.clientWidth) / 2) * q, my = (desk.scrollTop + Math.min(desk.clientHeight, cv.clientHeight) / 2) * q, used = [];
  for (const t of pg.items) { if (t.t === 'text') used.push([t.x, t.y - t.s * .8, Math.max(t.end || 0, t.x + t.v.length * t.s * .42), t.y + t.s * .35]); else if (t.t === 'math') { const b = t.box || [200, 40, 15]; used.push([t.x, t.y - b[1], t.x + b[0], t.y + b[2]]); } else if (t.t === 'graph') used.push([t.x, t.y, t.x + t.w, t.y + t.h]); else for (let i = 0; i < t.p.length; i += 2) { const j = i + 2 < t.p.length ? i + 2 : i; used.push([Math.min(t.p[i], t.p[j]), Math.min(t.p[i + 1], t.p[j + 1]), Math.max(t.p[i], t.p[j]), Math.max(t.p[i + 1], t.p[j + 1])]); } }
  let best = null, far = 1e9; for (let y = 24; y + h < ht(pg) - 20; y += 16) for (let x = 60; x + w < W - 20; x += 20) { const n = Math.hypot(x + w / 2 - mx, y + h / 2 - my); if (n < far && !used.some((u) => x < u[2] + 14 && x + w > u[0] - 14 && y < u[3] + 10 && y + h > u[1] - 10)) { far = n; best = [x, y]; } }
  if (!best && only) return null;
  return (best || [Math.max(20, Math.min(W - w - 20, mx - w / 2)), Math.max(20, Math.min(ht(pg) - h - 20, my - h / 2))]).map(r1);
}
function show1(x, y, w, h) { const z = cv.clientWidth / W, L = x * z, R = L + w * z, P = y * z, Q = P + h * z; if (R > desk.scrollLeft + desk.clientWidth - 12 || L < desk.scrollLeft) desk.scrollLeft = (L + R - desk.clientWidth) / 2; if (Q > desk.scrollTop + desk.clientHeight - 12 || P < desk.scrollTop) desk.scrollTop = (P + Q - desk.clientHeight) / 2; }
function mshow(calm) {
  const c = $('#mprev'), w = c.clientWidth || 288, h = 96, d = devicePixelRatio || 1; c.width = w * d; c.height = h * d; const g = c.getContext('2d'); g.direction = 'ltr'; g.scale(d, d); if (calm === true && !$('#mf').value) { $('#merr').textContent = ''; return; }
  try { const n = mtree($('#mf').value); let b = mlay(g, n, 30); const k = Math.min(1, (w - 20) / b.w, (h - 12) / (b.a + b.d)); b = mlay(g, n, 30 * k); g.fillStyle = g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; b.draw((w - b.w) / 2, (h + b.a - b.d) / 2); $('#merr').textContent = ''; return n; } catch (x) { $('#merr').textContent = x.message; }
}
$('#mf').oninput = mshow;
$('#mpop').onsubmit = (e) => { e.preventDefault(); const n = mshow(); if (!n) return; const b = mlay(cv.getContext('2d'), n, 56), k = Math.max(.1, Math.min(1, 1060 / b.w)), p = free(now(), b.w * k, (b.a + b.d) * k); addItem({ t: 'math', x: p[0], y: r1(p[1] + b.a * k), v: $('#mf').value, c: color, s: 56 * k }); $('#mpop').hidden = true; tool = 'move'; tools(); show1(p[0], p[1], b.w * k, (b.a + b.d) * k); say(RT('m-drag', 'Drag the formula to place it.')); };

/* ── Code: both can type at once; each keeps their own cursor ── */
let caret = null, typedAt = 0, composing = false; const heldOps = [];
$('#code').addEventListener('compositionstart', () => composing = true);
$('#code').addEventListener('compositionend', () => { composing = false; $('#code').oninput(); if (heldOps.length) hooks.ops(heldOps.splice(0)); });
function codebox() {
  const n = $('#code'), p = now(), on = p?.bg === 'code' && tool === 'text'; n.hidden = !on; if (!on) return;
  const k = cv.clientWidth / W; if (n.dataset.page !== p.id) { n.dataset.page = p.id; caret = null; } n.style.cssText = `left:${CX * k}px;top:${CY * k}px;font-size:${codeSize(p) * k}px;line-height:${ROW * k}px`; if (n.value !== p.code) n.value = p.code;
}
/* Remember the characters around the cursor, so that text the other person adds does not move it. */
function holdCaret() { const n = $('#code'); if (n.hidden || document.activeElement !== n) { caret = null; return; } const t = doc.text(n.dataset.page).els.filter((e) => !e.x); caret = [n.selectionStart, n.selectionEnd].map((i) => i ? t[i - 1]?.id : ''); }
function keepCaret() { const n = $('#code'); if (!caret || n.hidden) return; const els = doc.text(n.dataset.page).els, pos = caret.map((id) => { if (!id) return 0; let c = 0; for (const e of els) { if (!e.x) c++; if (e.id === id) return c; } return c; }); if (document.activeElement === n) n.setSelectionRange(pos[0], pos[1]); caret = null; n.scrollLeft = n.scrollTop = 0; }
$('#code').oninput = () => {
  if (composing) return;
  const n = $('#code'), page = n.dataset.page; if (n.value.includes('\t')) { const c = n.selectionStart, a = (n.value.slice(0, c).match(/\t/g) || []).length * 3; n.value = n.value.replace(/\t/g, '    '); n.setSelectionRange(c + a, c + a); }
  const r = doc.edit(page, n.value, n.selectionStart); if (!r) return; send([r.op]);
  const u = undo[undo.length - 1], t = performance.now(); if (u && u.code && u.code.page === page && t - typedAt < 1000 && !r.back.put.length && !u.code.put.length) u.code.del.push(...r.back.del); else remember({ page, code: r.back }); redo = []; hist(); typedAt = t;
  const c = [n.selectionStart, n.selectionEnd]; sync(); n.setSelectionRange(c[0], c[1]); n.scrollLeft = n.scrollTop = 0;
};
$('#code').onkeydown = (e) => { const n = $('#code'); if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); document.execCommand('insertText', false, '    '); } else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); const l = n.value.slice(0, n.selectionStart).split('\n').pop(); document.execCommand('insertText', false, '\n' + l.match(/^ */)[0] + (/[:{]\s*$/.test(l) ? '    ' : '')); } else if (e.key === 'Escape') n.blur(); };

/* ── The other person: pointer, unfinished lines, page ── */
let curT = 0;
function cursor() { const c = $('#cur'), on = peerCur && peerCur.p === pageId && view === 'lesson'; c.hidden = !on; if (!on) return; const k = cv.clientWidth / W; c.style.transform = `translate(${peerCur.x * k}px,${peerCur.y * k}px)`; }
const okN = (v) => typeof v === 'number' && Math.abs(v) < 1e5;
function onLive(m) {
  if (m.l === 'c') { peerCur = m.p && okN(m.x) && okN(m.y) ? m : null; cursor(); clearTimeout(curT); curT = setTimeout(() => { peerCur = null; cursor(); }, 5000); }
  else if (m.l === 'd') { const d = PaperSync.clean('i:a:b', m.d); peerDraft = d ? { p: String(m.p), d } : null; draw(); }
  else if (m.l === 'a' && peerDraft && Array.isArray(m.a) && m.a.length < 5000 && m.a.every(okN)) { if (m.n === peerDraft.d.p.length && m.n < 40000) peerDraft.d.p.push(...m.a); peerCur = { p: peerDraft.p, x: m.a[m.a.length - 2], y: m.a[m.a.length - 1] }; cursor(); draw(); }
  else if (m.l === 'x') { peerDraft = null; draw(); }
  else if (m.l === 'z' && okN(m.x) && okN(m.y)) { if (peerLaser.length && peerLaser[0].p !== m.p) peerLaser = []; peerLaser.push({ p: m.p, x: m.x, y: m.y, t: performance.now(), b: m.b }); peerCur = null; cursor(); draw(); }
  else if (m.l === 'at' && typeof m.p === 'string') { peerAt = m.p; if (follow && !drag && !$('#type') && view === 'lesson') { sync(); go(peerAt, true); } where(); }
  else if (m.l === 'tm' && Number.isFinite(m.t)) clockGap = cfg.me.role === 'tutor' ? 0 : m.t - Date.now();
}
const hooks = {
  snapshot: () => doc.snapshot(),
  // The code box must match the paper before the next key is pressed, so changes are shown at once.
  ops(ops) { if (composing) { heldOps.push(...(Array.isArray(ops) ? ops : [])); return; } sync(); holdCaret(); const ch = doc.apply(ops); if (ch.some((k) => k.startsWith('i:'))) peerDraft = null; if (ch.includes('c:' + pageId)) sync(); },
  live: onLive,
  open() { room.sendPaper({ l: 'tm', t: Date.now() }); room.sendPaper({ l: 'at', p: pageId }); missing.forEach((h) => room.ask(h)); },
  closed() { peerCur = peerDraft = null; peerLaser = []; cursor(); draw(); },
  bytes: bytesOf,
  progress(h, pct) { Pdf.state(h, pct); redrawFile(h); },
  file(h, bytes, name) { missing.delete(h); openFile(h, bytes, name).catch((e) => { gone(h); console.warn(e.message); }); },
  missing(h) { if (!Pdf.has(h)) gone(h); },
};

/* ── Your turn: the tutor starts it, both see the clock ── */
const turnLeft = () => { const t = doc.get('t'); return t ? Math.min(t.sec, Math.ceil((t.end - Date.now() - clockGap) / 1000)) : 0; };
let turnKey = '';
function turnShow() {
  const t = doc.get('t'), b = $('#turn'), tutor = cfg.me.role === 'tutor'; b.hidden = !tutor && !t; document.body.classList.toggle('hasturn', !b.hidden); b.classList.toggle('on', !!t); b.textContent = t ? RT('turn-done', 'Done {{time}}', { time: mmss(turnLeft()) }) : RT('your-turn', 'Your turn');
  const k = t ? t.p : ''; if (k !== turnKey) { turnKey = k; if (t && !tutor && turnLeft() > 0 && view === 'lesson') { sync(); if (pages.some((p) => p.id === t.p)) { follow = false; go(t.p); } if (!['pen', 'mark'].includes(tool)) { tool = 'pen'; tools(); } say(RT('turn-start', 'Your turn. {{name}} sees what you write.', { name: peerName() })); } if (!t && view === 'lesson') say(RT('turn-over', 'The turn is over. It is in Saved moments.')); }
}
function endTurn() { const t = doc.get('t'); if (!t) return; change([['t', null], ['m:' + uid(), { s: elapsed(), p: t.p, v: RT('turn-moment', 'Your turn: {{q}}', { q: t.q }) }]], false); }
$('#turn').onclick = () => { if (doc.get('t')) return endTurn(); const p = $('#turnpop'), r = $('#turn').getBoundingClientRect(); p.hidden = !p.hidden; p.style.top = r.bottom + 8 + 'px'; if (document.dir === 'rtl') p.style.left = Math.max(16, r.left) + 'px'; else p.style.right = Math.max(16, innerWidth - r.right) + 'px'; };
$('#turnpop').onclick = (e) => { const m = +e.target.dataset.m; if (!m) return; const q = $('#tq').value.trim() || RT('solve', 'Solve this one'), id = addPages([blank()])[0]; change([[`i:${id}:q`, { t: 'text', x: 70, y: 92, v: q, c: RED, s: 56 }], ['t', { q, sec: m * 60, end: Date.now() + m * 60000, p: id }]], false); $('#turnpop').hidden = true; if (!$('#faces').hidden) faces(false); sync(); visit(id); };

/* ── Lesson, notes, chat ── */
const elapsed = () => { const s = Date.parse(cfg.lesson?.startsAt || ''); return Math.max(0, Math.round((Date.now() - (s && Date.now() >= s ? s : joinedAt || Date.now())) / 1000)); };
function side() {
  const mom = doc.keys('m:').map((k) => ({ k, ...doc.get(k) })).sort((a, b) => a.s - b.s);
  for (const id of ['#moms', '#moms2']) { const b = $(id); b.textContent = ''; if (!mom.length) el('p', RT('no-moments', 'Nothing saved yet.'), b, 'small'); mom.forEach((m) => { const n = el('button', '', b); el('b', mmss(m.s), n); el('span', m.v, n); if (id === '#moms') n.onclick = () => { if (pages.some((p) => p.id === m.p)) { visit(m.p); $('#panel').classList.remove('up'); } else say(RT('page-gone', 'That page was removed.')); }; else n.disabled = true; }); }
  const hw = doc.keys('w:').sort((a, b) => doc.recs.get(a).o[0] - doc.recs.get(b).o[0]); $('#hw').textContent = $('#todo').textContent = ''; if (!hw.length) { el('p', RT('no-hw', 'Nothing yet.'), $('#hw'), 'small'); el('p', RT('no-hw-after', 'No homework was added.'), $('#todo'), 'small'); }
  hw.forEach((k) => { const l = el('li', '', $('#hw')); el('span', doc.get(k).v, l); const x = el('button', '✕', l); x.setAttribute('aria-label', RT('hw-remove', 'Remove homework')); x.onclick = () => change([[k, null]]); el('p', doc.get(k).v, $('#todo')); });
}
function tabs() { $$('#tabs [data-t]').forEach((b) => b.setAttribute('aria-selected', b.dataset.t === tab)); $$('[data-p]').forEach((p) => p.hidden = p.dataset.p !== tab); if (chatSeen()) { unread = 0; badge(); $('[data-p=chat]').scrollTop = 1e9; } }
const chatSeen = () => tab === 'chat' && (innerWidth > 1080 || $('#panel').classList.contains('up'));
function badge() { for (const n of [$('#open'), $('[data-t=chat]')]) { n.querySelector('i')?.remove(); if (unread) el('i', String(unread), n); } }
$('#tabs').onclick = (e) => { const t = e.target.closest('button'); if (t?.id === 'shut') $('#panel').classList.remove('up'); else if (t) { tab = t.dataset.t; tabs(); } };
$('#momf').onsubmit = (e) => { e.preventDefault(); const v = $('#momi').value.trim() || RT('page-n', 'Page {{n}}', { n: num(now()) + 1 }); change([['m:' + uid(), { s: elapsed(), p: pageId, v }]], false); $('#momi').value = ''; say(RT('saved-both', 'Saved for both of you.')); };
$('#hwf').onsubmit = (e) => { e.preventDefault(); const v = $('#hwi').value.trim(); if (v) { change([['w:' + uid(), { v }]]); $('#hwi').value = ''; } };
const noteKey = () => 'us-notes:' + (cfg.sessionId || cfg.room) + ':' + cfg.me.id;
$('#notes').oninput = () => { try { localStorage.setItem(noteKey(), $('#notes').value); } catch (e) { say(RT('notes-fail', 'Your notes could not be kept on this device.')); } };
const msgs = $('#msgs'), bottom = () => { $('[data-p=chat]').scrollTop = 1e9; }, bump = () => { if (!chatSeen()) { unread++; badge(); } };
const sys = (t) => { el('p', t, msgs, 'sys'); bottom(); };
$('#chatf').onsubmit = (e) => { e.preventDefault(); const v = $('#chati').value; if (room.sendChat(v)) $('#chati').value = ''; else if (v.trim()) say(RT('chat-later', 'You can write once {{name}} is connected.', { name: peerName() })); };
$('#clip').innerHTML = I.file; $('#clip').onclick = () => $('#cfile').click(); $('#cfile').onchange = (e) => { for (const f of e.target.files) { const r = room.sendFile(f); if (!r.ok) say(r.error, 5000); } e.target.value = ''; };
const mb = (n) => n >= 1048576 ? RT('mb', '{{n}} MB', { n: (n / 1048576).toFixed(1) }) : RT('kb', '{{n}} KB', { n: Math.max(1, Math.round(n / 1024)) }), cards = new Map(), urls = [];
function card(d) { let c = cards.get(d.id); if (!c) { c = el('div', '', msgs, 'fil' + (d.mine ? ' me' : '')); el('b', d.name, c); const s = el('span', '', c); const p = el('progress', '', c); p.max = 100; cards.set(d.id, c); c.s = s; c.p = p; if (!d.mine) bump(); } if (d.size) { c.p.value = d.done / d.size * 100; c.s.textContent = d.mine ? RT('sending', '{{size}}, sending', { size: mb(d.size) }) : RT('receiving', '{{size}}, receiving', { size: mb(d.size) }); } bottom(); return c; }
function cardDone(d) { const c = card({ ...d, done: d.size }), u = URL.createObjectURL(d.blob); urls.push(u); c.p.remove(); c.s.textContent = d.mine ? RT('sent', '{{size}}, sent', { size: mb(d.size) }) : mb(d.size); if (/^image\//.test(d.blob.type)) { const i = new Image(); i.alt = ''; i.src = u; c.prepend(i); } const r = el('div', '', c), a = el('a', RT('download', 'Download'), r); a.href = u; a.download = d.name; if (/^(image\/|application\/pdf)/.test(d.blob.type)) { const b = el('button', RT('put', 'Put on paper'), r); b.type = 'button'; b.onclick = () => add([new File([d.blob], d.name, { type: d.blob.type })]); } bottom(); }

/* ── Faces, camera, screen sharing ── */
const peerM = { mic: true, cam: true, screen: false };
function faces(on) { $('#faces').hidden = !on; $('#big').classList.toggle('on', on); $('#big').innerHTML = on ? I.paper : I.big; $('#big').dataset.l = on ? RT('l-paper', 'Paper') : RT('l-faces', 'Faces'); if (on) { $('#bigRemote').play?.().catch(() => {}); $('#bigSelf').play?.().catch(() => {}); } badge(); }
$('#big').onclick = () => faces($('#faces').hidden);
I.scr = svg('M3 5h18v11H3zM8 20h8M12 16v4M9 11l3-3 3 3M12 8v6'); $('#scr').innerHTML = I.scr; $('#open').innerHTML = I.open; $('#leave').innerHTML = I.leave; $('#big').innerHTML = I.big;
if (!navigator.mediaDevices?.getDisplayMedia) $('#scr').hidden = true;
$('#scr').onclick = async () => { await room.toggleScreen(); controls(); };
$('#open').onclick = () => { $('#panel').classList.toggle('up'); tabs(); };
function controls() {
  const mic = room.micOn, cam = room.camOn; $$('[data-c]').forEach((b) => { const on = b.dataset.c === 'mic' ? mic : cam; b.innerHTML = I[b.dataset.c + (on ? '' : 'no')]; b.classList.toggle('no', !on); b.setAttribute('aria-pressed', on); });
  const seenMe = cam || !!room.screen; $$('.me.tile,#precam').forEach((t) => { t.dataset.i = initial(cfg.me.name); t.classList.toggle('off', !seenMe); });
  $('#scr').classList.toggle('on', !!room.screen); $('#scr').dataset.l = room.screen ? RT('l-stop', 'Stop') : RT('l-share', 'Share'); for (const v of ['#selfVideo', '#bigSelf', '#preVideo']) { const n = $(v), s = room.screen || room.local; if (n.srcObject !== s) n.srcObject = s; n.classList.toggle('mirror', !room.screen); }
}
$$('[data-c]').forEach((b) => b.onclick = async (e) => { e.preventDefault(); if (!room?.local) return; const v = b.dataset.c === 'cam'; b.disabled = true; try { await (v ? room.toggleCam() : room.toggleMic()); $('#jalert').hidden = true; } catch (x) { const m = UsClassroom.mediaErrorText(x, v, !v); if (view === 'before') { $('#jalert').textContent = m; $('#jalert').hidden = false; } else say(m, 7000); } b.disabled = false; controls(); });
function remote() {
  const p = room.peer, ok = room.state === 'connected', vid = room.remote?.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted), w = $('#wait'), camOn = peerM.cam || peerM.screen;
  $$('.her.tile').forEach((t) => { t.dataset.i = initial(p?.name || cfg.other?.name); t.classList.toggle('off', ok && !(camOn && vid)); }); w.hidden = ok; w.textContent = '';
  if (!ok) { el('span', { waiting: RT('waiting-for', 'Waiting for {{name}}', { name: peerName() }), connecting: RT('connecting', 'Connecting'), reconnecting: RT('reconnecting', 'Reconnecting') }[room.state] || RT('waiting', 'Waiting'), w); if (cfg.backupLink && room.state !== 'connecting') { const a = el('a', RT('backup', 'Backup link'), w); a.href = cfg.backupLink; a.target = '_blank'; a.rel = 'noopener'; } }
  $$('.hername').forEach((n) => { n.hidden = !p; n.textContent = p ? p.name : ''; if (p && !peerM.mic) { const m = el('span', '', n, 'mute'); m.innerHTML = I.micno; m.style.cssText = 'position:static;background:none;padding:0'; } }); $('#cur span').textContent = peerName(); $('#cur').className = peerRole();
  const sh = !!(p && peerM.screen && ok); if (sh !== $('#faces').classList.contains('share')) { $('#faces').classList.toggle('share', sh); faces(sh); if (sh) say(RT('sharing', '{{name}} is sharing their screen.', { name: peerName() })); } where();
}
function net(k, t) { document.body.classList.toggle('weak', k === 'weak'); document.body.classList.toggle('lost', k === 'lost'); $('#nett').textContent = t; }
function onState(s) { if (s === 'connected') { net('', RT('good', 'Good')); if (!joinedAt) joinedAt = Date.now(); } else if (s === 'reconnecting') net('lost', RT('reconnecting', 'Reconnecting')); else net('lost', s === 'waiting' ? RT('waiting', 'Waiting') : s === 'connecting' ? RT('connecting', 'Connecting') : RT('left', 'Left')); if (s !== 'left') remote(); }
setInterval(async () => { if (view !== 'lesson' || room?.state !== 'connected') return; const s = await room.stats().catch(() => null); if (s && room.state === 'connected') net(s.rtt > .4 ? 'weak' : '', s.rtt > .4 ? RT('weak', 'Weak') : RT('good', 'Good')); }, 4000);
function onEvent(t, d) {
  switch (t) {
    case 'remote-stream': for (const v of ['#remoteVideo', '#bigRemote']) { const n = $(v); if (n.srcObject !== d) n.srcObject = d; n.play?.().catch(() => {}); } if (view === 'lesson') remote(); break;
    case 'media': case 'screen': controls(); break;
    case 'local-stream': for (const v of ['#selfVideo', '#bigSelf', '#preVideo']) $(v).srcObject = null; controls(); break;
    case 'peer-media': Object.assign(peerM, d); remote(); break;
    case 'peer-joined': Object.assign(peerM, { mic: true, cam: true, screen: false }); sys(RT('joined', '{{name}} joined', { name: d.name })); remote(); break;
    case 'peer-left': peerAt = null; sys(RT('has-left', '{{name}} left', { name: d.name })); remote(); break;
    case 'chat': { const p = el('p', d.text, msgs, d.mine ? 'me' : ''); p.dir = 'auto'; if (!d.mine) bump(); bottom(); break; }
    case 'file-progress': card(d); break; case 'file': cardDone(d); break;
    case 'file-failed': { const c = cards.get(d.id); if (c) { c.p.remove(); c.s.textContent = d.mine ? RT('not-sent', 'Not sent, the connection dropped. Please try again.') : RT('not-received', 'Not received, the connection dropped. Please try again.'); } break; }
    case 'error': if (view === 'before') { $('#jalert').textContent = d.message; $('#jalert').hidden = false; } else say(d.message, 6000); break;
    case 'state': onState(d); break;
  }
}

/* ── Attendance and clock (as in the current classroom) ── */
let att = null;
const beat = () => { if (cfg.mode === 'supabase') cfg.sb.rpc('classroom_heartbeat', { p_session_id: cfg.sessionId, p_connected: room.state === 'connected' }).then(({ error }) => { if (error) console.warn('attendance:', error.message); }); };
setInterval(() => {
  if (view !== 'lesson') return; const end = Date.parse(cfg.lesson?.endsAt || ''), start = Date.parse(cfg.lesson?.startsAt || ''), t = Date.now(), n = $('#clock');
  n.textContent = end && start ? (t < start ? RT('starts-in', 'Starts in {{time}}', { time: mmss((start - t) / 1000) }) : t < end ? RT('time-left', '{{time}} left', { time: mmss((end - t) / 1000) }) : RT('time-up', 'Time is up')) : joinedAt ? mmss((t - joinedAt) / 1000) : '';
  if (doc.get('t')) { turnShow(); if (turnLeft() <= 0 && (cfg.me.role === 'tutor' || turnLeft() < -5)) endTurn(); }
}, 1000);

/* ── After the lesson ── */
let keep = [];
function redo2(p) { const i = keep.indexOf(p), c = i >= 0 && $$('#thumbs canvas')[i]; if (c) paint(c, p, 400); }
function after() {
  refresh(); pages.forEach((p) => { p.loaded = true; load1(p); }); keep = pages.filter((p) => !p.f || p.n < 2 || p.items.length); const b = $('#thumbs'), more = pages.length - keep.length; b.textContent = '';
  keep.forEach((p) => { const n = el('button', '', b); n.setAttribute('aria-label', RT('page-n', 'Page {{n}}', { n: num(p) + 1 })); el('canvas', '', n); n.disabled = true; if (p.f) Pdf.want(p, false); redo2(p); });
  $('#more').textContent = more ? RT('more', { one: '{{count}} more PDF page without notes is in the download too.', other: '{{count}} more PDF pages without notes are in the download too.' }, { count: more }) : ''; $('#aftp').textContent = store ? RT('after-saved', 'Your pages are saved with this lesson. You can rejoin while the lesson is open.') : RT('after-device', 'Your pages are kept on this device for 14 days. Download them to keep them longer. You can rejoin while the lesson is open.'); side();
  if (cfg.mode === 'supabase' && cfg.me.role === 'student' && joinedAt && Date.now() - joinedAt > 3e5) { $('#rate').hidden = false; $('#rateq').textContent = RT('rate', 'How was your lesson with {{name}}?', { name: peerName() }); $('#stars').textContent = ''; [1, 2, 3, 4, 5].forEach((n) => { const a = el('a', '☆', $('#stars')); a.href = 'rate-lesson.html?session=' + encodeURIComponent(cfg.sessionId) + '&stars=' + n; a.setAttribute('aria-label', RT('stars', { one: '{{count}} star', other: '{{count}} stars' }, { count: n })); }); }
}
/* A small PDF writer: every page as a picture, with everything both of you wrote on it. */
async function download() {
  const b = $('#dl'), label = b.textContent; b.disabled = true;
  try {
    const enc = new TextEncoder(), parts = [], at = []; let len = 0; const put = (x) => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); len += u.length; }, obj = (n, x, data) => { at[n] = len; put(`${n} 0 obj\n${x}\n`); if (data) { put('stream\n'); put(data); put('\nendstream\n'); } put('endobj\n'); };
    put('%PDF-1.4\n'); const N = pages.length;
    for (let i = 0; i < N; i++) {
      b.textContent = RT('page-of', 'Page {{n}} of {{total}}', { n: i + 1, total: N }); const p = pages[i], h = ht(p), s = Math.min(1.5, Math.sqrt(9e6 / (W * h))), c = document.createElement('canvas'); c.width = Math.round(W * s); c.height = Math.round(h * s); const g = c.getContext('2d'); g.direction = 'ltr'; g.scale(c.width / W, c.height / h); g.fillStyle = '#fff'; g.fillRect(0, 0, W, h);
      if (p.f) { const m = await Pdf.picture(p, c.width); if (m) g.drawImage(m, 0, 0, W, h); } else if (p.bg === 'code') codePaper(g, p); else paper(g, p.bg); p.items.forEach((t) => item(g, t));
      const j = new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, 'image/jpeg', .86))).arrayBuffer()), pw = 595, ph = Math.round(pw * h / W), o = 3 + i * 3, draw1 = `q ${pw} 0 0 ${ph} 0 0 cm /I Do Q`;
      obj(o, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /I ${o + 2} 0 R >> >> /Contents ${o + 1} 0 R >>`); obj(o + 1, `<< /Length ${draw1.length} >>`, draw1); obj(o + 2, `<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.length} >>`, j); c.width = c.height = 0;
    }
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Count ${N} /Kids [${pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ')}] >>`); const x = len, T = 3 + N * 3; put(`xref\n0 ${T}\n0000000000 65535 f \n` + Array.from({ length: T - 1 }, (_, i) => String(at[i + 1]).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${T} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`);
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob(parts, { type: 'application/pdf' })); a.href = u; a.download = RT('file-name', '{{subject}} pages', { subject: (cfg.lesson?.subject || RT('lesson', 'Lesson')).replace(/[^\p{L}\p{N} _-]/gu, '').trim() }) + '.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  } catch (e) { console.error(e); say(RT('dl-fail', 'The download did not work. Please try again.')); }
  b.disabled = false; b.textContent = label;
}
$('#dl').onclick = download; $('#rejoin').onclick = () => location.reload();

function show(v) { view = v; for (const k of ['before', 'lesson', 'after']) $('#' + k).hidden = k !== v; $('#right').style.visibility = v === 'lesson' ? '' : 'hidden'; for (const k of ['#gpop', '#mpop', '#turnpop']) $(k).hidden = true; $('#panel').classList.remove('up'); scrollTo(0, 0); }

/* ── Who am I, which lesson (the same server check as the current classroom) ── */
const OTHER_LANG = !!(window.I18N && I18N.lang !== 'en');
const when = (d, weekday) => { d = new Date(d); return I18N.date(d, { weekday, day: 'numeric', month: weekday }) + '، ' + I18N.time(d, { hour: '2-digit', minute: '2-digit' }); };
/* Stand-in names and the lesson time come from the server in English. */
function localise(L) {
  const own = { 'your tutor': 'your-tutor', 'your student': 'your-student', Tutor: 'tutor', Student: 'student' };
  for (const p of [cfg.other, cfg.me]) if (p && Object.hasOwn(own, p.name)) p.name = I18N.t('classroom.js.' + own[p.name], p.name);
  if (L.subject === 'Lesson') L.subject = RT('lesson', 'Lesson');
  if (L.startsAt && L.endsAt && !isNaN(new Date(L.startsAt))) L.when = when(L.startsAt, 'short') + '، ' + I18N.t('classroom.js.minutes', '{{n}} min', { n: Math.round((new Date(L.endsAt) - new Date(L.startsAt)) / 60000) });
}
async function loadConfig() {
  const q = new URLSearchParams(location.search), local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (q.get('test') && local) return { mode: 'local', room: q.get('test'), me: { id: q.get('role') || 'student', name: q.get('name') || 'Test', role: q.get('role') === 'tutor' ? 'tutor' : 'student' }, other: { name: q.get('other') || '' }, lesson: { subject: 'Test lesson' }, iceServers: [], dashboard: '#' };
  const id = q.get('session'); if (!id) throw Error(RT('no-lesson', 'This classroom link is missing the lesson. Open it from your lessons.'));
  const sb = window.supabase.createClient(USK_CONFIG.url, USK_CONFIG.anonKey), { data: s } = await sb.auth.getSession();
  if (!s.session) { location.href = 'signin.html?redirect=' + encodeURIComponent('classroom-next.html' + location.search); throw Error('redirect'); }
  const token = await window.usFreshToken(sb), res = await fetch(USK_CONFIG.url + '/functions/v1/classroom-join', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ session_id: id }) }), d = await res.json().catch(() => null);
  if (!res.ok || !d || d.error) {
    // Other languages: the opening time in the reader's language and time zone; other server messages are looked up in common.json.
    if (OTHER_LANG && d?.opens_at) throw Error(I18N.t('classroom.js.opens-at', 'The classroom opens 10 minutes before your lesson, at {{time}}.', { time: when(d.opens_at, 'long') }));
    const m = d?.error || 'The classroom could not be opened. Please try again.'; throw Error(OTHER_LANG ? I18N.server(m) : m);
  } sb.realtime.setAuth(token); return { mode: 'supabase', sb, ...d };
}
function meter(stream) { const t = stream.getAudioTracks()[0]; if (!t) return; try { const c = new (window.AudioContext || window.webkitAudioContext)(), a = c.createAnalyser(); a.fftSize = 256; c.createMediaStreamSource(new MediaStream([t])).connect(a); const b = new Uint8Array(a.frequencyBinCount), bars = $$('#lvl i'); $('#lvl').hidden = false; (function f() { if (view !== 'before') { c.close(); return; } a.getByteFrequencyData(b); const l = (t.enabled ? b.reduce((x, y) => x + y, 0) / b.length : 0) / 60; bars.forEach((n, i) => n.style.height = Math.max(3, Math.min(16, (l - i * .18) * 30)) + 'px'); requestAnimationFrame(f); })(); } catch (e) { /* no level meter in this browser */ } }

async function start() {
  try { cfg = await loadConfig(); } catch (e) { if (e.message === 'redirect') return; $('#jt').textContent = RT('closed', 'The classroom is not open'); $('#jp').textContent = e.message; $('#precam').hidden = $('#joinb').hidden = $('#jnote').hidden = true; $('.join').style.gridTemplateColumns = '1fr'; $('.join').style.maxWidth = '560px'; $('#jlinks').hidden = false; return; }
  const L = cfg.lesson || {}; if (OTHER_LANG) localise(L); $('#ttl').textContent = L.subject || RT('lesson', 'Lesson'); $('#sub').textContent = cfg.other?.name ? RT('with', 'with {{name}}', { name: cfg.other.name }) : ''; $('#jt').textContent = cfg.other?.name ? RT('lesson-with', 'Your lesson with {{name}}', { name: cfg.other.name }) : RT('ready', 'Ready to join?');
  [[RT('subject', 'Subject'), L.subject], [RT('time', 'Time'), L.when], [RT('join-as', 'You join as'), cfg.me.role === 'tutor' ? RT('tutor', 'Tutor') : RT('student', 'Student')]].forEach(([a, b]) => { if (!b) return; const r = el('div', '', $('#meta')); el('dt', a, r); el('dd', b, r); }); $('#meta').hidden = false;
  if (cfg.dashboard) $('#dash').href = cfg.dashboard; follow = cfg.me.role !== 'tutor';
  const lesson = cfg.sessionId || cfg.room; doc = new PaperSync.Doc(uid()); doc.onchange = onDoc;
  if (window.indexedDB) { device = PaperLink.deviceStore(lesson + ':' + cfg.me.id); const d = await device.load(); if (d?.doc) doc.apply(d.doc); }
  store = cfg.mode === 'local' ? window.__usStore || null : PaperLink.supabaseStore(cfg.sb, lesson); // __usStore: localhost tests only
  if (store) try { const d = await store.load(); if (d) { storeRev = d.rev; doc.apply(d.doc); } } catch (e) { console.info('Pages are kept on this device only:', e.message); store = null; }
  try { $('#notes').value = localStorage.getItem(noteKey()) || ''; } catch (e) { /* storage blocked */ }
  refresh(); pages.forEach((p) => { p.loaded = true; load1(p); });
  room = new PaperLink.PaperRoom({ me: cfg.me, iceServers: cfg.iceServers?.length ? cfg.iceServers : undefined, onEvent, paper: hooks, makeTransport: (me) => cfg.mode === 'local' ? UsClassroom.localTransport(cfg.room, me) : UsClassroom.supabaseTransport(cfg.sb, cfg.room, me) });
  if (cfg.mode === 'local') window.__us = { room, doc, get pages() { return pages; }, get page() { return pageId; } };
  await room.startMedia(); controls(); meter(room.local); $('#joinb').disabled = false;
}
$('#joinf').onsubmit = async (e) => {
  e.preventDefault(); if (!room) return; const b = $('#joinb'); b.disabled = true; b.textContent = RT('joining', 'Joining');
  try { await room.join(); } catch (x) { b.disabled = false; b.textContent = RT('join', 'Join lesson'); $('#jalert').textContent = RT('join-failed', 'Could not connect to the classroom. Check your internet connection and try again.'); $('#jalert').hidden = false; return; }
  show('lesson'); $('#bigSelf').srcObject = $('#selfVideo').srcObject = room.local; beat(); clearInterval(att); att = setInterval(beat, 30000);
  controls(); remote(); tools(); hist(); side(); tabs(); turnShow(); thumbs(); go(pageId); if (document.fonts) document.fonts.load('600 40px Caveat').then(() => { draw(); pages.forEach((p) => thumb(p.id)); });
};
$('#leave').onclick = async () => { if (left) return; left = true; finishType(); sync(); room.leave(); clearInterval(att); if (cfg.mode === 'supabase') { beat(); cfg.sb.rpc('classroom_leave', { p_session_id: cfg.sessionId }).then(() => {}); } saveDevice(); if (store) saveLesson(); show('after'); after(); };
$('#right').style.visibility = 'hidden'; const ro = new ResizeObserver(() => { if (view === 'lesson') size(); }); ro.observe(desk); start();
}
