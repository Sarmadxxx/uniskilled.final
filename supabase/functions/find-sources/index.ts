// find-sources — "Find sources" in Study Campus: searches free scholarly indexes for a student's topic.
//
// POST { q, openOnly?, fromYear? } — signed-in users only (verify_jwt).
// Asks, in parallel: OpenAlex (250M+ works), Crossref (DOI records), arXiv (preprints) and DOAJ
// (open-access journals); then Unpaywall for a free PDF of the top results that have a DOI but no
// free copy yet. All of these are free public services; no key, no cost.
// The student's search goes from this server, so the services never see who is asking. Nothing is
// stored or logged here. Only fixed hosts are contacted (no user-supplied URLs), 7 s timeout each,
// answers capped in size, and a service that fails is simply left out.
// NOT DEPLOYED until approved: Actions → "Deploy server functions" → find-sources.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { fromArxivXml, fromCrossref, fromDoaj, fromOpenAlex, merge, readQuery, type Source } from './sources-logic.ts';

const CONTACT = 'info@uniskilled.com';   // the services ask for a contact address ("polite pool")
const UA = 'UniSkilled Study Campus (https://uniskilled.com; mailto:' + CONTACT + ')';
const cors = {
  'Access-Control-Allow-Origin': 'https://uniskilled.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const MAX_BYTES = 3 * 1024 * 1024;

async function get(url: string, accept = 'application/json'): Promise<string | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, redirect: 'follow', headers: { Accept: accept, 'User-Agent': UA } });
    if (!res.ok) return null;
    const text = await res.text();
    return text.length > MAX_BYTES ? null : text;
  } catch { return null; } finally { clearTimeout(t); }
}
const getJson = async (url: string) => { const t = await get(url); if (!t) return null; try { return JSON.parse(t); } catch { return null; } };

async function openAlex(q: string, openOnly: boolean, fromYear: number | null): Promise<Source[]> {
  const f = ['type:article|preprint|book|book-chapter|review'];
  if (openOnly) f.push('is_oa:true');
  if (fromYear) f.push('from_publication_date:' + fromYear + '-01-01');
  const u = 'https://api.openalex.org/works?search=' + encodeURIComponent(q) + '&per-page=15&filter=' + encodeURIComponent(f.join(',')) +
    '&select=id,doi,title,display_name,publication_year,authorships,primary_location,best_oa_location,open_access,cited_by_count,type,biblio&mailto=' + CONTACT;
  const j = await getJson(u);
  return (j?.results || []).map(fromOpenAlex).filter(Boolean) as Source[];
}
async function crossref(q: string, fromYear: number | null): Promise<Source[]> {
  const u = 'https://api.crossref.org/works?query.bibliographic=' + encodeURIComponent(q) + '&rows=8' +
    (fromYear ? '&filter=from-pub-date:' + fromYear : '') + '&select=DOI,title,author,issued,published,container-title,type,URL,volume,issue,page&mailto=' + CONTACT;
  const j = await getJson(u);
  return (j?.message?.items || []).map(fromCrossref).filter(Boolean) as Source[];
}
async function arxiv(q: string): Promise<Source[]> {
  const terms = q.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().split(/\s+/).slice(0, 8).map((w) => 'all:' + w).join('+AND+');
  if (!terms) return [];
  const x = await get('https://export.arxiv.org/api/query?search_query=' + terms + '&max_results=6&sortBy=relevance', 'application/atom+xml');
  return x ? fromArxivXml(x) : [];
}
async function doaj(q: string): Promise<Source[]> {
  const j = await getJson('https://doaj.org/api/search/articles/' + encodeURIComponent(q.replace(/[/\\]/g, ' ')) + '?page=1&pageSize=6');
  return (j?.results || []).map(fromDoaj).filter(Boolean) as Source[];
}
async function unpaywall(list: Source[]) {
  const need = list.filter((s) => s.doi && !s.pdf).slice(0, 6);
  await Promise.all(need.map(async (s) => {
    const j = await getJson('https://api.unpaywall.org/v2/' + encodeURIComponent(s.doi) + '?email=' + CONTACT);
    const loc = j?.best_oa_location;
    const pdf = String(loc?.url_for_pdf || loc?.url || '');
    if (/^https:\/\//i.test(pdf)) { s.pdf = pdf.slice(0, 600); s.oa = true; if (!s.from.includes('Unpaywall')) s.from.push('Unpaywall'); }
  }));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  let body: unknown;
  try { body = await req.json(); } catch { return json({ error: 'Invalid request' }, 400); }
  const o = readQuery(body);
  if (!o) return json({ error: 'Please type at least two letters.' }, 400);

  const [oa, cr, ax, dj] = await Promise.all([
    openAlex(o.q, o.openOnly, o.fromYear),
    crossref(o.q, o.fromYear),
    o.fromYear && o.fromYear > new Date().getFullYear() ? Promise.resolve([]) : arxiv(o.q),
    doaj(o.q),
  ]);
  let list = merge([oa, cr, dj, ax], 25);
  await unpaywall(list);
  if (o.fromYear) list = list.filter((s) => !s.year || s.year >= o.fromYear!);
  if (o.openOnly) list = list.filter((s) => s.oa);
  const asked = { OpenAlex: oa.length, Crossref: cr.length, arXiv: ax.length, DOAJ: dj.length };
  return json({ results: list, asked });
});
