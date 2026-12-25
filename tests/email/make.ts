// Builds one sample email the way send-email does. Sample people only.
import { mail, NO_FACTS } from '../../supabase/functions/_shared/email/copy.ts';
import { factsFrom, esc } from '../../supabase/functions/_shared/email/facts.ts';
import { SESSION } from './samples.ts';
const cal = { google: 'https://calendar.google.com/calendar/render?action=TEMPLATE', ics: 'https://uniskilled.com/session.ics' };
export function make(s: any, over: any = {}) {
  const raw = { ...s.raw, ...over.raw };
  const group = () => { const { price: _p, exam_date: _e, ...x } = SESSION as any; return { ...x, price_per_student: 12 }; };
  const session = over.session !== undefined ? over.session : s.fix ? (s.fix.group ? group() : SESSION) : s.nosession || !raw.sessionId ? null : SESSION;
  const f = session ? factsFrom(session, { amountPaid: raw.amountPaid, now: Date.parse('2027-01-09T14:20:00Z') }) : { ...NO_FACTS, subject: esc(raw.subject || ''), tutorName: esc(raw.tutorName || ''), studentName: esc(raw.studentName || '') };
  return mail(s.t, { f, d: esc(raw), raw, role: over.role !== undefined ? over.role : s.fix?.role || s.role || null, cal: session ? cal : null, b: over.brand });
}
