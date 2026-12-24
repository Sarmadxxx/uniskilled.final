/* Shared paper: the document both people edit at the same time.
 *
 * Every change is a small message ("op"). Ops may arrive late, twice or in a different order after a
 * reconnection; both sides still end up with exactly the same paper:
 *   - pages, drawings, moments, homework: one record each. The newest version of a record wins.
 *   - code: every character has its own id, so two people can type in the same file at once.
 * Plain logic without the page or the network, so it can be tested on its own (tests/site). */
(function (root) {
  'use strict';
  const newer = (a, b) => a[0] !== b[0] ? a[0] > b[0] : a[1] > b[1];
  const LIMIT = { records: 20000, code: 30000, text: 2000, points: 40000 };

  // ── What the other side sends is checked before it is used ──
  const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
  const str = (v, n) => typeof v === 'string' && v.length <= n;
  const colour = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  const XY = (v) => num(v, -1e5, 1e5);
  const idOk = (v) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);
  const hashOk = (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
  function cleanItem(d) {
    if (!d || typeof d !== 'object') return null;
    if (d.t === 'text' || d.t === 'math') return XY(d.x) && XY(d.y) && num(d.s, 4, 400) && colour(d.c) && str(d.v, 400) ? { t: d.t, x: d.x, y: d.y, s: d.s, c: d.c, v: d.v } : null;
    if (d.t === 'graph') return XY(d.x) && XY(d.y) && num(d.w, 20, 3000) && num(d.h, 20, 3000) && num(d.a, -1e6, 1e6) && num(d.b, -1e6, 1e6) && d.b > d.a && Array.isArray(d.f) && d.f.length <= 4 && d.f.every((f) => str(f, 300))
      ? { t: 'graph', x: d.x, y: d.y, w: d.w, h: d.h, a: d.a, b: d.b, f: [...d.f] } : null;
    if (['pen', 'arrow', 'box', 'oval'].includes(d.t)) {
      if (!Array.isArray(d.p) || d.p.length < 2 || d.p.length % 2 || d.p.length > LIMIT.points || !d.p.every(XY) || !num(d.w, 0.5, 80) || !colour(d.c)) return null;
      if (d.t !== 'pen' && d.p.length !== 4) return null;
      const o = { t: d.t, c: d.c, w: d.w, p: [...d.p] }; if (d.a === 0.5) o.a = 0.5; return o;
    }
    return null;
  }
  function clean(key, d) {
    const [kind, a, b, more] = key.split(':');
    if (more !== undefined) return undefined;
    if (d === null) return ['p', 'i', 'm', 'w', 't'].includes(kind) ? null : undefined;
    if (typeof d !== 'object') return undefined;
    if (kind === 'p' && idOk(a) && b === undefined) {
      if (!num(d.pos, -1e9, 1e9) || !num(d.h, 60, 60000) || !['grid', 'plain', 'code'].includes(d.bg)) return undefined;
      const o = { pos: d.pos, h: d.h, bg: d.bg };
      if (d.f !== undefined) { if (!hashOk(d.f) || !num(d.n, 0, 5000)) return undefined; o.f = d.f; o.n = d.n; o.name = str(d.name, 200) ? d.name : ''; }
      return o;
    }
    if (kind === 'i' && idOk(a) && idOk(b)) return cleanItem(d) || undefined;
    if (kind === 'm' && idOk(a)) return num(d.s, 0, 1e6) && idOk(d.p) && str(d.v, 200) ? { s: d.s, p: d.p, v: d.v } : undefined;
    if (kind === 'w' && idOk(a)) return str(d.v, 300) ? { v: d.v } : undefined;
    if (kind === 't' && a === undefined) return str(d.q, 60) && num(d.sec, 1, 7200) && num(d.end, 0, 1e14) && idOk(d.p) ? { q: d.q, sec: d.sec, end: d.end, p: d.p } : undefined;
    return undefined;
  }

  // ── Code text ──
  const before = (x, y) => x.n !== y.n ? x.n < y.n : x.p < y.p;
  class Text {
    constructor() { this.els = []; this.ids = new Set(); this.gone = new Set(); this.wait = []; }
    static id(n, p) { return n + '.' + p; }
    value() { let s = ''; for (const e of this.els) if (!e.x) s += e.c; return s; }
    find(id) { return this.els.findIndex((e) => e.id === id); }
    // run: { n, p, a: id of the character before (or ''), t: text }; character i has id n+i
    insert(run) {
      if (this.ids.has(Text.id(run.n + run.t.length - 1, run.p)) && this.ids.has(Text.id(run.n, run.p))) return false;
      if (run.a && !this.ids.has(run.a)) { this.wait.push(run); return false; }
      let prev = run.a, did = false;
      for (let i = 0; i < run.t.length; i++) {
        const n = run.n + i, id = Text.id(n, run.p);
        if (!this.ids.has(id)) {
          const e = { id, n, p: run.p, a: prev, c: run.t[i], x: this.gone.has(id) };
          let at = prev ? this.find(prev) + 1 : 0;
          while (at < this.els.length && before(e, this.els[at])) at++;
          this.els.splice(at, 0, e); this.ids.add(id); did = true;
        }
        prev = id;
      }
      if (did && this.wait.length) this.wait.splice(0).forEach((r) => this.insert(r));
      return did;
    }
    remove(ids) { let did = false; const s = new Set(ids); for (const id of s) if (!this.gone.has(id)) { this.gone.add(id); did = true; } if (did) for (const e of this.els) if (s.has(e.id)) e.x = true; return did; }
    // Everything as few runs as possible, oldest first (so "the character before" always exists already).
    runs() {
      const all = [...this.els].sort((x, y) => before(x, y) ? -1 : 1), by = new Map(), out = [];
      for (const e of all) { const r = by.get(e.p); if (r && r.n + r.t.length === e.n && e.a === Text.id(e.n - 1, e.p)) r.t += e.c; else { const q = { n: e.n, p: e.p, a: e.a, t: e.c }; by.set(e.p, q); out.push(q); } }
      return out;
    }
  }

  // ── The document ──
  class Doc {
    constructor(me) { this.me = me; this.n = 0; this.recs = new Map(); this.code = new Map(); this.onchange = () => {}; }
    get(key) { const r = this.recs.get(key); return r ? r.d : null; }
    ver(key) { const r = this.recs.get(key); return r ? r.v : null; }
    keys(prefix) { const out = []; for (const [k, r] of this.recs) if (r.d !== null && k.startsWith(prefix)) out.push(k); return out; }
    tick() { return ++this.n; }

    // My own change: returns the op to send.
    set(key, d) {
      const c = clean(key, d); if (c === undefined) throw Error('bad record ' + key);
      const old = this.recs.get(key), v = [this.tick(), this.me], op = { k: key, v, d: c, o: old ? old.o : v };
      this.recs.set(key, { v, d: c, o: op.o }); this.onchange([key], true); return op;
    }
    text(page) { let t = this.code.get(page); if (!t) this.code.set(page, t = new Text()); return t; }
    codeOf(page) { const t = this.code.get(page); return t ? t.value() : ''; }
    // The code box now holds "next": work out what was typed or deleted.
    edit(page, next, caret) {
      const t = this.text(page), live = t.els.filter((e) => !e.x), old = live.map((e) => e.c).join('');
      next = next.slice(0, LIMIT.code);
      if (old === next) return null;
      let a = 0; const top = Math.min(old.length, next.length, caret === undefined ? Infinity : Math.max(0, caret - Math.max(0, next.length - old.length)));
      while (a < top && old[a] === next[a]) a++;
      let b = 0; while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++;
      return this.splice(page, a ? live[a - 1].id : '', live.slice(a, old.length - b).map((e) => e.id), next.slice(a, next.length - b));
    }
    // Deletes and/or inserts; returns the op and what is needed to undo it.
    splice(page, after, del, ins) {
      const t = this.text(page), op = { k: 'c:' + page }, back = { page, del: [], put: [] };
      if (del.length) {
        const cut = new Set(del); let cur = null;
        t.els.forEach((e, i) => { if (cut.has(e.id) && !e.x) { if (cur && cur.last === i - 1) { cur.t += e.c; cur.last = i; } else back.put.push(cur = { a: i ? t.els[i - 1].id : '', t: e.c, last: i }); } });
        op.del = [...cut]; t.remove(del);
      }
      if (ins) { const run = { n: this.n + 1, p: this.me, a: after, t: ins }; this.n += ins.length; t.insert(run); op.ins = [run]; for (let i = 0; i < ins.length; i++) back.del.push(Text.id(run.n + i, run.p)); }
      this.onchange(['c:' + page], true);
      return { op, back };
    }
    unsplice(b) {
      const t = this.text(b.page), op = { k: 'c:' + b.page, ins: [] }, back = { page: b.page, del: [], put: [] };
      if (b.del.length) { const r = this.splice(b.page, '', b.del, ''); op.del = r.op.del; back.put = r.back.put; }
      for (const q of b.put) { const run = { n: this.n + 1, p: this.me, a: q.a, t: q.t }; this.n += q.t.length; t.insert(run); op.ins.push(run); for (let i = 0; i < q.t.length; i++) back.del.push(Text.id(run.n + i, run.p)); }
      this.onchange(['c:' + b.page], true);
      return { op, back };
    }

    // Changes from the other side (or from a saved copy). Anything malformed is ignored.
    apply(ops) {
      const changed = [];
      for (const op of Array.isArray(ops) ? ops : []) {
        if (!op || typeof op.k !== 'string' || op.k.length > 140) continue;
        if (op.k.startsWith('c:')) {
          const page = op.k.slice(2); if (!idOk(page)) continue;
          const t = this.text(page); let did = false;
          for (const r of Array.isArray(op.ins) ? op.ins : []) {
            if (!r || !Number.isSafeInteger(r.n) || r.n < 1 || !idOk(r.p) || !str(r.t, LIMIT.code) || !r.t || !str(r.a, 90) || t.els.length + r.t.length > LIMIT.code * 4) continue;
            did = t.insert({ n: r.n, p: r.p, a: r.a, t: r.t }) || did; this.n = Math.max(this.n, r.n + r.t.length);
          }
          if (Array.isArray(op.del)) did = t.remove(op.del.filter((x) => str(x, 90))) || did;
          if (did) changed.push(op.k); continue;
        }
        const v = op.v, o = op.o;
        const okv = (x) => Array.isArray(x) && Number.isSafeInteger(x[0]) && x[0] >= 0 && x[0] < 1e12 && typeof x[1] === 'string' && x[1].length <= 64;
        if (!okv(v)) continue;
        const d = clean(op.k, op.d); if (d === undefined) continue;
        this.n = Math.max(this.n, v[0]);
        const cur = this.recs.get(op.k);
        if (cur ? !newer(v, cur.v) : this.recs.size >= LIMIT.records) continue;
        this.recs.set(op.k, { v: [v[0], v[1]], d, o: okv(o) ? [o[0], o[1]] : [v[0], v[1]] }); changed.push(op.k);
      }
      if (changed.length) this.onchange(changed, false);
      return changed;
    }
    // The whole paper as ops: sent when someone (re)joins, and saved. Applying it twice changes nothing.
    snapshot() {
      const out = []; for (const [k, r] of this.recs) out.push({ k, v: r.v, d: r.d, o: r.o });
      for (const [p, t] of this.code) if (t.els.length) out.push({ k: 'c:' + p, ins: t.runs(), del: [...t.gone] });
      return out;
    }
    // Pages in order. There is always at least one: both sides start with the same first page.
    pages() {
      const l = this.keys('p:').map((k) => ({ id: k.slice(2), ...this.get(k) })).sort((a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1));
      return l.length ? l : [{ id: 'first', pos: 1, h: 840, bg: 'grid' }];
    }
    items(page) { const pre = 'i:' + page + ':'; return this.keys(pre).map((k) => [k, this.recs.get(k)]).sort((a, b) => newer(a[1].o, b[1].o) ? 1 : -1).map(([k, r]) => ({ key: k, d: r.d })); }
    // Room for new pages after the given one. A little randomness keeps two uploads at the same moment apart.
    slots(after, count) {
      const l = this.pages(), i = l.findIndex((p) => p.id === after), lo = i < 0 ? l[l.length - 1].pos : l[i].pos, hi = l[i + 1] && i >= 0 ? l[i + 1].pos : lo + 1, gap = hi - lo, start = lo + gap * (0.1 + Math.random() * 0.7), step = gap * 0.05 / count;
      return Array.from({ length: count }, (_, k) => start + k * step);
    }
  }

  const api = { Doc, Text, clean, LIMIT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PaperSync = api;
})(typeof self !== 'undefined' ? self : this);
