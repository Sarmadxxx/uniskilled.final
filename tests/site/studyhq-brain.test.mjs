// Study Campus living brain (studyhq-brain.js): every destination leads to a section that exists, real activity is
// the only thing that makes it pulse, the student's switch and Data Saver turn it off, three.js is self-hosted
// with the checksums recorded, and no student text is ever written as HTML.
// Run: node --test tests/site/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const read = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const brainSrc = read('studyhq-brain.js'), appSrc = read('studyhq.js'), skinSrc = read('studyhq-skin-garden.js'), html = read('studyhq.html'), sw = read('studyhq-sw.js');

function load({ local = {}, saveData = false, webgl = true } = {}) {
  const store = new Map(Object.entries(local)), sess = new Map();
  const window = {
    matchMedia: () => ({ matches: false }),
    WebGL2RenderingContext: webgl ? function () {} : undefined,
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
    sessionStorage: { getItem: k => (sess.has(k) ? sess.get(k) : null), setItem: (k, v) => sess.set(k, String(v)) }
  };
  const document = { createElement: () => ({ getContext: () => (webgl ? {} : null) }) };
  vm.runInNewContext(brainSrc, { window, document, navigator: { connection: { saveData } }, localStorage: window.localStorage, sessionStorage: window.sessionStorage, setTimeout, Date, JSON, Math });
  return { B: window.StudyBrain, sess };
}

test('six destinations, and every activity type points at one of them', () => {
  const { B } = load();
  assert.deepEqual([...B.DEST_IDS], ['learning', 'ai', 'practice', 'exams', 'journey', 'together']);
  for (const [type, id] of Object.entries(B.EVENT_DEST)) assert.ok(B.DEST_IDS.includes(id), `${type} -> ${id}`);
});

test('every destination link in studyhq.js opens a section or page that exists', () => {
  const block = appSrc.slice(appSrc.indexOf('function brainModel()'), appSrc.indexOf('function weekEntries('));
  const hrefs = [...block.matchAll(/href: '([^']+)'/g)].map(m => m[1]);
  assert.equal(hrefs.length, 6);
  const nav = [...appSrc.slice(appSrc.indexOf('var NAV = ['), appSrc.indexOf('function route()')).matchAll(/\['([a-z]+)'/g)].map(m => m[1]);
  for (const h of hrefs) {
    if (h.startsWith('#/')) assert.ok(nav.includes(h.slice(2)), `${h} is a Study Campus route`);
    else assert.ok(existsSync(new URL('../../' + h, import.meta.url)), `${h} exists`);
  }
});

test('shown by default (off only by the Settings switch); live 3D only with WebGL2 and without Data Saver', () => {
  assert.equal(load().B.enabled(), true);
  assert.equal(load({ local: { shq_brain: 'false' } }).B.enabled(), false);
  assert.equal(load({ saveData: true }).B.enabled(), true);
  assert.equal(load({ webgl: false }).B.enabled(), true);
  assert.equal(load().B.live(), true);
  assert.equal(load({ saveData: true }).B.live(), false);
  assert.equal(load({ webgl: false }).B.live(), false);
});

test('new students (welcome screen) get the brain too, and the still picture ships with the site', () => {
  const ob = appSrc.slice(appSrc.indexOf('function onboardingView()'), appSrc.indexOf('function onboardingView()') + 1500);
  assert.match(ob, /brainOn\(\) \? '<section class="shqb" data-brain>/);
  for (const f of ['studyhq-brain-poster.webp', 'studyhq-brain-poster-phone.webp']) {
    assert.ok(existsSync(new URL('../../' + f, import.meta.url)), f + ' exists');
    assert.ok(sw.includes("'" + f + "'"), f + ' is cached by the service worker');
  }
});

test('only known, saved activity is queued; repeats are capped', () => {
  const { B, sess } = load();
  B.note('made-up');
  assert.equal(sess.get('shq_brain_events'), undefined);
  for (let i = 0; i < 10; i++) B.note('review');
  const q = JSON.parse(sess.get('shq_brain_events'));
  assert.equal(q.length, 6);
  assert.ok(q.every(x => x.id === 'practice'));
});

test('the app notes activity only after a save succeeded', () => {
  assert.match(appSrc, /store\.log = async function \(e\) \{ await log\(e\); brainNote\(e && e\.type\); \}/);
  assert.match(appSrc, /store\.follow = async function \(label\) \{ var r = await follow\(label\); brainNote\('course'\); return r; \}/);
});

test('student text is never written as HTML', () => {
  // names, numbers and tips are set with textContent; the only innerHTML is fixed icon markup and the SVG defs
  const inner = [...brainSrc.matchAll(/\.innerHTML\s*=\s*([^;]+);/g)].map(m => m[1].trim());
  for (const rhs of inner) assert.match(rhs, /^(d\.icon|'<|document\.documentElement)/, rhs);
  assert.doesNotMatch(brainSrc, /insertAdjacentHTML|outerHTML|document\.write/);
  // the greeting on Home is escaped by the skin before the brain builds around it
  const hero = skinSrc.slice(skinSrc.indexOf('function brainHero('), skinSrc.indexOf('function heroNext('));
  assert.match(hero, /a\.esc\(m\.dateText\)/); assert.match(hero, /a\.esc\(line\)/);
});

test('three.js is self-hosted, pinned, and matches the recorded checksums', () => {
  assert.match(html, /<script type="importmap">\{"imports":\{"three":"\.\/vendor\/three\/0\.170\.0\/three\.module\.min\.js"\}\}<\/script>/);
  assert.doesNotMatch(brainSrc + html, /https?:\/\/(cdn|unpkg|cdnjs|esm\.sh|jsdelivr)/);
  const readme = read('vendor/three/0.170.0/README.md');
  const rows = [...readme.matchAll(/^\| ([\w/.]+\.js) \| ([0-9a-f]{64}) \|$/gm)];
  assert.equal(rows.length, 11);
  for (const [, file, sum] of rows) {
    const got = createHash('sha256').update(readFileSync(new URL('../../vendor/three/0.170.0/' + file, import.meta.url))).digest('hex');
    assert.equal(got, sum, file);
  }
});

test('the brain files are in the offline cache and the cache name moved on', () => {
  assert.match(sw, /'studyhq-brain\.js'/);
  assert.match(sw, /'vendor\/three\/0\.170\.0\/three\.module\.min\.js'/);
  assert.doesNotMatch(sw, /studyhq-v14'/);
});
