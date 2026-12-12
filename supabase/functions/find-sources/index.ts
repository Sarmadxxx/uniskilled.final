// find-sources — "Find sources" in Study Campus (#/sources).
//
// POST { action?: 'search', q, mode?, openOnly?, fromYear?, lang?, page? }  → ranked scholarly sources
// POST { action: 'related', ids: [OpenAlex ids] }                            → those works, for the detail panel
// Signed-in students only (verify_jwt, and the user is read from the token, never the body).
//
// One discovery provider: OpenAlex (free API key in the OPENALEX_API_KEY secret; about 1,000 searches a day free,
// then about $1 per 1,000). Unpaywall's DOI endpoint confirms free copies only for recent results OpenAlex is
// unsure about. Searches are cached for 24 hours (the search, never the student) and each student has a daily
// search limit. The student's identity and search words never leave this server together: the providers see
// UniSkilled's requests only, and nothing about who searched is logged.
// Only fixed hosts are contacted, 8 s timeout each, answers capped in size; a provider failure is reported to
// the page as such, never hidden behind sample data.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { withSentry } from './sentry.ts';
import { cacheKey, fromOpenAlex, merge, oaFilter, rank, readIds, readQuery, useSemantic, type Query, type Source } from './sources-logic.ts';

const KEY = Deno.env.get('OPENALEX_API_KEY') ?? '';
const CONTACT = 'info@uniskilled.com';            // the providers ask for a contact address
const UA = 'UniSkilled Study Campus (https://uniskilled.com; mailto:' + CONTACT + ')';
const DAILY_LIMIT = 150;                          // searches per student per day
const PER_PAGE = 20;
const SELECT = 'id,doi,title,display_name,publication_year,publication_date,type,language,authorships,primary_location,best_oa_location,open_access,cited_by_count,biblio,abstract_inverted_index,is_retracted,primary_topic,related_works';
const ORIGINS = new Set(['https://uniskilled.com', 'https://www.uniskilled.com']);
const MAX_BYTES = 4 * 1024 * 1024;

const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });

function cors(req: Request) {
  const o = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.has(o) ? o : 'https://uniskilled.com',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

async function get(url: string): Promise<{ ok: boolean; status: number; json: unknown }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json', 'User-Agent': UA } });
    const text = await res.text();
    if (!res.ok || text.length > MAX_BYTES) return { ok: false, status: res.status, json: null };
    return { ok: true, status: res.status, json: JSON.parse(text) };
  } catch { return { ok: false, status: 0, json: null }; } finally { clearTimeout(t); }
}
const keyParam = () => (KEY ? '&api_key=' + encodeURIComponent(KEY) : '') + '&mailto=' + CONTACT;

// deno-lint-ignore no-explicit-any
type J = any;

async function openAlexSearch(o: Query): Promise<{ list: Source[]; total: number; semantic: boolean } | null> {
  const base = 'https://api.openalex.org/works?per-page=' + PER_PAGE + '&page=' + o.page + '&filter=' + encodeURIComponent(oaFilter(o)) + '&select=' + SELECT + keyParam();
  // Long research questions: search by meaning first (OpenAlex beta, 1 request a second), keywords as the fallback.
  if (useSemantic(o.q) && o.page === 1) {
    const r = await get(base + '&search.semantic=' + encodeURIComponent(o.q));
    const rs = (r.json as J)?.results;
    if (r.ok && Array.isArray(rs) && rs.length) return { list: rs.map(fromOpenAlex).filter(Boolean) as Source[], total: Number((r.json as J)?.meta?.count) || rs.length, semantic: true };
  }
  const r = await get(base + '&search=' + encodeURIComponent(o.q));
  if (!r.ok) { console.error('find-sources: OpenAlex search failed', { status: r.status, keyed: !!KEY }); return null; }
  const rs = (r.json as J)?.results;
  return { list: (Array.isArray(rs) ? rs : []).map(fromOpenAlex).filter(Boolean) as Source[], total: Number((r.json as J)?.meta?.count) || 0, semantic: false };
}

