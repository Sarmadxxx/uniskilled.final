import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import { choosePayoutRoute } from '../../supabase/functions/release-tutor-payout/payout-route.ts';

const dir = 'supabase/functions/release-tutor-payout/';
const schedule = readFileSync(dir + 'schedule.ts','utf8');
test('checkout and release enforce the same schedule', () => {
  assert.equal(readFileSync('supabase/functions/create-stripe-checkout/schedule.ts','utf8'), schedule);
});
const code = stripTypeScriptTypes(schedule.replace('export ', '') +
  readFileSync(dir+'index.ts','utf8').replace(/^import .*$/gm,''));
for (const mode of ['automatic','unavailable','flagged','refund_processing','claim error','duplicate','timeout','server error','save error','success']) {
  test('payout guard ' + mode, async () => {
    let transfers = 0;
    const writes = [];
    const context = {
      choosePayoutRoute, AbortSignal, URLSearchParams, Response,
      Deno: { env: { get: () => 'fixture' }, serve() {} }, withSentry() {},
      fetch(url, options) {
        if (url.endsWith('balance_settings')) {
          assert.equal(options.headers['Stripe-Account'],'acct_fixture');
          if (mode === 'unavailable') throw new Error('offline');
          return Response.json({payments:{payouts:{schedule:{interval: mode === 'automatic' ? 'daily' : 'manual'}}}});
        }
        assert.equal(options.headers['Idempotency-Key'],'payout_p');
        transfers++;
        if (mode === 'timeout') throw new Error('timeout');
        if (mode === 'server error') return Response.json({}, {status:500});
        return Response.json({id:'po_test',status:'pending'});
      },
    };
    runInNewContext(code,context);
    const db = {
      rpc(name,args) {
        assert.equal(name,'claim_tutor_payout');
        assert.equal(args.p_session,'s');
        return { data: mode !== 'duplicate', error: mode === 'claim error' };
      },
      from(table) {
        return {
          select() { return table === 'payments' ? {data:mode === 'save error' ? [] : [{id:'p'}]} : this; },
          update(row) { writes.push(row.status); return this; },
          eq() { return this; },
          single() { return {data:{stripe_account_status:'active',stripe_account_id:'acct_fixture'}}; },
        };
      },
    };
    const result = await context.releasePayment(db,{
      id:'p', tutor_payout:10, currency:'EUR', stripe_payment_intent_id:'pi',
      status:mode === 'refund_processing' ? mode : 'paid', flagged:mode === 'flagged',
    },'t',{kind:'session_id',id:'s'});
    assert.equal(result?.success === true, mode === 'success');
    assert.equal(transfers,['timeout','server error','save error','success'].includes(mode) ? 1 : 0);
    assert.ok(!writes.includes('paid'));
  });
}
