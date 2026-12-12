// find-sources: turning each service's answer into one common shape, merging and ranking.
// Pure functions (no network), so they can be unit-tested: tests/functions/find-sources.test.ts

export type Author = { given: string; family: string };
export type Source = {
  title: string;
  authors: Author[];
  year: number | null;
  venue: string;
  volume: string;
  issue: string;
  pages: string;
  doi: string;          // as published, no https://doi.org/ prefix (compare in lower case)
  url: string;          // landing page
  pdf: string;          // free full text, when one is known
  oa: boolean;          // free to read
  type: string;         // article, preprint, book, chapter, …
  cites: number | null; // times cited (OpenAlex)
  from: string[];       // which services returned it
};

const clean = (s: unknown, max = 400) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const https = (u: unknown) => { const s = String(u ?? '').trim(); return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s.slice(0, 600) : ''; };
export const normDoi = (d: unknown) => String(d ?? '').trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').slice(0, 200);
const yearOf = (y: unknown) => { const n = parseInt(String(y ?? ''), 10); return n > 1400 && n < 2200 ? n : null; };

/** "Ada M. Lovelace" -> { given: "Ada M.", family: "Lovelace" } */
export function splitName(name: string): Author {
  const n = clean(name, 120);
  if (n.includes(',')) { const [f, g] = n.split(',', 2); return { given: clean(g, 80), family: clean(f, 80) }; }
  const parts = n.split(' ');
  const family = parts.pop() || '';
  return { given: parts.join(' '), family };
}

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
  return {
    title,
    authors: (Array.isArray(w?.authorships) ? w.authorships : []).slice(0, 20).map((a: J) => splitName(a?.author?.display_name || '')).filter((a: Author) => a.family),
    year: yearOf(w?.publication_year),
    venue: clean(loc?.source?.display_name, 200),
    volume: clean(b.volume, 20), issue: clean(b.issue, 20), pages: clean(pages, 30),
    doi,
    url: https(loc?.landing_page_url) || (doi ? 'https://doi.org/' + doi : https(w?.id)),
    pdf: https(best?.pdf_url) || https(loc?.pdf_url),
    oa: !!w?.open_access?.is_oa,
    type: clean(w?.type, 40) || 'article',
    cites: typeof w?.cited_by_count === 'number' ? w.cited_by_count : null,
    from: ['OpenAlex'],
  };
}

export function fromCrossref(it: J): Source | null {
  const title = clean(Array.isArray(it?.title) ? it.title[0] : it?.title);
  if (!title) return null;
  const doi = normDoi(it?.DOI);
  const dp = it?.issued?.['date-parts']?.[0]?.[0] ?? it?.published?.['date-parts']?.[0]?.[0];
  return {
    title,
    authors: (Array.isArray(it?.author) ? it.author : []).slice(0, 20).map((a: J) => ({ given: clean(a?.given, 80), family: clean(a?.family ?? a?.name, 80) })).filter((a: Author) => a.family),
    year: yearOf(dp),
    venue: clean(Array.isArray(it?.['container-title']) ? it['container-title'][0] : it?.['container-title'], 200),
    volume: clean(it?.volume, 20), issue: clean(it?.issue, 20), pages: clean(it?.page, 30).replace('-', '–'),
    doi,
    url: doi ? 'https://doi.org/' + doi : https(it?.URL),
    pdf: '',
    oa: false,
    type: clean(it?.type, 40).replace('journal-article', 'article') || 'article',
    cites: null,
    from: ['Crossref'],
  };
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
  return {
    title,
    authors: (Array.isArray(bj.author) ? bj.author : []).slice(0, 20).map((a: J) => splitName(a?.name || '')).filter((a: Author) => a.family),
    year: yearOf(bj.year),
    venue: clean(j.title, 200), volume: clean(j.volume, 20), issue: clean(j.number, 20),
    pages: bj.start_page ? clean(bj.start_page + (bj.end_page ? '–' + bj.end_page : ''), 30) : '',
    doi,
    url: full || (doi ? 'https://doi.org/' + doi : ''),
    pdf: '',
    oa: true,                       // DOAJ lists open-access journals only
    type: 'article', cites: null, from: ['DOAJ'],
  };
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
    const authors = [...e.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].slice(0, 20).map((a) => splitName(a[1])).filter((a) => a.family);
    out.push({
      title, authors,
      year: yearOf(pick(e, 'published').slice(0, 4)),
      venue: 'arXiv', volume: '', issue: '', pages: '',
      doi: normDoi(pick(e, 'arxiv:doi')),
      url: id,
      pdf: pdfM ? https(pdfM[1].replace(/^http:/, 'https:')) : '',
      oa: true, type: 'preprint', cites: null, from: ['arXiv'],
    });
  }
  return out;
}

const titleKey = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 120);

/** Merge lists in order of trust (first list first). Same DOI or same title = same work: fill in gaps, keep one. */
export function merge(lists: Source[][], max = 25): Source[] {
  const out: Source[] = [];
  const byKey = new Map<string, Source>();
  for (const list of lists) {
    for (const s of list) {
      const keys = [s.doi ? 'doi:' + s.doi.toLowerCase() : '', 't:' + titleKey(s.title)].filter(Boolean);
      const hit = keys.map((k) => byKey.get(k)).find(Boolean);
      if (hit) {
        for (const f of ['venue', 'volume', 'issue', 'pages', 'doi', 'pdf'] as const) if (!hit[f] && s[f]) hit[f] = s[f];
        if (!hit.year && s.year) hit.year = s.year;
        if (!hit.authors.length && s.authors.length) hit.authors = s.authors;
        hit.oa = hit.oa || s.oa || !!hit.pdf;
        for (const f of s.from) if (!hit.from.includes(f)) hit.from.push(f);
        keys.forEach((k) => byKey.set(k, hit));
        continue;
      }
      if (out.length >= max) continue;
      const copy = { ...s, authors: s.authors.slice(), from: s.from.slice(), oa: s.oa || !!s.pdf };
      out.push(copy);
      keys.forEach((k) => byKey.set(k, copy));
    }
  }
  return out;
}

/** Options from the request, checked. */
export function readQuery(body: J): { q: string; openOnly: boolean; fromYear: number | null } | null {
  const q = clean(body?.q, 200);
  if (q.length < 2) return null;
  const y = yearOf(body?.fromYear);
  return { q, openOnly: body?.openOnly === true, fromYear: y };
}
