// find-sources: the canonical record, reading OpenAlex's answer into it, merging duplicates and ranking.
// Pure functions (no network), so they can be unit-tested: tests/functions/find-sources.test.ts
//
// OpenAlex is the one discovery provider (it already carries Crossref DOIs, arXiv preprints, DOAJ journals and
// Unpaywall's open-access locations). Readers for Crossref, DOAJ and arXiv answers stay here for later lookups
// by DOI; they are not called on every search.

export type Author = { given: string; family: string; orcid?: string };
export type Access = {
  free: boolean | null;  // true = a legal free copy is known; false = none found; null = not known
  url: string;           // best legal free copy (landing page or PDF)
  pdf: string;           // direct PDF of that copy, when known
  version: string;       // publishedVersion | acceptedVersion | submittedVersion | ''
  license: string;       // e.g. cc-by, or ''
  checkedBy: string;     // who said so: OpenAlex | Unpaywall | DOAJ | arXiv | ''
};
export type Source = {
  id: string;            // OpenAlex id (W…) when known
  title: string;
  authors: Author[];
  year: number | null;
  date: string;          // YYYY-MM-DD when known
  venue: string;
  publisher: string;
  volume: string;
  issue: string;
  pages: string;
  doi: string;           // as published, no https://doi.org/ prefix (compare in lower case)
  url: string;           // landing page
  type: string;          // article | review | preprint | book | book-chapter | dissertation | report | other
  language: string;      // ISO 639-1 when known
  abstract: string;      // the provider's own abstract, never written by us
  inJournal: boolean;    // published in a journal (NOT a peer-review claim)
  retracted: boolean;
  topic: string;         // OpenAlex primary topic's field, for grouping
  cites: number | null;  // shown as information, never used as a quality score
  related: string[];     // OpenAlex ids of related works
  access: Access;
  from: string[];        // which providers returned it
  pdf: string;           // mirrors access.pdf
  oa: boolean;           // mirrors access.free === true
};

const clean = (s: unknown, max = 400) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const https = (u: unknown) => { const s = String(u ?? '').trim(); return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s.slice(0, 600) : ''; };
export const normDoi = (d: unknown) => String(d ?? '').trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').slice(0, 200);
const yearOf = (y: unknown) => { const n = parseInt(String(y ?? ''), 10); return n > 1400 && n < 2200 ? n : null; };
const oaId = (u: unknown) => { const m = String(u ?? '').match(/W\d{3,12}$/); return m ? m[0] : ''; };

/** "Ada M. Lovelace" -> { given: "Ada M.", family: "Lovelace" } */
export function splitName(name: string): Author {
  const n = clean(name, 120);
  if (n.includes(',')) { const [f, g] = n.split(',', 2); return { given: clean(g, 80), family: clean(f, 80) }; }
  const parts = n.split(' ');
  const family = parts.pop() || '';
  return { given: parts.join(' '), family };
}

/** OpenAlex gives abstracts as an inverted index (word -> positions). Put the words back in order. */
export function abstractFrom(inv: unknown, max = 3000): string {
  if (!inv || typeof inv !== 'object') return '';
  const words: string[] = [];
  let count = 0;
  for (const [w, pos] of Object.entries(inv as Record<string, unknown>)) {
    if (!Array.isArray(pos)) continue;
    for (const p of pos) { if (typeof p === 'number' && p >= 0 && p < 5000) { words[p] = w; count++; } }
    if (count > 5000) break;
  }
  return clean(words.filter((x) => x !== undefined).join(' '), max);
}

const blankAccess = (): Access => ({ free: null, url: '', pdf: '', version: '', license: '', checkedBy: '' });
function finish(s: Omit<Source, 'pdf' | 'oa'>): Source { return { ...s, pdf: s.access.pdf, oa: s.access.free === true }; }

// deno-lint-ignore no-explicit-any
type J = any;

