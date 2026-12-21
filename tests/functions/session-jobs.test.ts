import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';

const completion = 'mark-sessions-completed';
const expiry = 'expire-unpaid-sessions';

async function run(job, mode) {
  let handler, notices = 0, batches = 0;
  const db = {
    rpc(name) {
      assert.equal(name, 'prune_expired_attendance');
      return mode === 'cleanup' ? {error:{message:'private'}} : {data:2};
    },
    from(table) {
      let writing = false, ids = [];
      const filters = {};
      const query = {
        eq(k,v) { filters[k] = v; return this; },
        lt(k,v) { filters[k] = v; return this; },
        lte(k,v) { filters[k] = v; return this; },
        in(k,v) { ids = v; return this; },
        or(v) { filters.or = v; return this; },
        select() { return this; }, order() { return this; }, limit() { return this; },
        gt() { filters.reminder = true; return this; }, gte() { return this; }, single() { return {data:null}; },
        insert() { notices++; return {}; },
        update() { writing = true; return this; },
        then(resolve,reject) {
          try {
            if (writing) {
              batches++;
              if (job === completion) {
                assert.ok(filters.ends_at && ids.length <= 100);
                if (table === 'group_sessions') assert.equal(filters.min_check_done,true);
                return resolve({ data: ids.filter(id => id !== 0).map(id => ({id})) });
              }
              assert.ok(filters.payment_due_at);
              assert.equal(filters.status,'awaiting_payment');
              if (table === 'sessions') assert.match(filters.or,/payment_status.neq.paid/);
              return resolve({data:mode === 'race' ? [] : [{id:1}]});
            }
            if (job === completion) {
              if (mode === 'error' && table === 'group_sessions') return resolve({error:{message:'private'}});
              return resolve({data:Array.from({length:101},(_,id)=>({id}))});
            }
            return resolve({data:filters.payment_due_at && filters.status === 'awaiting_payment' &&
              !filters.reminder ? [{id:1}] : []});
          } catch(e) { reject(e); }
        },
      };
      return query;
    },
  };
  const src = readFileSync('supabase/functions/'+job+'/index.ts','utf8').replace(/^import .*$/gm,'');
  runInNewContext(stripTypeScriptTypes(src), {
    Response, createClient:()=>db, withSentry:(_,fn)=>fn,
    Deno:{env:{get:()=> 'fixture'},serve(fn){handler=fn;}},
  });
  const res = await handler(new Request('https://example.test',{method:'POST',
    headers:mode === 'unauthorized' ? {} : {Authorization:'Bearer fixture'}}));
  return {status:res.status,body:await res.json(),notices,batches};
}

test('completion batches 202 candidates and excludes stale rows',async()=>{
  const r=await run(completion,'ok');
  assert.equal(r.status,200);
  assert.equal(r.batches,4);
  assert.equal(r.body.processed,200);
});
test('failed group lookup surfaces partial completion',async()=>{
  const r=await run(completion,'error');
  assert.equal(r.status,500);
  assert.equal(r.body.processed,100);
  assert.deepEqual(r.body.failed,['group_sessions']);
});
test('lost expiry claims send no notices for sessions or seats',async()=>{
  const r=await run(expiry,'race');
  assert.equal(r.status,200);
  assert.equal(r.batches,2);
  assert.equal(r.notices,0);
  assert.equal(r.body.processed,0);
});
test('cleanup failure is visible without exposing database errors',async()=>{
  const r=await run(expiry,'cleanup');
  assert.equal(r.status,500);
  assert.equal(r.notices,2);
  assert.deepEqual(r.body.failed,['attendance']);
  assert.doesNotMatch(JSON.stringify(r.body),/private/);
});
for (const job of [completion,expiry]) test(job+' denies unauthenticated runs',async()=>{
  const r=await run(job,'unauthorized');
  assert.equal(r.status,403);
  assert.equal(r.batches,0);
});
