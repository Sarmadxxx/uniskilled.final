// Unit tests for Find sources (find-sources/sources-logic.ts): reading each service's answer, merging, input checks.
// Run:  node --experimental-strip-types --test tests/functions/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { fromOpenAlex, fromCrossref, fromDoaj, fromArxivXml, merge, readQuery, splitName, normDoi } from '../../supabase/functions/find-sources/sources-logic.ts';

test('names and DOIs are normalised', () => {
  assert.deepEqual(splitName('Geoff Cumming'), { given: 'Geoff', family: 'Cumming' });
  assert.deepEqual(splitName('Finch, Sue'), { given: 'Sue', family: 'Finch' });
  assert.equal(normDoi('https://doi.org/10.1037/0003-066X.60.2.170'), '10.1037/0003-066X.60.2.170');
});

test('OpenAlex work becomes a source', () => {
  const s = fromOpenAlex({
    title: 'Inference by Eye', doi: 'https://doi.org/10.1037/0003-066X.60.2.170', publication_year: 2005,
    authorships: [{ author: { display_name: 'Geoff Cumming' } }, { author: { display_name: 'Sue Finch' } }],
    primary_location: { landing_page_url: 'https://doi.org/10.1037/0003-066X.60.2.170', source: { display_name: 'American Psychologist' } },
    biblio: { volume: '60', issue: '2', first_page: '170', last_page: '180' }, open_access: { is_oa: false }, cited_by_count: 1200, type: 'article',
  })!;
  assert.equal(s.year, 2005); assert.equal(s.venue, 'American Psychologist'); assert.equal(s.pages, '170–180');
  assert.equal(s.authors[1].family, 'Finch'); assert.equal(s.doi, '10.1037/0003-066X.60.2.170'); assert.equal(s.oa, false);
});

test('Crossref, DOAJ and arXiv records are read', () => {
  const c = fromCrossref({ DOI: '10.1/x', title: ['A <i>title</i>'], author: [{ given: 'A', family: 'B' }], issued: { 'date-parts': [[2020]] }, 'container-title': ['J'], page: '1-9', type: 'journal-article' })!;
  assert.equal(c.title, 'A title'); assert.equal(c.pages, '1–9'); assert.equal(c.type, 'article'); assert.equal(c.url, 'https://doi.org/10.1/x');
  const d = fromDoaj({ bibjson: { title: 'Open paper', year: '2019', author: [{ name: 'Jane Roe' }], identifier: [{ type: 'doi', id: '10.2/y' }], link: [{ type: 'fulltext', url: 'https://example.org/p' }], journal: { title: 'OA Journal' } } })!;
  assert.equal(d.oa, true); assert.equal(d.url, 'https://example.org/p'); assert.equal(d.authors[0].family, 'Roe');
  const xml = '<feed><entry><id>http://arxiv.org/abs/2101.00001v1</id><published>2021-01-01T00:00:00Z</published><title>A  preprint</title><author><name>Ann Lee</name></author><link title="pdf" href="http://arxiv.org/pdf/2101.00001v1" rel="related"/></entry></feed>';
  const a = fromArxivXml(xml);
  assert.equal(a.length, 1); assert.equal(a[0].title, 'A preprint'); assert.equal(a[0].pdf, 'https://arxiv.org/pdf/2101.00001v1'); assert.equal(a[0].year, 2021);
});

test('links that are not https are dropped', () => {
  const s = fromOpenAlex({ title: 'T', primary_location: { landing_page_url: 'javascript:alert(1)', pdf_url: 'http://x.org/a.pdf' }, id: 'https://openalex.org/W1' })!;
  assert.equal(s.url, 'https://openalex.org/W1'); assert.equal(s.pdf, '');
});

test('the same work from two services is merged, gaps filled', () => {
  const a = fromOpenAlex({ title: 'Same Paper', doi: '10.9/z', publication_year: 2010, open_access: { is_oa: false } })!;
  const b = fromCrossref({ DOI: '10.9/Z', title: ['Same paper'], 'container-title': ['Journal X'], issued: { 'date-parts': [[2010]] } })!;
  const c = fromDoaj({ bibjson: { title: 'Other paper', year: '2011' } })!;
  const m = merge([[a], [b, c]]);
  assert.equal(m.length, 2); assert.equal(m[0].venue, 'Journal X'); assert.deepEqual(m[0].from, ['OpenAlex', 'Crossref']);
});

test('requests are checked', () => {
  assert.equal(readQuery({ q: ' a ' }), null);
  assert.deepEqual(readQuery({ q: 'confidence intervals', openOnly: true, fromYear: '2015' }), { q: 'confidence intervals', openOnly: true, fromYear: 2015 });
  assert.equal(readQuery({ q: 'x'.repeat(500) })!.q.length, 200);
  assert.equal(readQuery({ q: 'ok', fromYear: 'abc' })!.fromYear, null);
});