export function fromOpenAlex(w: J): Source | null {
  const title = clean(w?.title ?? w?.display_name);
  if (!title) return null;
  const loc = w?.primary_location || {};
  const best = w?.best_oa_location || {};
  const b = w?.biblio || {};
  const pages = b.first_page ? (b.last_page && b.last_page !== b.first_page ? b.first_page + '–' + b.last_page : String(b.first_page)) : '';
  const doi = normDoi(w?.doi);
  const isOa = w?.open_access?.is_oa;
  const access: Access = {
    free: typeof isOa === 'boolean' ? isOa : null,
    url: https(best?.landing_page_url) || https(w?.open_access?.oa_url) || https(best?.pdf_url),
    pdf: https(best?.pdf_url),
    version: clean(best?.version, 30),
    license: clean(best?.license, 40),
    checkedBy: typeof isOa === 'boolean' ? 'OpenAlex' : '',
  };
  if (access.free && !access.url) access.free = null;   // "free" with no link to it: treat as unknown
  const type = clean(w?.type, 40) || 'other';
  return finish({
    id: oaId(w?.id),
    title,
    authors: (Array.isArray(w?.authorships) ? w.authorships : []).slice(0, 25).map((a: J) => {
      const n = splitName(a?.author?.display_name || '');
      const orcid = clean(a?.author?.orcid, 60).replace(/^https:\/\/orcid\.org\//, '');
      return orcid ? { ...n, orcid } : n;
    }).filter((a: Author) => a.family),
    year: yearOf(w?.publication_year),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(w?.publication_date)) ? String(w.publication_date) : '',
    venue: clean(loc?.source?.display_name, 200),
    publisher: clean(loc?.source?.host_organization_name, 200),
    volume: clean(b.volume, 20), issue: clean(b.issue, 20), pages: clean(pages, 30),
    doi,
    url: https(loc?.landing_page_url) || (doi ? 'https://doi.org/' + doi : '') || https(w?.id),
    type,
    language: clean(w?.language, 8),
    abstract: abstractFrom(w?.abstract_inverted_index),
    inJournal: String(loc?.source?.type || '') === 'journal' && type !== 'preprint',
    retracted: w?.is_retracted === true,
    topic: clean(w?.primary_topic?.field?.display_name || w?.primary_topic?.display_name, 80),
    cites: typeof w?.cited_by_count === 'number' ? w.cited_by_count : null,
    related: (Array.isArray(w?.related_works) ? w.related_works : []).map(oaId).filter(Boolean).slice(0, 10),
    access,
    from: ['OpenAlex'],
  });
}

export function fromCrossref(it: J): Source | null {
  const title = clean(Array.isArray(it?.title) ? it.title[0] : it?.title);
  if (!title) return null;
  const doi = normDoi(it?.DOI);
  const dp = it?.issued?.['date-parts']?.[0]?.[0] ?? it?.published?.['date-parts']?.[0]?.[0];
  return finish({
    id: '', title,
    authors: (Array.isArray(it?.author) ? it.author : []).slice(0, 25).map((a: J) => ({ given: clean(a?.given, 80), family: clean(a?.family ?? a?.name, 80) })).filter((a: Author) => a.family),
    year: yearOf(dp), date: '',
    venue: clean(Array.isArray(it?.['container-title']) ? it['container-title'][0] : it?.['container-title'], 200),
    publisher: clean(it?.publisher, 200),
    volume: clean(it?.volume, 20), issue: clean(it?.issue, 20), pages: clean(it?.page, 30).replace('-', '–'),
    doi, url: doi ? 'https://doi.org/' + doi : https(it?.URL),
    type: clean(it?.type, 40).replace('journal-article', 'article') || 'article',
    language: clean(it?.language, 8), abstract: '', inJournal: it?.type === 'journal-article', retracted: false, topic: '',
    cites: null, related: [], access: blankAccess(), from: ['Crossref'],
  });
}

