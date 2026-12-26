/* PDFs and photos on the shared paper. Files are named by their fingerprint (SHA-256), so both sides
 * and the saved copy always mean the same file. Scripts, links and forms inside PDFs are never run. */
const Pdf = (() => {
  const BASE = 'vendor/pdfjs/6.5.438-legacy/', MAX = 25 * 1024 * 1024, PAGES = 100;
  const docs = new Map(), imgs = new Map(), big = new Map(), th = new Map(), bad = new Set(), lost = new Map(), packs = {};
  let lib, jobs = [], busy = false, cur = null, done = () => {}, ask = () => {};
  const PACK = { cMapUrl: 'pdf-cmaps.json', standardFontDataUrl: 'pdf-fonts.json', wasmUrl: 'pdf-wasm.json' };
  class Data { async fetch({ kind, filename }) { const d = await (packs[kind] ??= fetch(BASE + PACK[kind]).then((r) => { if (!r.ok) throw Error(PACK[kind]); return r.json(); })); if (!d[filename]) throw Error('Missing ' + filename); return Uint8Array.from(atob(d[filename]), (c) => c.charCodeAt(0)); } }
  async function load() { if (!lib) { const l = await import(new URL(BASE + 'pdf.min.js', document.baseURI).href); l.GlobalWorkerOptions.workerSrc = new URL(BASE + 'pdf.worker.min.js', document.baseURI).href; lib = l; } return lib; }
  const fail = (m) => Object.assign(Error(m), { plain: true });
  const isPdf = (b) => new TextDecoder('latin1').decode(b.subarray(0, 1024)).includes('%PDF-');

  // Makes a file usable on the paper; returns its page heights.
  async function register(hash, bytes, name) {
    if (!isPdf(bytes)) {
      let b; try { b = await createImageBitmap(new Blob([bytes])); } catch (e) { throw fail(RT('f-type', '{{name}} is not a PDF or a photo I can open.', { name })); }
      const k = Math.min(1, 2200 / b.width, Math.sqrt(12e6 / (b.width * b.height))), c = document.createElement('canvas');
      c.width = Math.max(1, b.width * k); c.height = Math.max(1, b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      imgs.set(hash, c); lost.delete(hash); return { pages: [{ n: 0, h: tall(c.height / c.width) }], total: 1, type: 'image' };
    }
    if (!docs.has(hash)) {
      try { const l = await load(); docs.set(hash, await l.getDocument({ data: bytes.slice(), enableXfa: false, isEvalSupported: false, useWorkerFetch: false, BinaryDataFactory: Data, cMapPacked: true, cMapUrl: 'x/', standardFontDataUrl: 'x/', wasmUrl: 'x/' }).promise); }
      catch (e) {
        console.warn('PDF open failed:', e?.name, e?.message);
        throw fail(e?.name === 'PasswordException' ? RT('f-locked', '{{name}} has a password. Save a copy without it and add that.', { name }) : e?.name === 'InvalidPDFException' ? RT('f-damaged', '{{name}} is damaged and cannot be opened.', { name }) : RT('f-reason', '{{name}} could not be opened. Reason: {{reason}}', { name, reason: String(e?.message || e).slice(0, 140) }));
      }
    }
    lost.delete(hash); const doc = docs.get(hash), pages = [];
    for (let n = 1; n <= Math.min(doc.numPages, PAGES); n++) { let h = 1697; try { const v = (await doc.getPage(n)).getViewport({ scale: 1 }); h = tall(v.height / v.width); } catch (e) { /* drawn as a page that could not be shown */ } pages.push({ n, h }); }
    return { pages, total: doc.numPages, type: 'pdf' };
  }
  const tall = (r) => Math.max(60, Math.min(60000, 1200 * r));
  function check(file) { if (!file.size) throw fail(RT('f-empty', '{{name}} is empty.', { name: file.name })); if (file.size > MAX) throw fail(RT('f-big', '{{name}} is over 25 MB. Try a smaller version.', { name: file.name })); }

  const key = (p) => p.f + ':' + p.n;
  async function render(p, w) {
    const pg = await docs.get(p.f).getPage(p.n), v = pg.getViewport({ scale: 1 }), s = Math.min(w / v.width, Math.sqrt(12e6 / (v.width * v.height))), vp = pg.getViewport({ scale: s }), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
    const job = pg.render({ canvas: c, viewport: vp }); let t;
    try { await Promise.race([job.promise, new Promise((_, no) => t = setTimeout(() => { job.cancel(); no(Error('took too long')); }, 10000))]); } finally { clearTimeout(t); }
    pg.cleanup(); return c;
  }
  async function run() {
    if (busy) return; busy = true;
    while (jobs.length) {
      let i = jobs.findIndex((j) => j.p === cur && j.full); if (i < 0) i = 0;
      const j = jobs.splice(i, 1)[0]; if (j.full && j.p !== cur) continue;
      try { const c = await render(j.p, j.full ? 2000 : 300); if (j.full) { big.set(key(j.p), c); while (big.size > 4) big.delete(big.keys().next().value); } else th.set(key(j.p), c); }
      catch (e) { console.warn('PDF page failed:', e?.message); bad.add(key(j.p)); }
      done(j.p);
    }
    busy = false;
  }
  const want = (p, full) => { if (!docs.has(p.f)) return; const k = key(p); if (bad.has(k) || (full ? big : th).has(k) || jobs.some((j) => j.p === p && j.full === full)) return; jobs.push({ p, full }); run(); };
  function note(g, text, W, H) { g.fillStyle = '#53628c'; g.font = '600 34px Manrope,sans-serif'; g.textAlign = 'center'; g.fillText(text, W / 2, Math.min(H / 2, 300)); g.textAlign = 'left'; }
  function paper(g, p, W, H, full) {
    if (imgs.has(p.f)) { g.drawImage(imgs.get(p.f), 0, 0, W, H); return; }
    if (!docs.has(p.f)) { const l = lost.get(p.f); if (l === undefined) { lost.set(p.f, 0); ask(p.f); } note(g, l === 'none' ? RT('f-none', 'This file is not available right now') : l ? RT('f-pct', 'Getting the file, {{pct}}%', { pct: l }) : RT('f-get', 'Getting the file'), W, H); return; }
    const k = key(p); if (full) { cur = p; const b = big.get(k); if (b) { big.delete(k); big.set(k, b); } else want(p, true); }
    const c = (full && big.get(k)) || th.get(k) || big.get(k);
    if (c) g.drawImage(c, 0, 0, W, H); else note(g, bad.has(k) ? RT('f-page', 'This page could not be shown') : RT('f-load', 'Loading page'), W, H);
  }
  async function picture(p, w) { if (imgs.has(p.f)) return imgs.get(p.f); if (!docs.has(p.f)) return null; try { return await render(p, w); } catch (e) { return null; } }
  return { register, check, paper, want, picture, PAGES, has: (h) => docs.has(h) || imgs.has(h), state: (h, v) => lost.set(h, v), forget: (h) => lost.delete(h), ready: (p) => !p.f || imgs.has(p.f) || big.has(key(p)), set onready(f) { done = f; }, set onask(f) { ask = f; } };
})();
