// Turns a session row into display-ready facts, in the READER'S time zone when we know it, otherwise the lesson's.
import type { Facts } from './copy.ts';
import { NO_FACTS } from './copy.ts';
export const esc = (v: any): any => typeof v === 'string' ? v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  : Array.isArray(v) ? v.map(esc) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, esc(x)])) : v;
const okZone = (z: any) => { try { new Intl.DateTimeFormat('en-GB', { timeZone: z }); return !!z; } catch { return false; } };
/** users.timezone is "UTC" for every account today (nobody sets it), so UTC counts as "not known". */
export const readerZone = (userTz: any, lessonTz: any) => okZone(userTz) && userTz !== 'UTC' ? userTz : okZone(lessonTz) ? lessonTz : 'Europe/Berlin';
const money = (n: any, cur: any) => isFinite(Number(n)) && n !== null && n !== '' ? `${String(cur).toUpperCase() === 'USD' ? '$' : '€'}${Number(n).toFixed(2)}` : '';
export function factsFrom(s: any, o: { userTz?: string; amountPaid?: number; now?: number; intl?: string } = {}): Facts {
  if (!s) return { ...NO_FACTS };
  const tz = readerZone(o.userTz, s.timezone), L = o.intl || 'en-GB', city = tz.split('/').pop()!.replace(/_/g, ' ');
  const F = (d: Date, x: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(L, { timeZone: tz, ...x }).format(d);
  const st = s.starts_at ? new Date(s.starts_at) : null, ok = st && !isNaN(st.getTime()), dur = Number(s.duration_minutes) || 60;
  const hm = (d: Date) => F(d, { hour: '2-digit', minute: '2-digit', hour12: false });
  const long = (d: Date) => F(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/,/g, '');
  const due = s.payment_due_at ? new Date(s.payment_due_at) : null, left = due ? Math.floor((due.getTime() - (o.now ?? Date.now())) / 60000) : 0;
  const ex = /^\d{4}-\d{2}-\d{2}$/.test(String(s.exam_date || '')) ? new Intl.DateTimeFormat(L, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(s.exam_date + 'T12:00:00Z')).replace(/,/g, '') : '';
  // Old rows without a start instant: show the stored date and time as they are.
  const pd = /^\d{4}-\d{2}-\d{2}/.test(String(s.scheduled_date || '')) ? new Date(String(s.scheduled_date).slice(0, 10) + 'T12:00:00Z') : null;
  const plain = pd && !isNaN(pd.getTime()) ? new Intl.DateTimeFormat(L, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(pd).replace(/,/g, '') : '';
  const price = s.price ?? s.price_per_student, paid = o.amountPaid, credit = paid !== undefined && isFinite(Number(price)) ? Math.round((Number(price) - paid) * 100) / 100 : 0;
  return esc({ ref: String(s.id || '').slice(0, 8).toUpperCase(), subject: s.subject || '', tutorName: s.tutor_name || '', studentName: s.student_name || '',
    weekday: ok ? F(st!, { weekday: 'short' }) : '', day: ok ? F(st!, { day: 'numeric' }) : '', month: ok ? F(st!, { month: 'short' }) : '', date: ok ? long(st!) : plain,
    time: ok ? `${hm(st!)} – ${hm(new Date(st!.getTime() + dur * 60000))}, ${city} time` : s.scheduled_time ? `${String(s.scheduled_time).slice(0, 5)}, ${city} time` : '', duration: `${dur} minutes`,
    amount: money(paid ?? price, s.currency), listPrice: money(price, s.currency), credit: credit > 0 ? money(credit, s.currency) : '',
    due: due && !isNaN(due.getTime()) ? `${F(due, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/,/g, '')} at ${hm(due)} (${city} time)` : '',
    dueLeft: left > 0 ? (left < 90 ? `${left} minutes` : `${Math.round(left / 60)} hours`) : '', kind: s.price_per_student !== undefined ? 'group' : 'one-to-one', examDate: ex });
}