/** Recent works whose free copy OpenAlex does not know yet: ask Unpaywall by DOI (at most 5 per search). */
async function checkAccess(list: Source[]): Promise<number> {
  const since = new Date().getFullYear() - 2;
  const need = list.filter((s) => s.doi && s.access.free !== true && (s.year ?? 0) >= since).slice(0, 5);
  let found = 0;
  await Promise.all(need.map(async (s) => {
    const r = await get('https://api.unpaywall.org/v2/' + encodeURIComponent(s.doi) + '?email=' + CONTACT);
    const loc = (r.json as J)?.best_oa_location;
    const url = String(loc?.url || ''), pdf = String(loc?.url_for_pdf || '');
    if (r.ok && /^https:\/\//i.test(url)) {
      s.access = { free: true, url: url.slice(0, 600), pdf: /^https:\/\//i.test(pdf) ? pdf.slice(0, 600) : '', version: String(loc?.version || '').slice(0, 30), license: String(loc?.license || '').slice(0, 40), checkedBy: 'Unpaywall' };
      s.pdf = s.access.pdf; s.oa = true; found++;
      if (!s.from.includes('Unpaywall')) s.from.push('Unpaywall');
    } else if (r.ok && (r.json as J)?.is_oa === false && s.access.free === null) {
      s.access.free = false; s.access.checkedBy = 'Unpaywall';
    }
  }));
  return found;
}

async function sha(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
}

Deno.serve(withSentry('find-sources', async (req: Request) => {
  const h = cors(req);
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...h, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = req.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const { data: who } = token ? await sb.auth.getUser(token) : { data: null };
  const uid = who?.user?.id;
  if (!uid) return json({ error: 'Please sign in to search.' }, 401);

  let body: J;
  try { body = await req.json(); } catch { return json({ error: 'Invalid request' }, 400); }

  if (body?.action === 'related') {
    const ids = readIds(body);
    if (!ids.length) return json({ results: [] });
    const r = await get('https://api.openalex.org/works?per-page=10&filter=' + encodeURIComponent('openalex_id:' + ids.join('|')) + '&select=' + SELECT + keyParam());
    if (!r.ok) { console.error('find-sources: OpenAlex related lookup failed', { status: r.status }); return json({ error: 'Related works could not be loaded.' }, 502); }
    const rs = (r.json as J)?.results;
    return json({ results: (Array.isArray(rs) ? rs : []).map(fromOpenAlex).filter(Boolean) });
  }

  const o = readQuery(body);
  if (!o) return json({ error: 'Please type at least two letters.' }, 400);

  const { data: allowed, error: limErr } = await sb.rpc('find_sources_count', { p_user: uid, p_limit: DAILY_LIMIT });
  if (limErr) console.error('find-sources: search counter failed (non-critical)', limErr.message);
  else if (allowed === false) return json({ error: 'You have reached today’s search limit. It resets at midnight UTC.' }, 429);

  const ck = 'q:' + await sha(cacheKey(o));
  const { data: hit } = await sb.from('find_sources_cache').select('value').eq('key', ck).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (hit?.value) return json({ ...(hit.value as J), cached: true });

  const found = await openAlexSearch(o);
  if (!found) return json({ error: 'The scholarly index could not be reached. Please try again in a minute.', providers: { OpenAlex: 'failed' } }, 502);

  const list = merge([found.list], 60);
  const unpaywall = await checkAccess(list);
  const results = rank(list, o.q);
  const value = {
    results, page: o.page, total: found.total, more: o.page * PER_PAGE < found.total && o.page < 10,
    semantic: found.semantic, providers: { OpenAlex: 'ok', Unpaywall: unpaywall ? 'found ' + unpaywall : 'checked' },
  };
  const { error: cErr } = await sb.from('find_sources_cache').upsert({ key: ck, value, hits: 0, expires_at: new Date(Date.now() + 864e5).toISOString() });
  if (cErr) console.error('find-sources: cache write failed (non-critical)', cErr.message);
  return json(value);
}));