export function fromDoaj(r: J): Source | null {
  const bj = r?.bibjson || {};
  const title = clean(bj.title);
  if (!title) return null;
  const ids = Array.isArray(bj.identifier) ? bj.identifier : [];
  const doi = normDoi(ids.find((i: J) => String(i?.type).toLowerCase() === 'doi')?.id);
  const links = Array.isArray(bj.link) ? bj.link : [];
  const full = https(links.find((l: J) => String(l?.type).toLowerCase() === 'fulltext')?.url);
  const j = bj.journal || {};
  return finish({
    id: '', title,
    authors: (Array.isArray(bj.author) ? bj.author : []).slice(0, 25).map((a: J) => splitName(a?.name || '')).filter((a: Author) => a.family),
    year: yearOf(bj.year), date: '',
    venue: clean(j.title, 200), publisher: clean(j.publisher, 200), volume: clean(j.volume, 20), issue: clean(j.number, 20),
    pages: bj.start_page ? clean(bj.start_page + (bj.end_page ? '–' + bj.end_page : ''), 30) : '',
    doi, url: full || (doi ? 'https://doi.org/' + doi : ''),
    type: 'article', language: '', abstract: clean(bj.abstract, 3000), inJournal: true, retracted: false, topic: '', cites: null, related: [],
    access: { free: full ? true : null, url: full, pdf: '', version: '', license: '', checkedBy: full ? 'DOAJ' : '' },
    from: ['DOAJ'],
  });
}

/** arXiv answers in Atom XML; read the few fields we need. */
export function fromArxivXml(xml: string): Source[] {
  const out: Source[] = [];
  const pick = (s: string, tag: string) => { const m = s.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>')); return m ? m[1] : ''; };
  for (const m of String(xml).matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const title = clean(pick(e, 'title'));
    if (!title) continue;
    const id = https(clean(pick(e, 'id')).replace(/^http:/, 'https:'));
    const pdfM = e.match(/<link[^>]*title="pdf"[^>]*href="([^"]+)"/) || e.match(/<link[^>]*href="([^"]+)"[^>]*title="pdf"/);
    const pdf = pdfM ? https(pdfM[1].replace(/^http:/, 'https:')) : '';
    out.push(finish({
      id: '', title,
      authors: [...e.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].slice(0, 25).map((a) => splitName(a[1])).filter((a) => a.family),
      year: yearOf(pick(e, 'published').slice(0, 4)), date: '',
      venue: 'arXiv', publisher: '', volume: '', issue: '', pages: '',
      doi: normDoi(pick(e, 'arxiv:doi')), url: id, type: 'preprint', language: '', abstract: clean(pick(e, 'summary'), 3000),
      inJournal: false, retracted: false, topic: '', cites: null, related: [],
      access: { free: true, url: id, pdf, version: 'submittedVersion', license: '', checkedBy: 'arXiv' },
      from: ['arXiv'],
    }));
  }
  return out;
}

const titleKey = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 140);
const famKey = (s: Source) => (s.authors[0]?.family || '').toLowerCase().replace(/[^\p{L}]/gu, '');

/** Same work twice? Same DOI, same OpenAlex id, or same title and first author (a preprint and its published paper). */
export function merge(lists: Source[][], max = 60): Source[] {
  const out: Source[] = [];
  const byKey = new Map<string, Source>();
  for (const list of lists) {
    for (const s of list) {
      const keys = [s.doi ? 'doi:' + s.doi.toLowerCase() : '', s.id ? 'id:' + s.id : '', 't:' + titleKey(s.title) + '|' + famKey(s)].filter(Boolean);
      const hit = keys.map((k) => byKey.get(k)).find(Boolean);
      if (hit) {
        // Keep the published version as the record; a preprint's free copy is kept if the paper has none.
        const keepNew = hit.type === 'preprint' && s.type !== 'preprint';
        const main = keepNew ? s : hit, other = keepNew ? hit : s;
        const merged: Source = { ...main, authors: main.authors.length ? main.authors : other.authors, from: [...main.from], access: { ...main.access } };
        for (const f of ['venue', 'publisher', 'volume', 'issue', 'pages', 'doi', 'abstract', 'topic', 'language', 'date'] as const) if (!merged[f] && other[f]) merged[f] = other[f];
        if (!merged.year && other.year) merged.year = other.year;
        if (merged.cites == null && other.cites != null) merged.cites = other.cites;
        merged.retracted = main.retracted || other.retracted;
        if (merged.access.free !== true && other.access.free === true) merged.access = { ...other.access };
        for (const f of other.from) if (!merged.from.includes(f)) merged.from.push(f);
        merged.pdf = merged.access.pdf; merged.oa = merged.access.free === true;
        const i = out.indexOf(hit); if (i >= 0) out[i] = merged;
        for (const [k, v] of byKey) if (v === hit) byKey.set(k, merged);
        keys.forEach((k) => byKey.set(k, merged));
        continue;
      }
      if (out.length >= max) continue;
      const copy: Source = { ...s, authors: s.authors.slice(), from: s.from.slice(), access: { ...s.access } };
      out.push(copy);
      keys.forEach((k) => byKey.set(k, copy));
    }
  }
  return out;
}

