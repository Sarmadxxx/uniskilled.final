import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { withSentry } from './sentry.ts';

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
  if (safeEqual(token, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')) return true;
  const cronSecret = req.headers.get('x-cron-secret') || '';
  if (!cronSecret) return false;
  const { data, error } = await supabase.rpc('verify_cron_secret', { p_secret: cronSecret });
  return !error && data === true;
}

Deno.serve(withSentry('mark-sessions-completed', async (req: Request) => {
  const cors = { 'Access-Control-Allow-Origin': '*' };
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');

    if (!(await isTrustedCaller(req, supabase))) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...cors, 'Content-Type': 'application/json' } });
    }

    // ends_at is the real end instant (computed in the session's own time zone by the database).
    // completed_at is stamped with the actual time of completion, so the 48h payout hold
    // always runs from now and can never be shortened by an old scheduled date.
    const nowIso = new Date().toISOString();
    const results: any[] = [];

    const failed: string[] = [];
    // Recheck the deadline and status on the write. A reschedule or cancellation
    // between discovery and update must not start a payout clock.
    async function complete(table: 'sessions' | 'group_sessions', key: string) {
      function eligible(query: any) {
        const ended = query.lte('ends_at', nowIso);
        return table === 'sessions' ? ended.eq('status', 'confirmed')
          : ended.eq('status', 'open').eq('min_check_done', true);
      }
      const { data, error } = await eligible(supabase.from(table).select('id')).order('ends_at').limit(1000);
      if (error || !data) { failed.push(table); return; }
      for (let i = 0; i < data.length; i += 100) {
        const ids = data.slice(i, i + 100).map((row: { id: string }) => row.id);
        const updated = await eligible(supabase.from(table).update({
          status: 'completed', completed_at: new Date().toISOString(),
        }).in('id', ids)).select('id');
        if (updated.error || !updated.data) { failed.push(table); continue; }
        for (const row of updated.data) results.push({ [key]: row.id, success: true });
      }
    }

    await complete('sessions', 'session_id');
    await complete('group_sessions', 'group_session_id');
    return Response.json({ processed: results.length, results, failed }, {
      status: failed.length ? 500 : 200, headers: cors,
    });
  } catch (err) {
    console.error('mark-sessions-completed error:', err);
    return new Response(JSON.stringify({ error: 'Completion job failed' }), { status: 500, headers: cors });
  }
}));
