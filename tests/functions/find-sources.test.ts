// Unit tests for Find sources (find-sources/sources-logic.ts): reading OpenAlex records, abstracts, access,
// merging duplicates (preprint + published), ranking without citation counts, request checks.
// Run:  node --experimental-strip-types --test tests/functions/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  fromOpenAlex, fromCrossref, fromDoaj, fromArxivXml, merge, rank, readQuery, oaFilter, cacheKey, useSemantic,
  readIds, splitName, normDoi, abstractFrom, terms,
} from '../../supabase/functions/find-sources/sources-logic.ts';

// A trimmed OpenAlex record shape (Greenland et al. 2016; licence as Crossref lists it).
const GREENLAND = {
  id: 'https://openalex.org/W2295125556', doi: 'https://doi.org/10.1007/s10654-016-0149-3',
  title: 'Statistical tests, P values, confidence intervals, and power: a guide to misinterpretations',
  publication_year: 2016, publication_date: '2016-04-01', type: 'article', language: 'en',
  authorships: [{ author: { display_name: 'Sander Greenland', orcid: 'https://orcid.org/0000-0000-0000-0001' } }, { author: { display_name: 'Stephen J. Senn' } }],
  primary_location: { landing_page_url: 'https://doi.org/10.1007/s10654-016-0149-3', source: { display_name: 'European Journal of Epidemiology', type: 'journal', host_organization_name: 'Springer' } },
  best_oa_location: { landing_page_url: 'https://link.springer.com/article/10.1007/s10654-016-0149-3', pdf_url: 'https://link.springer.com/content/pdf/10.1007/s10654-016-0149-3.pdf', version: 'publishedVersion', license: 'cc-by' },
  open_access: { is_oa: true }, biblio: { volume: '31', issue: '4', first_page: '337', last_page: '350' },
  abstract_inverted_index: { Misinterpretation: [0], and: [1], abuse: [2], of: [3], tests: [4] },
  is_retracted: false, primary_topic: { field: { display_name: 'Medicine' } }, cited_by_count: 2000, related_works: ['https://openalex.org/W1', 'https://openalex.org/W2001'],
};

test('names, DOIs and abstracts are normalised', () => {
  assert.deepEqual(splitName('Finch, Sue'), { given: 'Sue', family: 'Finch' });
  assert.equal(normDoi('https://doi.org/10.1037/0003-066X.60.2.170'), '10.1037/0003-066X.60.2.170');
  assert.equal(abstractFrom({ world: [1], Hello: [0] }), 'Hello world');
  assert.equal(abstractFrom(null), '');
});

test('an OpenAlex work becomes a canonical record', () => {
  const s = fromOpenAlex(GREENLAND)!;
  assert.equal(s.id, 'W2295125556');
  assert.equal(s.year, 2016); assert.equal(s.pages, '337–350'); assert.equal(s.venue, 'European Journal of Epidemiology');
  assert.equal(s.publisher, 'Springer'); assert.equal(s.authors[0].orcid, '0000-0000-0000-0001');
  assert.equal(s.abstract, 'Misinterpretation and abuse of tests');
  assert.deepEqual([s.access.free, s.access.version, s.access.license, s.access.checkedBy], [true, 'publishedVersion', 'cc-by', 'OpenAlex']);
  assert.equal(s.oa, true); assert.equal(s.inJournal, true); assert.equal(s.retracted, false);
  assert.equal(s.topic, 'Medicine'); assert.deepEqual(s.related, ['W2001']);
});

test('free with no link is unknown, not free; links that are not https are dropped', () => {
  const s = fromOpenAlex({ title: 'T', open_access: { is_oa: true }, primary_location: { landing_page_url: 'javascript:alert(1)' }, id: 'https://openalex.org/W123456' })!;
  assert.equal(s.access.free, null); assert.equal(s.url, 'https://openalex.org/W123456');
  assert.equal(fromOpenAlex({ title: 'T', open_access: { is_oa: false } })!.access.free, false);
});

test('a preprint is never published-in-journal and retractions are kept', () => {
  assert.equal(fromOpenAlex({ title: 'P', type: 'preprint', primary_location: { source: { type: 'journal' } } })!.inJournal, false);
  assert.equal(fromOpenAlex({ title: 'R', is_retracted: true })!.retracted, true);
});

