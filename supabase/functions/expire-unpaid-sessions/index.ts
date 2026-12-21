import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { withSentry } from './sentry.ts';

const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const HOUR = 3600000;
// Students get one reminder when their payment deadline is this close (runs hourly).
const REMINDER_WINDOW_HOURS = 3;

function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// SERVER-ONLY: callable by the pg_cron job (x-cron-secret, checked inside the database)
// or by server code holding the service-role key. Browsers are rejected.
async function isTrustedCaller(req: Request, supabase: any): Promise<boolean> {
  const header = req.headers.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (safeEqual(token, SERVICE_KEY)) return true;
  const cronSecret = req.headers.get('x-cron-secret') || '';
  if (!cronSecret) return false;
  const { data, error } = await supabase.rpc('verify_cron_secret', { p_secret: cronSecret });
  return !error && data === true;
}

async function sendEmail(type: string, to: string, data: any) {
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-email`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SERVICE_KEY}` },
    body: JSON.stringify({ type, to, data }), signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Email dispatch HTTP ' + response.status);
}

Deno.serve(withSentry('expire-unpaid-sessions', async (req: Request) => {
  const cors = { 'Access-Control-Allow-Origin': '*' };
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', SERVICE_KEY);

    if (!(await isTrustedCaller(req, supabase))) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...cors, 'Content-Type': 'application/json' } });
    }

    const cutoff = new Date().toISOString();
    const failed: string[] = [];
    // Only the invocation that actually expired the booking may notify users.
    async function expire(table: 'sessions' | 'group_session_participants', id: string) {
      let query = supabase.from(table).update({ status: 'payment_expired' })
        .eq('id', id).eq('status', 'awaiting_payment').lt('payment_due_at', cutoff);
      if (table === 'sessions') query = query.or('payment_status.is.null,payment_status.neq.paid');
      const { data, error } = await query.select('id');
      if (error || !data) failed.push(table);
      return !error && data?.length === 1;
    }

    const { data: expired, error } = await supabase.from('sessions')
      .select('*')
      .eq('status', 'awaiting_payment')
      .lt('payment_due_at', cutoff)
      .or('payment_status.is.null,payment_status.neq.paid');

    if (error) {
      return new Response(JSON.stringify({ error: 'Expiry lookup failed' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
    }

    const results: any[] = [];

    for (const session of expired || []) {
      if (!await expire('sessions', session.id)) continue;

      const { error: noticeError } = await supabase.from('notifications').insert([
        {
          user_id: session.student_id, type: 'payment_expired',
          title: '⏰ Payment window expired',
          body: `Your window to pay for the ${session.subject} session with ${session.tutor_name} has passed.`,
          link: 'student-dashboard.html', read: false,
        },
        {
          user_id: session.tutor_id, type: 'payment_expired',
          title: 'Slot reopened',
          body: `${session.student_name} did not complete payment in time for the ${session.subject} session.`,
          link: 'tutor-dashboard.html', read: false,
        },
      ]);

      if (noticeError) failed.push('expiry notification');
      try {
        const { data: studentUser } = await supabase.from('users').select('email').eq('id', session.student_id).single();
        const { data: tutorUser } = await supabase.from('users').select('email').eq('id', session.tutor_id).single();
        const emailData = { sessionId: session.id, studentName: session.student_name, tutorName: session.tutor_name, subject: session.subject };
        if (studentUser?.email) await sendEmail('payment_expired', studentUser.email, emailData);
        if (tutorUser?.email) await sendEmail('payment_expired_tutor', tutorUser.email, emailData);
      } catch (e) {
        console.error('Expiry email failed (non-critical):', e);
      }

      results.push({ session_id: session.id, success: true });
    }

    // ── PAYMENT REMINDERS: one reminder per booking when the deadline is close ──
    // Skips bookings accepted in the last 45 minutes (the "accepted, please pay" email is still fresh).
    const now = Date.now();
    const { data: dueSoon, error: dueSoonError } = await supabase.from('sessions')
      .select('*')
      .eq('status', 'awaiting_payment')
      .gt('payment_due_at', new Date(now + 20 * 60000).toISOString())
      .lte('payment_due_at', new Date(now + REMINDER_WINDOW_HOURS * HOUR).toISOString());
    if (dueSoonError) failed.push('dueSoon');

    for (const session of dueSoon || []) {
      if (session.payment_status === 'paid') continue;
      const link = `complete-payment.html?session=${session.id}`;
      const { data: already, error: alreadyError } = await supabase.from('notifications').select('id')
        .eq('user_id', session.student_id).eq('type', 'payment_reminder').eq('link', link).limit(1);
      if (alreadyError) { failed.push('already'); continue; }
      if (already && already.length > 0) continue;
      const { data: fresh, error: freshError } = await supabase.from('notifications').select('id')
        .eq('user_id', session.student_id).eq('type', 'awaiting_payment').eq('link', link)
        .gt('created_at', new Date(now - 45 * 60000).toISOString()).limit(1);
      if (freshError) { failed.push('fresh'); continue; }
      if (fresh && fresh.length > 0) continue;

      const { error: noticeError } = await supabase.from('notifications').insert({
        user_id: session.student_id, type: 'payment_reminder',
        title: '⏳ Payment due soon',
        body: `Your ${session.subject} session with ${session.tutor_name} isn't confirmed yet. Complete payment before the deadline to keep it.`,
        link, read: false,
      });
      if (noticeError) { failed.push('notification'); continue; }
      try {
        const { data: studentUser } = await supabase.from('users').select('email').eq('id', session.student_id).single();
        if (studentUser?.email) await sendEmail('payment_reminder', studentUser.email, { sessionId: session.id });
      } catch (e) {
        console.error('Reminder email failed (non-critical):', e);
      }
      results.push({ session_id: session.id, reminded: true });
    }

    // ── RATING REMINDERS: one email the day after a lesson, only if it wasn't rated yet ──
    const { data: toRate, error: toRateError } = await supabase.from('sessions')
      .select('id, student_id, subject, tutor_name, ends_at, status')
      .in('status', ['completed', 'confirmed'])
      .gte('ends_at', new Date(now - 26 * HOUR).toISOString())
      .lte('ends_at', new Date(now - 20 * HOUR).toISOString());
    if (toRateError) failed.push('toRate');

    for (const session of toRate || []) {
      const link = `rate-lesson.html?session=${session.id}`;
      const { data: reviewed, error: reviewedError } = await supabase.from('reviews').select('id').eq('session_id', session.id).limit(1);
      if (reviewedError) { failed.push('reviewed'); continue; }
      if (reviewed && reviewed.length > 0) continue;
      const { data: sent, error: sentError } = await supabase.from('notifications').select('id')
        .eq('user_id', session.student_id).eq('type', 'rate_reminder').eq('link', link).limit(1);
      if (sentError) { failed.push('sent'); continue; }
      if (sent && sent.length > 0) continue;
      // Only lessons that actually took place: marked completed, or both were in the classroom.
      if (session.status !== 'completed') {
        const { data: att, error: attError } = await supabase.from('classroom_attendance').select('connected_seconds').eq('session_id', session.id);
        if (attError) { failed.push('att'); continue; }
        const connected = (att || []).reduce((a: number, r: any) => a + (r.connected_seconds || 0), 0);
        if (connected < 300) continue;
      }
      const { error: noticeError } = await supabase.from('notifications').insert({
        user_id: session.student_id, type: 'rate_reminder',
        title: '⭐ How was your lesson?',
        body: `Rate your ${session.subject} lesson with ${session.tutor_name}. It takes 20 seconds.`,
        link, read: false,
      });
      if (noticeError) { failed.push('notification'); continue; }
      try {
        const { data: studentUser } = await supabase.from('users').select('email').eq('id', session.student_id).single();
        if (studentUser?.email) await sendEmail('rate_lesson', studentUser.email, { sessionId: session.id });
      } catch (e) {
        console.error('Rating reminder email failed (non-critical):', e);
      }
      results.push({ session_id: session.id, rate_reminder: true });
    }

    // ── GROUP SESSION SPOTS: same 24h unpaid-spot expiry, independent of the
    // 12h minimum-headcount check handled by check-group-session-minimums ──
    const { data: expiredSpots, error: expiredSpotsError } = await supabase.from('group_session_participants')
      .select('*, group_sessions(*)')
      .eq('status', 'awaiting_payment')
      .lt('payment_due_at', cutoff);
    if (expiredSpotsError) failed.push('expiredSpots');

    for (const spot of expiredSpots || []) {
      if (!await expire('group_session_participants', spot.id)) continue;

      const gs = spot.group_sessions;
      const { error: noticeError } = await supabase.from('notifications').insert({
        user_id: spot.student_id, type: 'payment_expired',
        title: '⏰ Payment window expired',
        body: `Your window to pay for the ${gs?.subject || 'group'} session spot has passed.`,
        link: 'group-sessions.html', read: false,
      });

      if (noticeError) failed.push('expiry notification');
      try {
        const { data: studentUser } = await supabase.from('users').select('email').eq('id', spot.student_id).single();
        if (studentUser?.email && gs) {
          await sendEmail('payment_expired', studentUser.email, { groupSessionId: gs.id, studentName: spot.student_name, tutorName: gs.tutor_name, subject: gs.subject });
        }
      } catch (e) {
        console.error('Group spot expiry email failed (non-critical):', e);
      }

      results.push({ group_participant_id: spot.id, success: true });
    }

    // ── HOUSEKEEPING: classroom attendance is kept 12 months (Privacy Policy), unless a dispute is open ──
    const { data: pruned, error: pruneError } = await supabase.rpc('prune_expired_attendance');
    if (pruneError) failed.push('attendance');
    if (failed.length) console.error('Expiry job failed steps', [...new Set(failed)]);
    return Response.json({ processed: results.length, results, failed, pruned }, {
      status: failed.length ? 500 : 200, headers: cors,
    });
  } catch (err) {
    console.error('expire-unpaid-sessions error:', err);
    return new Response(JSON.stringify({ error: 'Expiry job failed' }), { status: 500, headers: cors });
  }
}));
