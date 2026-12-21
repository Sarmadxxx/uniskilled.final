import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';

// Exercise the actual edge handler with in-memory replacements for the Deno imports.
const source = readFileSync('supabase/functions/cancel-session/index.ts', 'utf8');
const code = stripTypeScriptTypes(source.replace(/^import .*$/gm, ''));

async function cancel(fault: string) {
  let handler, notices = 0, refunds = 0;
  const writes = [];
  const db = {
    auth: { getUser: () => ({ data: { user: { id: 'student' } } }) },
    rpc(name, args) {
      assert.equal(name, 'reconcile_cancellation');
      assert.equal(args.p_payment, 'payment');
      assert.equal(args.p_amount, 900);
      if (['session', 'missing', 'save'].includes(fault)) return { error: {} };
      const status = args.p_status === 'succeeded' ? 'refunded' :
        args.p_status === 'pending' ? 'refund_processing' : 'refund_failed';
      writes.push({ status, stripe_refund_id: args.p_refund });
      if (status === 'refunded') { notices++; writes.push({ status: 'cancelled' }); }
      return { data: status };
    },
    from(table) {
      let update;
      return {
        single: () => ({ data: table === 'sessions' ? {
          status: 'confirmed', student_id: 'student', starts_at: new Date().toISOString()
        } : null }),
        maybeSingle: () => fault === 'read' ? { error: {} } : { data: {
          id: 'payment', stripe_payment_intent_id: 'pi_test',
          paid_at: fault === 'timestamp' ? null : new Date().toISOString()
        } },
        eq() { return this; },
        update(row) { update = row; writes.push(row); return this; },
        insert() { if (table === 'notifications') notices++; },
        select() {
          if (!update) return this;
          if (table === 'sessions' && fault === 'session') return { error: {} };
          if (table === 'sessions' && fault === 'missing') return { data: [] };
          if (update.status === 'refunded' && fault === 'save') return { error: {} };
          if (fault === 'race') return { data: [] };
          return { data: [{ id: 'ok' }] };
        },
      };
    },
  };
  runInNewContext(code, {
    Response, URLSearchParams, createClient: () => db,
    withSentry: (_, fn) => fn, Deno: { env: { get() {} }, serve(fn) { handler = fn; } },
    fetch(url, options) {
      if (url.endsWith('/refunds')) {
        assert.equal(new URLSearchParams(options.body).get('metadata[cancel_payment]'), 'payment');
        refunds++;
        return Response.json({ id: 're_test', amount: 900, currency: 'eur', payment_intent: 'pi_test', status: ['pending', 'failed', 'canceled'].includes(fault) ? fault : 'succeeded' });
      }
      return Response.json({});
    },
  });
  const response = await handler(new Request('https://example.test', {
    method: 'POST', headers: { Authorization: 'Bearer fixture' },
    body: JSON.stringify({ session_id: 'session', confirm_no_refund: true }),
  }));
  return { status: response.status, body: await response.json(), notices, refunds, writes };
}

for (const fault of ['read', 'timestamp', 'race', 'pending', 'failed', 'canceled', 'save', 'session', 'missing']) {
  test('cancellation suppresses success on ' + fault, async () => {
    const result = await cancel(fault);
    assert.equal(result.status, fault === 'race' ? 409 : 500);
    assert.equal(result.body.success, undefined);
    assert.equal(result.notices, 0);
    assert.equal(result.refunds, ['read', 'timestamp', 'race'].includes(fault) ? 0 : 1);
    if (['pending', 'failed', 'canceled'].includes(fault)) {
      assert.equal(result.writes.at(-1).stripe_refund_id, 're_test');
      assert.equal(result.writes.at(-1).status, fault === 'pending' ? 'refund_processing' : 'refund_failed');
    }
  });
}
test('confirmed Stripe refund completes cancellation once', async () => {
  const result = await cancel('success');
  assert.equal(result.body.refunded, true);
  assert.equal(result.notices, 1);
  assert.equal(result.refunds, 1);
  assert.deepEqual(result.writes.slice(0, 3).map(row => row.status), ['refund_processing', 'refunded', 'cancelled']);
});

import { createHmac, webcrypto } from 'node:crypto';
const webhook = stripTypeScriptTypes(readFileSync('supabase/functions/stripe-webhook/index.ts', 'utf8')
  .replace(/^import .*$/gm, ''));

for (const mode of ['refund.created', 'refund.updated', 'refund.failed', 'retry', 'unrelated', 'invalid']) {
  test('signed refund routing ' + mode, async () => {
    let handler, calls = 0;
    runInNewContext(webhook, {
      Response, TextEncoder, crypto: webcrypto,
      withSentry: (_, fn) => fn, Deno: { env: { get: () => 'fixture' }, serve(fn) { handler = fn; } },
      createClient: () => ({ rpc(name, args) {
        assert.equal(name, 'reconcile_cancellation');
        assert.equal(args.p_payment, 'payment');
        assert.equal(args.p_refund, 're');
        calls++;
        return { error: mode === 'retry' };
      } }),
    });
    const body = JSON.stringify({ type: mode.startsWith('refund.') ? mode : 'refund.updated',
      data: { object: { id: 're', metadata: mode === 'unrelated' ? {} : { cancel_payment: 'payment' } } } });
    const t = Math.floor(Date.now() / 1000);
    const sig = createHmac('sha256', mode === 'invalid' ? 'wrong' : 'fixture').update(t + '.' + body).digest('hex');
    const res = await handler(new Request('https://example.test', {
      method: 'POST', body, headers: { 'stripe-signature': 't=' + t + ',v1=' + sig },
    }));
    assert.equal(res.status, mode === 'invalid' ? 400 : mode === 'retry' ? 500 : 200);
    assert.equal(calls, ['invalid', 'unrelated'].includes(mode) ? 0 : 1);
  });
}
