import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { withSentry } from './sentry.ts';
import { mail, NO_FACTS } from '../_shared/email/copy.ts';
import { esc } from '../_shared/email/facts.ts';
import { UNISKILLED } from '../_shared/email/brand.ts';
import { send as sendMail, eventKey } from '../_shared/email/sender.ts';
import type { Mail } from '../_shared/email/layout.ts';

// Study Campus — the morning email. Runs every hour at :07 (pg_cron job "studyhq-reminders").
//
// Only students who turned it on in Study Campus → Settings get it, at the hour they chose, in
// their own time zone, and only on days with something to do: tasks planned for today (or still
// open from earlier days), assignments due today or in the next two days, and exams in the next
// seven days. A day with nothing due sends nothing.
//
// Each student is "claimed" first (last_sent_on set to their local date only if it is not set
// yet), so a slow or repeated run can never send the same email twice.
//
// The Sunday summary (weekly_email): Sunday at 18:00 in the student's time zone, what they got done
// this week and what is coming next week. Same claim-first rule (weekly_sent_on), so never twice.
//
// Deployed 27 Nov 2026 after approval (Sunday summary added 28 Nov 2026). The design, texts and sending are shared
// with every other UniSkilled email (../_shared/email).
// Study Campus is in English, so is this email.

const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const DAY = 86400000;
const MAX_LINES = 8;

function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function isTrustedCaller(req: Request, supabase: any): Promise<boolean> {
  const header = req.headers.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (safeEqual(token, SERVICE_KEY)) return true;
  const cronSecret = req.headers.get('x-cron-secret') || '';
  if (!cronSecret) return false;
  const { data, error } = await supabase.rpc('verify_cron_secret', { p_secret: cronSecret });
  return !error && data === true;
}

