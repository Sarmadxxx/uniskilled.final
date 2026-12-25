import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { emailLang, makeT, localizeEnglishDate, localizeSentence, DIR } from './i18n.ts';
import { mail, missing, NO_FACTS, TYPES_PROPOSED } from '../_shared/email/copy.ts';
import { factsFrom, cityAr, esc } from '../_shared/email/facts.ts';
import { UNISKILLED } from '../_shared/email/brand.ts';
import { send, contentKey } from '../_shared/email/sender.ts';

// UniSkilled transactional email: decides who gets what, then hands over to ../_shared/email
// (copy.ts and copy-ar.ts = every text, layout.ts = the design, sender.ts = retries, no double sending).
// Lesson details always come from the database when a sessionId is given.

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const SITE = 'https://uniskilled.com';
const ALWAYS_ALLOWED = ['info@uniskilled.com'];
// The only emails a signed-in user may trigger from the browser, and only to their own session partner.
const USER_SENDABLE_TYPES = ['booking_request', 'awaiting_payment', 'booking_declined'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function maskEmail(e: string): string {
  const [u, d] = e.split('@');
  return (u ? u.slice(0, 2) + '***' : '***') + '@' + (d || '');
}

// ── Calendar links (only for real one-to-one sessions with a start time)
// The .ics link carries a signature so only people who received the email can open it.
type CalLinks = { google: string; ics: string } | null;
async function calendarToken(sessionId: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(SERVICE_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('cal:' + sessionId));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
const icsStamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
async function calendarLinks(s: any): Promise<CalLinks> {
  if (!s || !s.id || !s.starts_at || s.price_per_student !== undefined) return null;
  const start = new Date(s.starts_at);
  if (isNaN(start.getTime())) return null;
  const end = s.ends_at ? new Date(s.ends_at) : new Date(start.getTime() + (Number(s.duration_minutes) || 60) * 60000);
  const room = `${SITE}/classroom.html?session=${encodeURIComponent(s.id)}`;
  const g = new URLSearchParams({
    action: 'TEMPLATE',
    text: `UniSkilled lesson: ${s.subject || 'Tutoring session'}`,
    dates: `${icsStamp(start)}/${icsStamp(end)}`,
    details: `Online lesson on UniSkilled.\nJoin here: ${room}`,
    location: room,
  });
  const token = await calendarToken(s.id);
  return {
    google: `https://calendar.google.com/calendar/render?${g.toString()}`,
    ics: `${Deno.env.get('SUPABASE_URL')}/functions/v1/session-calendar?s=${encodeURIComponent(s.id)}&t=${token}`,
  };
}

Deno.serve(async (req) => {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', SERVICE_KEY);
    const header = req.headers.get('Authorization') || '';
    const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const isServer = safeEqual(bearer, SERVICE_KEY);

    let callerId: string | null = null;
    if (!isServer) {
      if (!bearer) return json({ error: 'Not signed in.' }, 401);
      const { data: authData, error: authErr } = await sb.auth.getUser(bearer);
      if (authErr || !authData?.user) return json({ error: 'Not signed in.' }, 401);
      callerId = authData.user.id;
    }

    const parsed = await req.json();
    const type = String(parsed.type || '');
    const raw: any = parsed.data || {};
    let to = '';
    let recipientId: string | null = null;

    if (isServer) {
      to = String(parsed.to || '').trim().toLowerCase();
      if (!to && parsed.to_user_id) {
        recipientId = String(parsed.to_user_id);
        const { data: ru } = await sb.from('users').select('email').eq('id', recipientId).maybeSingle();
        to = String(ru?.email || '').trim().toLowerCase();
      }
    } else {
      if (!USER_SENDABLE_TYPES.includes(type)) return json({ error: 'Not allowed' }, 403);
      recipientId = String(parsed.to_user_id || '');
      if (!UUID.test(recipientId) || recipientId === callerId) return json({ error: 'Not allowed' }, 403);
      const { data: shared } = await sb.from('sessions').select('id')
        .or(`and(student_id.eq.${callerId},tutor_id.eq.${recipientId}),and(tutor_id.eq.${callerId},student_id.eq.${recipientId})`)
        .limit(1);
      if (!shared || shared.length === 0) return json({ error: 'Not allowed' }, 403);
      const { data: ru } = await sb.from('users').select('email').eq('id', recipientId).maybeSingle();
      to = String(ru?.email || '').trim().toLowerCase();
    }

    if (!to) return json({ error: 'Recipient not found' }, 404);
    if (!/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(to)) return json({ error: 'Invalid recipient' }, 400);
    if (!ALWAYS_ALLOWED.includes(to)) {
      const { data: u } = await sb.from('users').select('id').ilike('email', to).limit(1);
      if (!u || u.length === 0) return json({ error: 'Recipient not allowed' }, 403);
      if (!recipientId) recipientId = u[0].id;
    }

    let session: any = null;
    const sid = String(raw.sessionId || '');
    const gid = String(raw.groupSessionId || '');
    if (UUID.test(sid)) {
      const { data: s } = await sb.from('sessions').select('*').eq('id', sid).maybeSingle();
      if (s && (isServer || ((s.student_id === callerId && s.tutor_id === recipientId) || (s.tutor_id === callerId && s.student_id === recipientId)))) session = s;
    } else if (isServer && UUID.test(gid)) {
      const { data: g } = await sb.from('group_sessions').select('*').eq('id', gid).maybeSingle();
      if (g) session = { ...g, student_name: raw.studentName || '' };
    }

    // From the browser: only about a real booking of these two people, sent by the right side, in the
    // state the email talks about. Everything shown comes from the database, never from the browser.
    if (!isServer) {
      const RULE: Record<string, [string, string]> = { booking_request: ['student_id', 'pending'], awaiting_payment: ['tutor_id', 'awaiting_payment'], booking_declined: ['tutor_id', 'declined'] };
      const [side, state] = RULE[type];
      if (!session || session[side] !== callerId || session.status !== state) return json({ error: 'Not allowed' }, 403);
      for (const k of Object.keys(raw)) delete raw[k];
      Object.assign(raw, { sessionId: session.id, subject: session.subject || '', notes: type === 'booking_request' ? session.notes || '' : '' });
    }

    // The language each person chose on the website; English when none is chosen or it isn't supported yet.
    const isAdminType = type.startsWith('admin_') || type === 'dispute_opened_admin';
    const langOf = async (uid: string | null): Promise<string> => {
      if (!uid || isAdminType) return 'en';
      try {
        const { data: au } = await sb.auth.admin.getUserById(uid);
        return emailLang(au?.user?.user_metadata?.ui_locale);
      } catch { return 'en'; }
    };
    let role: 'student' | 'tutor' | null = raw.role === 'tutor' || raw.role === 'student' ? raw.role : null;
    if (!role && session && recipientId) role = recipientId === session.tutor_id ? 'tutor' : recipientId === session.student_id ? 'student' : null;
    if (!role) {
      if (['booking_request', 'payment_received', 'payout_sent', 'payment_expired_tutor', 'group_session_cancelled_tutor', 'booking_accepted_tutor', 'request_nudge_tutor', 'request_expired_tutor', 'welcome_tutor'].includes(type)) role = 'tutor';
      else if (['booking_request_sent', 'awaiting_payment', 'booking_confirmed', 'booking_declined', 'payment_expired', 'payment_reminder', 'group_session_cancelled', 'rate_lesson', 'request_expired_student', 'course_request_match', 'payment_under_review', 'welcome_student'].includes(type)) role = 'student';
    }

    // Dates and decisions that other functions write in English, in the reader's language.
    const DATE_FIELDS = ['date', 'time', 'prevWhen', 'releaseAt'];
    const words = (lang: string) => {
      const d: any = esc(raw);
      if (lang === 'en') return d;
      const t = makeT(lang);
      for (const k of DATE_FIELDS) if (typeof d[k] === 'string') d[k] = cityAr(localizeEnglishDate(d[k], lang, t));
      if (typeof d.outcome === 'string') d.outcome = localizeSentence(d.outcome, lang, t);
      return d;
    };

    // One email, in the reader's language and time zone. Returns null when the type is unknown or not switched on.
    const sendOne = async (kind: string, address: string, uid: string | null, side: 'student' | 'tutor' | null, links: CalLinks): Promise<boolean | null> => {
      if (TYPES_PROPOSED.includes(kind)) return null;
      const lang = await langOf(uid);
      const { data: ru } = uid ? await sb.from('users').select('timezone').eq('id', uid).maybeSingle() : { data: null };
      const paid = side !== 'tutor' && raw.amountPaid !== undefined && raw.amountPaid !== null && isFinite(Number(raw.amountPaid)) ? Number(raw.amountPaid) : undefined;
      const d = words(lang);
      const f = session ? factsFrom(session, { userTz: ru?.timezone, amountPaid: paid, lang }) : { ...NO_FACTS, subject: d.subject || '', tutorName: d.tutorName || '', studentName: d.studentName || '', date: d.date || '' };
      if (!f.studentName && d.studentName) f.studentName = d.studentName;
      if (!f.tutorName && d.tutorName) f.tutorName = d.tutorName;
      const m = mail(kind, { f, d, raw: { ...raw, subject: raw.subject || session?.subject || '' }, role: side, lang, cal: links ? { google: links.google.replace(/&/g, '&amp;'), ics: links.ics.replace(/&/g, '&amp;') } : null });
      if (!m) { console.error(`email ${kind} not sent, missing: ${missing(kind, d).join(', ') || 'unknown type'}`); return missing(kind, d).length ? false : null; }
      const r = await send(m, { apiKey: RESEND_API_KEY, to: address, brand: UNISKILLED, lang, dir: DIR[lang] || 'ltr', key: await contentKey(m, kind, String(session?.id || ''), address) });
      console.log(`email ${kind} (${lang}) -> ${maskEmail(address)}: ${r.ok ? r.id : r.error} (try ${r.tries})`);
      return r.ok;
    };

    let cal: CalLinks = null;
    if (session && ['booking_confirmed', 'payment_received', 'session_reminder'].includes(type)) {
      try { cal = await calendarLinks(session); } catch (e) { console.error('calendar links failed (non-critical):', String(e)); }
    }
    const ok = await sendOne(type, to, recipientId, role, cal);
    if (ok === null) return json({ error: 'Unknown email type' }, 400);

    // The person who started it gets their own copy.
    if (ok && !isServer && callerId) {
      const copyType = type === 'booking_request' ? 'booking_request_sent' : type === 'awaiting_payment' ? 'booking_accepted_tutor' : '';
      if (copyType) {
        const { data: cu } = await sb.from('users').select('email').eq('id', callerId).maybeSingle();
        const callerEmail = String(cu?.email || '').trim().toLowerCase();
        if (callerEmail) await sendOne(copyType, callerEmail, callerId, copyType === 'booking_request_sent' ? 'student' : 'tutor', null);
      }
    }

    return json({ ok }, ok ? 200 : 500);
  } catch (err) {
    console.error('Email error:', String(err));
    return json({ error: 'Email could not be sent' }, 500);
  }
});