test('Crossref, DOAJ and arXiv records are still read (for later lookups)', () => {
  const c = fromCrossref({ DOI: '10.1/x', title: ['A <i>title</i>'], author: [{ given: 'A', family: 'B' }], issued: { 'date-parts': [[2020]] }, page: '1-9', type: 'journal-article' })!;
  assert.equal(c.title, 'A title'); assert.equal(c.pages, '1–9'); assert.equal(c.access.free, null);
  const d = fromDoaj({ bibjson: { title: 'Open paper', year: '2019', author: [{ name: 'Jane Roe' }], link: [{ type: 'fulltext', url: 'https://example.org/p' }] } })!;
  assert.equal(d.oa, true); assert.equal(d.access.checkedBy, 'DOAJ');
  const a = fromArxivXml('<feed><entry><id>http://arxiv.org/abs/2101.00001v1</id><published>2021-01-01T00:00:00Z</published><title>A  preprint</title><author><name>Ann Lee</name></author><link title="pdf" href="http://arxiv.org/pdf/2101.00001v1" rel="related"/></entry></feed>');
  assert.equal(a[0].pdf, 'https://arxiv.org/pdf/2101.00001v1'); assert.equal(a[0].type, 'preprint');
});

test('the same work is merged: same DOI, or a preprint and its published paper', () => {
  const pre = fromOpenAlex({ id: 'https://openalex.org/W900001', title: 'Same Paper!', type: 'preprint', authorships: [{ author: { display_name: 'Ann Lee' } }], open_access: { is_oa: true }, best_oa_location: { landing_page_url: 'https://arxiv.org/abs/1' } })!;
  const pub = fromOpenAlex({ id: 'https://openalex.org/W900002', title: 'Same paper', type: 'article', doi: '10.9/Z', authorships: [{ author: { display_name: 'Ann Lee' } }], primary_location: { source: { display_name: 'Journal X', type: 'journal' } }, open_access: { is_oa: false } })!;
  const other = fromOpenAlex({ title: 'Other paper', authorships: [{ author: { display_name: 'Bo Kim' } }] })!;
  const m = merge([[pre, pub, other]]);
  assert.equal(m.length, 2);
  assert.equal(m[0].type, 'article'); assert.equal(m[0].venue, 'Journal X');
  assert.equal(m[0].access.free, true);
  const byDoi = merge([[pub], [fromCrossref({ DOI: '10.9/z', title: ['Same paper'], page: '5-9' })!]]);
  assert.equal(byDoi.length, 1); assert.equal(byDoi[0].pages, '5–9'); assert.deepEqual(byDoi[0].from, ['OpenAlex', 'Crossref']);
});

test('ranking uses the question, not citation counts; retracted works go last', () => {
  const famous = fromOpenAlex({ title: 'A general history of statistics', cited_by_count: 90000 })!;
  const match = fromOpenAlex({ title: 'Confidence intervals for proportions', cited_by_count: 3 })!;
  const retracted = fromOpenAlex({ title: 'Confidence intervals explained', is_retracted: true })!;
  const r = rank([retracted, famous, match], 'confidence interval');
  assert.equal(r[0].title, 'Confidence intervals for proportions');
  assert.equal(r[2].title, 'Confidence intervals explained');
  assert.deepEqual(terms('What are the confidence intervals?'), ['confidence', 'interval']);
});

test('requests are checked and turned into OpenAlex filters', () => {
  assert.equal(readQuery({ q: ' a ' }), null);
  const o = readQuery({ q: 'confidence intervals', mode: 'books', openOnly: true, fromYear: '2015', lang: 'de', page: 99 })!;
  assert.deepEqual(o, { q: 'confidence intervals', mode: 'books', openOnly: true, fromYear: 2015, lang: 'de', page: 10 });
  assert.equal(oaFilter(o), 'type:book|book-chapter,is_oa:true,from_publication_date:2015-01-01,language:de');
  assert.equal(readQuery({ q: 'ok', mode: 'constructor', lang: 'xx' })!.mode, 'all');
  assert.equal(readQuery({ q: 'x'.repeat(500) })!.q.length, 300);
  assert.equal(cacheKey(readQuery({ q: 'Confidence  Intervals' })!), cacheKey(readQuery({ q: 'confidence intervals' })!));
  assert.equal(useSemantic('how do confidence intervals differ from credible intervals'), true);
  assert.equal(useSemantic('confidence intervals'), false);
  assert.deepEqual(readIds({ ids: ['https://openalex.org/W123456', 'bad', 'W999999'] }), ['W123456', 'W999999']);
});