const STOP = new Set('a an and are as at be by for from how in into is it of on or that the this to was were what when where which who why with does do can vs versus der die das und oder ein eine von zu mit'.split(' '));
/** Light stemming so "intervals", "interval" and "intervalling" match. */
export const stem = (w: string) => w.toLowerCase().replace(/ies$/, 'y').replace(/(ing|ed|es|s)$/, '');
export const terms = (q: string) => [...new Set(q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !STOP.has(w)).map(stem))].slice(0, 20);

/**
 * Re-rank OpenAlex's order. OpenAlex's relevance mixes in citation counts, which buries a good recent or
 * specialised match under famous older papers. Here: provider order still counts, plus how many of the
 * question's words are in the title (strongly) and abstract, plus a little for a known free copy.
 * Retracted works go to the end. Citation counts and age are not used.
 */
export function rank(list: Source[], q: string): Source[] {
  const t = terms(q), n = list.length || 1;
  const words = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).map(stem));
  const scored = list.map((s, i) => {
    const tw = words(s.title), aw = words(s.abstract);
    const inT = t.length ? t.filter((x) => tw.has(x)).length / t.length : 0;
    const inA = t.length ? t.filter((x) => aw.has(x)).length / t.length : 0;
    const score = 0.45 * (1 - i / n) + 0.35 * inT + 0.12 * inA + (s.access.free === true ? 0.08 : 0) - (s.retracted ? 10 : 0);
    return { s, score, i };
  });
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  return scored.map((x) => x.s);
}

export const MODES: Record<string, string> = {
  all: 'article|review|book|book-chapter|preprint|dissertation|report',
  papers: 'article|review',
  books: 'book|book-chapter',
  preprints: 'preprint',
  theses: 'dissertation',
};
const LANGS = new Set(['en', 'de', 'fr', 'es', 'ar', 'it', 'pt', 'nl', 'tr']);

export type Query = { q: string; mode: string; openOnly: boolean; fromYear: number | null; lang: string; page: number };
/** Options from the request, checked. */
export function readQuery(body: J): Query | null {
  const q = clean(body?.q, 300);
  if (q.length < 2) return null;
  const mode = Object.prototype.hasOwnProperty.call(MODES, String(body?.mode)) ? String(body.mode) : 'all';
  const lang = LANGS.has(String(body?.lang)) ? String(body.lang) : '';
  const page = Math.min(10, Math.max(1, parseInt(String(body?.page ?? 1), 10) || 1));
  return { q, mode, openOnly: body?.openOnly === true, fromYear: yearOf(body?.fromYear), lang, page };
}

/** OpenAlex filter string for a query. */
export function oaFilter(o: Query): string {
  const f = ['type:' + MODES[o.mode]];
  if (o.openOnly) f.push('is_oa:true');
  if (o.fromYear) f.push('from_publication_date:' + o.fromYear + '-01-01');
  if (o.lang) f.push('language:' + o.lang);
  return f.join(',');
}

/** Long questions read better by meaning; short keyword searches by words. */
export const useSemantic = (q: string) => q.split(/\s+/).filter(Boolean).length >= 7;

/** Cache key: the search, not the student. */
export function cacheKey(o: Query): string {
  return JSON.stringify([o.q.toLowerCase().replace(/\s+/g, ' '), o.mode, o.openOnly, o.fromYear, o.lang, o.page]);
}

/** Up to ten OpenAlex ids for a "related works" lookup. */
export function readIds(body: J): string[] {
  return (Array.isArray(body?.ids) ? body.ids : []).map((x: unknown) => oaId(x)).filter(Boolean).slice(0, 10);
}