// The student's local date (YYYY-MM-DD) and hour, in their own time zone.
function localNow(tz: string, now: Date): { date: string; hour: number } {
  let zone = tz;
  try { new Intl.DateTimeFormat('en-GB', { timeZone: zone }); } catch { zone = 'Europe/Berlin'; }
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
function localWeekday(tz: string, now: Date): number { // 0 = Sunday
  let zone = tz;
  try { new Intl.DateTimeFormat('en-GB', { timeZone: zone }); } catch { zone = 'Europe/Berlin'; }
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short' }).format(now));
}
const WEEKLY_HOUR = 18;
const addDays = (ymd: string, n: number) => new Date(Date.parse(ymd + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);
function localDate(iso: string, tz: string): string { return localNow(tz, new Date(iso)).date; }

// One line of the email: what it is and how many days from today. whenText() words it.
type Line = { kind: 'exam' | 'assignment' | 'task'; title: string; course: string | null; days: number; late: boolean };
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

async function linesFor(supabase: any, userId: string, tz: string, today: string): Promise<Line[]> {
  const out: Line[] = [];
  const { data: items } = await supabase.from('study_items')
    .select('kind, title, course_label, due_at, planned_for, status')
    .eq('user_id', userId).in('kind', ['task', 'assignment']).neq('status', 'done').limit(500);
  for (const i of items || []) {
    if (i.kind === 'assignment' && i.due_at) {
      const d = localDate(i.due_at, tz), n = daysBetween(today, d);
      if (n >= -7 && n <= 2) out.push({ kind: 'assignment', title: i.title, course: i.course_label, days: n, late: n < 0 });
    } else if (i.kind === 'task' && i.planned_for) {
      const n = daysBetween(today, i.planned_for);
      if (n >= -7 && n <= 0) out.push({ kind: 'task', title: i.title, course: i.course_label, days: n, late: n < 0 });
    }
  }
  const { data: courses } = await supabase.from('study_courses')
    .select('name, exam_date').eq('user_id', userId).eq('archived', false).not('exam_date', 'is', null);
  for (const c of courses || []) {
    const n = daysBetween(today, c.exam_date);
    if (n >= 0 && n <= 7) out.push({ kind: 'exam', title: c.name, course: null, days: n, late: false });
  }
  const rank = (l: Line) => (l.kind === 'exam' ? 0 : l.late ? 1 : l.days === 0 ? 2 : 3);
  return out.sort((x, y) => rank(x) - rank(y) || x.days - y.days);
}

function whenText(l: Line): string {
  const n = l.days;
  const day = n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 1 ? `in ${n} days` : n === -1 ? 'was due yesterday' : `was due ${-n} days ago`;
  if (l.kind === 'task') return n < 0 ? 'still open' : 'planned for today';
  if (l.kind === 'exam') return day;
  return n < 0 ? day : `due ${day}`;
}
const design = (type: string, d: Record<string, unknown>) => mail(type, { f: { ...NO_FACTS }, d: esc(d), raw: d, role: 'student' });
export function morningEmail(name: string, lines: Line[], more: number): Mail | null {
  return design('study_morning', { name, total: lines.length + more, lines: lines.map((l) => ({ what: l.kind === 'exam' ? `${l.title} exam` : `${l.title}${l.course ? `, ${l.course}` : ''}`, when: whenText(l), late: l.late })) });
}

// ---------------------------------------------------------------- the Sunday summary
type Week = { done: number; dueThisWeek: number; onTime: number; quiz: number; studyDays: number;
  next: { kind: 'exam' | 'assignment'; title: string; course: string | null; day: string }[]; tip: string | null };

async function weekFor(supabase: any, userId: string, tz: string, today: string): Promise<Week> {
  const from = addDays(today, -6), nextFrom = addDays(today, 1), nextTo = addDays(today, 7);
  const inWeek = (iso: string | null) => !!iso && localDate(iso, tz) >= from && localDate(iso, tz) <= today;
  const { data: items } = await supabase.from('study_items')
    .select('kind, title, course_label, due_at, planned_for, status, done_at, created_at, estimate_min')
    .eq('user_id', userId).in('kind', ['task', 'assignment', 'note']).limit(2000);
  const { data: log } = await supabase.from('study_activity').select('type, n, at').eq('user_id', userId)
    .gte('at', new Date(Date.parse(from + 'T00:00:00Z') - 2 * DAY).toISOString()).limit(2000);
  const { data: courses } = await supabase.from('study_courses').select('name, exam_date')
    .eq('user_id', userId).eq('archived', false).not('exam_date', 'is', null);
  const all = items || [];
  const work = all.filter((i: any) => i.kind === 'task' || i.kind === 'assignment');
  const days = new Set<string>();
  const done = work.filter((i: any) => i.status === 'done' && inWeek(i.done_at));
  done.forEach((i: any) => days.add(localDate(i.done_at, tz)));
  all.filter((i: any) => i.kind === 'note' && inWeek(i.created_at)).forEach((i: any) => days.add(localDate(i.created_at, tz)));
  let quiz = 0;
  (log || []).forEach((l: any) => { if (!inWeek(l.at)) return; days.add(localDate(l.at, tz)); if (l.type === 'review') quiz += Number(l.n) || 0; });
  const due = work.filter((i: any) => i.kind === 'assignment' && inWeek(i.due_at));
  const onTime = due.filter((i: any) => i.status === 'done' && i.done_at && Date.parse(i.done_at) <= Date.parse(i.due_at)).length;
  const next: Week['next'] = [];
  work.forEach((i: any) => {
    if (i.kind !== 'assignment' || i.status === 'done' || !i.due_at) return;
    const d = localDate(i.due_at, tz);
    if (d >= nextFrom && d <= nextTo) next.push({ kind: 'assignment', title: i.title, course: i.course_label, day: d });
  });
  (courses || []).forEach((c: any) => { if (c.exam_date >= nextFrom && c.exam_date <= nextTo) next.push({ kind: 'exam', title: c.name, course: null, day: c.exam_date }); });
  next.sort((a, b) => a.day.localeCompare(b.day));
  // One suggestion: the biggest piece of work due next week, or an exam two weeks out, or nothing.
  let tip: string | null = null;
  const big = work.filter((i: any) => i.kind === 'assignment' && i.status !== 'done' && i.due_at && localDate(i.due_at, tz) >= nextFrom && localDate(i.due_at, tz) <= nextTo)
    .sort((a: any, b: any) => (Number(b.estimate_min) || 240) - (Number(a.estimate_min) || 240))[0];
  if (big) tip = `Start “${big.title}” on Monday. It is due ${dayName(localDate(big.due_at, tz))}, and starting early keeps the week calm.`;
  else {
    const exam = (courses || []).filter((c: any) => c.exam_date > nextTo && c.exam_date <= addDays(today, 14))[0];
    if (exam) tip = `Your ${exam.name} exam is in ${daysBetween(today, exam.exam_date)} days. Plan one revision step for each day next week.`;
  }
  return { done: done.length, dueThisWeek: due.length, onTime, quiz, studyDays: days.size, next: next.slice(0, 8), tip };
}
function dayName(ymd: string): string {
  const d = new Date(Date.parse(ymd + 'T12:00:00Z'));
  return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getUTCDay()];
}

export function weeklyEmail(name: string, w: Week): Mail | null {
  return design('study_weekly', { name, done: w.done, due: w.dueThisWeek, onTime: w.onTime, days: w.studyDays, quiz: w.quiz, tip: w.tip || '', next: w.next.map((n) => ({ what: n.kind === 'exam' ? `${n.title} exam` : `${n.title}${n.course ? `, ${n.course}` : ''}`, when: dayName(n.day) })) });
}

Deno.serve(withSentry('studyhq-reminders', async (req: Request) => {
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
  if (!(await isTrustedCaller(req, supabase))) return json({ error: 'Not allowed' }, 401);

  const now = new Date();
  const { data: rows, error } = await supabase.from('study_reminders')
    .select('user_id, email_daily, email_hour, weekly_email, tz, last_sent_on, weekly_sent_on').or('email_daily.eq.true,weekly_email.eq.true').limit(5000);
  if (error) { console.error('studyhq-reminders: could not read settings', error.message); return json({ error: 'read failed' }, 500); }

  const send = async (userId: string, date: string, build: (name: string) => Mail | null) => {
    const { data: u } = await supabase.from('users').select('full_name, email').eq('id', userId).maybeSingle();
    const m = build(u?.full_name || '');
    const r = await sendMail(m, { apiKey: RESEND_API_KEY, to: String(u?.email || '').trim(), brand: UNISKILLED, key: eventKey(m?.type || 'study', userId, date) });
    if (!r.ok) console.error(`studyhq-reminders: email failed (non-critical): ${r.error}`);
    return r.ok;
  };

  let sent = 0, empty = 0, weekly = 0;
  for (const r of rows || []) {
    const { date, hour } = localNow(r.tz, now);

    // The morning email. Claim this student for today first: only one run can win.
    if (r.email_daily && hour === r.email_hour && r.last_sent_on !== date) {
      const { data: claimed } = await supabase.from('study_reminders').update({ last_sent_on: date })
        .eq('user_id', r.user_id).or(`last_sent_on.is.null,last_sent_on.neq.${date}`).select('user_id');
      if (claimed && claimed.length) {
        const lines = await linesFor(supabase, r.user_id, r.tz, date);
        if (!lines.length) empty++;
        else if (await send(r.user_id, date, (name) => morningEmail(name, lines.slice(0, MAX_LINES), Math.max(0, lines.length - MAX_LINES)))) sent++;
      }
    }

    // The Sunday summary, Sunday at 18:00 local. Sent only when there is something to report.
    if (r.weekly_email && hour === WEEKLY_HOUR && localWeekday(r.tz, now) === 0 && r.weekly_sent_on !== date) {
      const { data: claimed } = await supabase.from('study_reminders').update({ weekly_sent_on: date })
        .eq('user_id', r.user_id).or(`weekly_sent_on.is.null,weekly_sent_on.neq.${date}`).select('user_id');
      if (claimed && claimed.length) {
        const w = await weekFor(supabase, r.user_id, r.tz, date);
        if (w.done || w.quiz || w.studyDays || w.next.length) { if (await send(r.user_id, date, (name) => weeklyEmail(name, w))) weekly++; }
      }
    }
  }
  return json({ ok: true, sent, empty, weekly });
}));
