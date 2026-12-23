// Quiz me (open book): how a student's text becomes questions. Fixed rules, no AI, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const L = createRequire(import.meta.url)('../../studyhq-quiz-logic.js');

// One page as pdf.js describes it: lines top to bottom; B = bold font, size 20 = heading.
const page = (n, lines) => ({ n, items: lines.flatMap((l, i) => { const [s, h = 11, f = 'A'] = [].concat(l), y = 700 - i * 14; const m = s.match(/^\*(.+?)\*(.*)$/); return m ? [{ s: m[1], x: 50, y, h, w: m[1].length * 5, f: 'B' }, { s: m[2], x: 50 + m[1].length * 5, y, h, w: m[2].length * 5, f }] : [{ s, x: 50, y, h, w: s.length * 5, f }]; }) });
const FILL = ['The cell is the smallest unit that is alive, and all of the tissue in a plant is made of cells that work together.', 'Most of the water in a plant is held in the cells of the stem and of the leaf, and it moves between them all day.'];
const BOOK = [
  page(1, [['Cells', 20], ...FILL, 'Osmosis is defined as the movement of water across a membrane toward the side with more solute.', 'This is shown in Figure 2 of the previous chapter.']),
  page(2, [['Energy', 20], 'Photosynthesis refers to the process by which plants turn light, water and carbon dioxide into sug-', 'ar and oxygen.', 'Respiration is defined as the release of energy from sugar inside the cells of an organism.']),
  page(3, [['Transport', 20], 'Transpiration is defined as the loss of water vapour from the leaves of a plant.', 'Transpiration increases in dry and windy weather because water leaves the leaf faster.']),
  page(4, [['Key terms', 20], '*stomata* small openings in the surface of a leaf that let gases in and out', '*xylem* tissue that carries water from the roots to the rest of the plant', '*phloem* tissue that carries sugar from the leaves to the rest of the plant', '*turgor* see wall pressure'])
];
const D = L.digest(BOOK, 4), def = (t) => D.facts.defs.find((d) => d.term === t);

test('finds definitions and key terms, with the page each one stands on', () => {
  assert.equal(def('osmosis').p, 1); assert.equal(def('photosynthesis').p, 2); assert.equal(def('transpiration').p, 3); assert.equal(def('stomata').p, 4);
  assert.match(def('xylem').def, /^tissue that carries water/);
  assert.equal(def('turgor'), undefined, 'a cross-reference is not a definition');
});
test('joins a word split over two lines and keeps the passage word for word', () => {
  assert.match(def('photosynthesis').def, /into sugar and oxygen$/);
  assert.match(def('osmosis').quote, /^Osmosis is defined as .* solute\.$/);
});
test('chapters come from the headings and every fact knows its chapter', () => {
  assert.deepEqual(D.parts, ['Cells', 'Energy', 'Transport', 'Key terms']);
  assert.equal(D.parts[def('photosynthesis').k], 'Energy');
});
test('sentences that need their surroundings are not used', () => assert.ok(!JSON.stringify(D.facts).includes('Figure 2')));

