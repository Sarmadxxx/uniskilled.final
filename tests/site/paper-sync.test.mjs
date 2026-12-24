// The shared paper must end up the same on both sides, whatever order the changes arrive in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { Doc } = createRequire(import.meta.url)('../../classroom-paper/sync.js');

let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = (a) => a[Math.floor(rnd() * a.length)];
const same = (a, b) => { const f = (d) => JSON.stringify([d.pages(), d.pages().map((p) => [d.items(p.id), d.codeOf(p.id)]), d.keys('m:').sort(), d.keys('w:').sort(), d.get('t')]); assert.equal(f(a), f(b)); };
const pen = (n) => ({ t: 'pen', c: '#14307e', w: 4, p: [n, n, n + 5, n + 5] });

test('two people drawing, typing, moving and deleting at once end up with the same paper', () => {
  for (let run = 0; run < 150; run++) {
    const A = new Doc('tutor'), B = new Doc('student'), to = { A: [], B: [] }; let ids = 0;
    for (let i = 0; i < 80; i++) {
      const me = rnd() < 0.5 ? A : B, out = me === A ? to.B : to.A, page = pick(me.pages()).id, r = rnd();
      if (r < 0.25) out.push(me.set('i:' + page + ':x' + ids++, pen(i)));
      else if (r < 0.35) { const it = me.items(page); if (it.length) out.push(me.set(pick(it).key, rnd() < 0.5 ? null : pen(i + 100))); }
      else if (r < 0.42) out.push(me.set('p:g' + ids++, { pos: me.slots(page, 1)[0], h: 840, bg: pick(['grid', 'code']) }));
      else if (r < 0.46) out.push(me.set('p:' + page, null));
      else if (r < 0.85) { const t = me.codeOf('c1'), at = Math.floor(rnd() * (t.length + 1)), cut = rnd() < 0.3 ? Math.floor(rnd() * 4) : 0, e = me.edit('c1', t.slice(0, at) + (rnd() < 0.8 ? pick(['a', 'xy', '\n', 'if ']) : '') + t.slice(at + cut), at + 1); if (e) out.push(e.op); }
      else { const dst = rnd() < 0.5 ? A : B, q = dst === A ? to.A : to.B; dst.apply(q.splice(0, Math.ceil(rnd() * q.length))); }
    }
    if (run % 3 === 0) { A.apply(B.snapshot()); B.apply(A.snapshot()); } // a dropped connection: messages lost, whole paper exchanged
    else { A.apply(to.A); B.apply(to.B); if (run % 3 === 1) { A.apply(to.A); B.apply(B.snapshot()); } }
    same(A, B); assert.equal(A.codeOf('c1'), B.codeOf('c1'));
    const C = new Doc('later'); C.apply(JSON.parse(JSON.stringify(A.snapshot()))); same(A, C);
  }
});

test('undo of typing brings text back without touching what the other person typed', () => {
  const A = new Doc('tutor'), B = new Doc('student');
  B.apply([A.edit('c', 'hello world').op]);
  const cut = A.edit('c', 'hello'); B.apply([cut.op]);
  A.apply([B.edit('c', 'hello!').op]);
  const u = A.unsplice(cut.back); B.apply([u.op]);
  assert.equal(A.codeOf('c'), B.codeOf('c')); assert.ok(A.codeOf('c').includes(' world') && A.codeOf('c').includes('!'));
  const r = A.unsplice(u.back); B.apply([r.op]); assert.equal(B.codeOf('c'), 'hello!');
});

test('repeated letters are inserted where the cursor is', () => {
  const A = new Doc('a'); A.edit('c', 'aaa'); const id = A.text('c').els[1].id; A.edit('c', 'aaaa', 2);
  assert.equal(A.codeOf('c'), 'aaaa'); assert.equal(A.text('c').els[2].id, id);
});

test('malformed or hostile messages are ignored', () => {
  const A = new Doc('a'), v = [5, 'x'];
  const bad = [null, 7, { k: 'i:p:1', v, d: { t: 'pen', c: 'red;', w: 4, p: [1, 1] } }, { k: 'i:p:1', v, d: { t: 'pen', c: '#ffffff', w: 4, p: [1, NaN] } }, { k: 'i:p:1', v, d: { t: 'text', x: 1, y: 1, s: 9e9, c: '#ffffff', v: 'a' } },
    { k: 'p:<img>', v, d: { pos: 1, h: 840, bg: 'grid' } }, { k: 'p:a', v, d: { pos: 1, h: 840, bg: 'grid', f: '../x', n: 1 } }, { k: '__proto__', v, d: {} }, { k: 'p:a', v: [1e300, 'x'], d: null }, { k: 'c:a', ins: [{ n: -1, p: 'x', a: '', t: 'a' }, { n: 1, p: 'x', a: '', t: 5 }], del: 'all' }];
  assert.deepEqual(A.apply(bad), []); assert.deepEqual(A.apply('no'), []); assert.equal(A.recs.size, 0); assert.equal(A.codeOf('a'), '');
});
