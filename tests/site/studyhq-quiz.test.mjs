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
  for (const f of ['studyhq-quiz.js', 'studyhq-quiz-logic.js']) { const s = readFileSync(new URL('../../' + f, import.meta.url), 'utf8'); assert.ok(!/fetch\(|XMLHttpRequest|functions\.invoke|LanguageModel|openai|gemini|anthropic|https?:\/\/(?!\|)/i.test(s.replace(/https\?:/g, '')), f); }
});