const src = [{ id: 'file:1', facts: D.facts, cards: [] }], all = L.build(src, {});
test('all four types are made and every answer is right by its own passage', () => {
  assert.deepEqual([...new Set(all.map((q) => q.type))].sort(), ['blank', 'card', 'choice', 'tf']);
  for (const q of all) {
    assert.ok(q.page >= 1 && q.page <= 4); assert.ok(q.text.length > 10);
    if (q.type === 'choice') { assert.equal(q.o.length, 4); assert.equal(new Set(q.o).size, 4); assert.equal(q.o.filter((x) => x === q.a).length, 1); assert.ok(q.text.toLowerCase().includes(q.a.toLowerCase())); }
    if (q.type === 'blank') { assert.ok(q.q.includes('_____')); assert.ok(!q.q.toLowerCase().includes(q.a.toLowerCase()), q.q); }
    if (q.type === 'tf') { const t = D.facts.defs.find((d) => q.q.toLowerCase().startsWith(d.term + ':')); assert.equal(q.q.endsWith(t.def + '.'), q.a === 'True'); }
  }
});
test('the same file gives the same question ids, whatever the order of the answers, so progress is kept', () => {
  const ids = (o) => L.build(src, o).map((q) => q.id).sort();
  assert.deepEqual(ids({ seed: 1 }), ids({ seed: 99, level: 'Harder' }));
  assert.ok(all.every((q) => ('file:' + '0'.repeat(36) + q.id).length <= 120), 'fits study_card_states.card_id');
});
test('a quiz asks about each fact once, and what was missed comes first', () => {
  const l = L.pick(all, 6, { seed: 3 }); assert.equal(new Set(l.map((q) => q.fact)).size, l.length);
  const m = all.find((q) => q.type === 'blank' && q.a === 'xylem'); assert.equal(L.pick(all, 3, { seed: 5, weak: { [m.id]: 4 } })[0].id, m.id);
  assert.ok(!L.pick(all, 50, { bad: { [m.id]: 1 } }).some((q) => q.id === m.id), 'a reported question stays away');
});
test('typed answers forgive case, articles and plural, not other words', () => {
  assert.ok(L.same('the Stomata ', 'stomata')); assert.ok(L.same('type 1 error', 'Type-1 error')); assert.ok(L.same('cell', 'cells'));
  assert.ok(!L.same('xylem', 'phloem')); assert.ok(!L.same('', 'xylem'));
});
test('other languages and scans are recognised instead of guessed at', () => {
  const de = 'Die Osmose ist der Vorgang, bei dem Wasser durch eine Membran wandert, und sie ist für alle Pflanzen wichtig, weil die Zellen sonst kein Wasser aufnehmen können.';
  const g = L.digest([page(1, [de, de + ' Auch', de + ' Dann'])], 1); assert.equal(g.english, false); assert.equal(g.facts.defs.length, 0);
  const s = L.digest([page(1, []), page(2, [])], 2); assert.equal(s.chars, 0); assert.equal(s.facts.gaps.length, 0);
});
test('notes: each note is a chapter, and the student’s own Q and A lines stay flashcards', () => {
  const d = L.digestNotes([{ title: 'Week 1', body: 'Diffusion is defined as the spread of particles from a crowded place to an empty one.\nQ: What is a cell?\nA: The smallest living unit.' }, { title: 'Week 2', body: 'nothing yet' }]);
  assert.deepEqual(d.parts, ['Week 1', 'Week 2']); assert.equal(d.facts.defs[0].term, 'diffusion'); assert.ok(!JSON.stringify(d.facts).includes('smallest living'));
  const q = L.build([{ id: 'notes:bio', facts: d.facts, cards: [{ id: 'n1:abc', front: 'What is a cell?', back: 'The smallest living unit.', kind: 'qa', part: 0 }] }], {}).find((x) => x.card);
  assert.equal(q.card, 'n1:abc'); assert.equal(q.type, 'card');
});
test('Quiz me calls no AI and no outside service', () => {
  for (const f of ['studyhq-quiz.js', 'studyhq-quiz-logic.js', 'studyhq-quiz-engine.js', 'studyhq-quiz-files.js']) { const s = readFileSync(new URL('../../' + f, import.meta.url), 'utf8'); assert.ok(!/fetch\(|XMLHttpRequest|functions\.invoke|LanguageModel|openai|gemini|anthropic|https?:\/\/(?!\|)/i.test(s.replace(/https\?:/g, '')), f); }
});

/* ---- the question maker (studyhq-quiz-engine.js) and the reader for Word, slides and text (studyhq-quiz-files.js) ---- */
const Q = createRequire(import.meta.url)('../../studyhq-quiz-engine.js'), F = createRequire(import.meta.url)('../../studyhq-quiz-files.js');
globalThis.QuizEngine = Q;
const mk = (term, d, k = 0, p = 1) => ({ term, def: d, p, k, sec: '', rank: 4, quote: `${term} is ${d}.` });
const MEM = { defs: [
  mk('long-term memory (LTM)', 'the store that keeps knowledge and events for years'), mk('long-term memory', 'a store that keeps knowledge and events for many years'),
  mk('sensory memory', 'a very brief copy of what the eyes and ears take in'), mk('working memory', 'the system that holds and changes a few items for a short time'),
  mk('encoding', 'the step that turns what we notice into a lasting trace'), mk('retrieval', 'the act of bringing a stored trace back to mind'),
  mk('memory trace', 'the change that a memory leaves in the brain')], gaps: [], terms: [] };
test('engine: repeats are merged, a short form counts as an answer, and no question gives itself away', () => {
  const b = Q.build([{ id: 'file:a', facts: MEM, cards: [] }], {}); assert.equal(b.merged, 1);
  const ltm = b.list.find((q) => q.term === 'long-term memory'); assert.deepEqual(ltm.alt, ['LTM']); assert.equal(Q.mark('ltm', { a: 'long-term memory', alt: ['LTM'] }).right, true);
  for (const q of b.list.filter((x) => x.type === 'blank' || x.type === 'choice')) {
    const told = Q.toks(q.term).filter((w) => Q.toks(q.q).includes(w)); if (!told.length) continue;
    assert.ok(q.type === 'choice' && q.o.every((o) => told.every((w) => Q.toks(o).includes(w))), q.q);
  }
  assert.ok(b.left.some((x) => x.term === 'memory trace' && /give the answer away/.test(x.why)));
  for (const q of b.list.filter((x) => x.type === 'choice')) { assert.equal(new Set(q.o.map((o) => o.toLowerCase())).size, 4); assert.ok(q.o.includes(q.a)); }
});
test('engine: one question per fact, missed ones first, and matching needs four clearly different meanings', () => {
  const l = Q.build([{ id: 'file:a', facts: MEM, cards: [] }], {}).list, p = Q.pick(l.filter((q) => q.type !== 'match'), 20, { seed: 3, stats: { 'file:a|retrieval': { last: false } } });
  const key = l.find((q) => q.term === 'retrieval').fact, first = Q.pick(l.filter((q) => q.type !== 'match'), 1, { seed: 3, stats: { [key]: { last: false } } });
  assert.equal(new Set(p.map((q) => q.fact)).size, p.length); assert.equal(first[0].fact, key);
  const m = l.find((q) => q.type === 'match'); assert.equal(m.pairs.length, 4); assert.equal(new Set(m.pairs.map((x) => x.def)).size, 4);
});
test('engine: one slip in a long word is right with a spelling note, a different short word is not', () => {
  assert.deepEqual(Q.mark('retreival', { a: 'retrieval' }).right, false); assert.deepEqual(Q.mark('retrievl', { a: 'retrieval' }), { right: true, spelling: true }); assert.equal(Q.mark('cat', { a: 'car' }).right, false);
});
test('files: lists of terms become cards, slides keep their number, and long texts are cut into notes without losing a line', () => {
  const c = Q.importCards('term,meaning\nstack,"last in, first out"\nqueue;x\n,\n'); assert.equal(c.cards[0].a, 'last in, first out'); assert.ok(c.skipped >= 1);
  const d = F.digest('# Slide 2: Cells\nDiffusion is defined as the spread of particles from a crowded place to an empty one.\n# Slide 3\nNothing here.'); assert.deepEqual(d.parts, ['Cells', 'Slide 3']); assert.equal(d.facts.defs[0].p, 2); assert.equal(d.facts.defs[0].k, 0);
  const t = Array.from({ length: 900 }, (_, i) => `Line ${i} of a long lecture text that has to be kept whole.`).join('\n'), s = F.split(t); assert.ok(s.length > 1 && s.every((x) => x.length <= 19000)); assert.equal(s.join('\n'), t);
});
test('files: what cannot be used is refused with a reason', () => {
  const why = (t) => { try { F.text(t); return ''; } catch (e) { return e.code; } };
  assert.equal(why('   '), 'empty'); assert.equal(why('short'), 'empty'); assert.equal(why('Die Zelle ist die kleinste lebende Einheit und sie teilt sich in zwei neue Zellen. '.repeat(6)), 'lang');
  assert.equal(why('We went for a walk and then it rained for the rest of the day, so we sat in the hall and talked. '.repeat(4)), 'thin'); assert.equal(why('A cell is defined as the smallest unit of life that can live and copy itself on its own. '.repeat(6000)), 'long');
  assert.equal(F.text('stack :: last in, first out'), 'stack :: last in, first out');
});
