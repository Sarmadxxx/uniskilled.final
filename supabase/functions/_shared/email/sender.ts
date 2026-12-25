// Sends one email safely: refuses incomplete ones, retries short outages, and never sends the same event twice.
import type { Mail } from './layout.ts'; import { renderHtml, renderText } from './layout.ts'; import type { Brand } from './brand.ts';
export type Outcome = { ok: boolean; id?: string; tries: number; error?: string };
type Opts = { apiKey: string; to: string; key: string; brand: Brand; lang?: string; dir?: 'ltr' | 'rtl'; unsubscribe?: string; fetcher?: typeof fetch; wait?: (ms: number) => Promise<void>; log?: (o: Outcome & { type: string; key: string }) => Promise<void> };
/** One key per event and reader, for example "booking_confirmed/<session>/<user>". Resend drops a repeat of the same key for 24 hours. */
export const eventKey = (type: string, subjectId: string, userId: string, extra = '') => [type, subjectId, userId, extra].filter(Boolean).join('/').slice(0, 256);
/** Same event, same reader, same text = same key. A changed text is a new email, so nothing legitimate is dropped. */
export async function contentKey(m: Mail | null, type: string, id: string, to: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${to}|${m?.subject}|${JSON.stringify(m)}`)));
  return eventKey(type, id || 'none', Array.from(d.slice(0, 12)).map((x) => x.toString(16).padStart(2, '0')).join(''));
}
export async function send(m: Mail | null, o: Opts): Promise<Outcome> {
  const done = async (r: Outcome) => { try { await o.log?.({ ...r, type: m?.type || 'unknown', key: o.key }); } catch { /* a failed log never blocks an email */ } return r; };
  if (!m) return done({ ok: false, tries: 0, error: 'incomplete email refused' });
  if (!/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(o.to)) return done({ ok: false, tries: 0, error: 'invalid address' });
  const plain = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/[\r\n]+/g, ' ');
  const body = JSON.stringify({ from: `${o.brand.senderName.replace(/[<>"\r\n]/g, '')} <${o.brand.from}>`, to: [o.to], reply_to: o.brand.replyTo, subject: plain(m.subject), html: renderHtml(m, o.brand, o.lang, o.dir), text: renderText(m, o.brand, o.lang),
    ...(o.unsubscribe ? { headers: { 'List-Unsubscribe': `<${o.unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}) });
  const wait = o.wait || ((ms) => new Promise((r) => setTimeout(r, ms))); let error = '';
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await (o.fetcher || fetch)('https://api.resend.com/emails', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${o.apiKey}`, 'Idempotency-Key': o.key }, body });
      const j: any = await r.json().catch(() => ({}));
      if (r.ok) return done({ ok: true, id: j.id, tries: i });
      error = `HTTP ${r.status}`; if (r.status !== 429 && r.status < 500) return done({ ok: false, tries: i, error });
    } catch { error = 'no connection'; }
    if (i < 3) await wait(500 * 4 ** (i - 1));
  }
  return done({ ok: false, tries: 3, error });
}
