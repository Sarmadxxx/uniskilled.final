import {test} from 'node:test';
import assert from 'node:assert/strict';
import {beginCheckout,attachSession,getEvidence,handleEvent,refreshOrder,openPortal,CATALOG,FEATURE,type Order,type StripeApi,type Db} from '../../supabase/functions/_shared/ai-billing/core.ts';
const id='31d70354-87b8-4a60-904b-a8040eaec3fe',user='f8beb335-dc1d-407d-96c8-65d2364c488d';
const now=1798741230,price=CATALOG.starter.price,returnUrl='https://preview.example.com/studyhq.html?aiPreview=1&aiBillingSandbox=1';
const subId='sub_testFixture',cust='cus_testFixture',invoiceId='in_testFixture',chargeId='ch_testFixture',piId='pi_testFixture',checkoutId='cs_test_fixture',itemId='si_testFixture';
const order:Order={id,user_id:user,plan:'starter',price_id:price,amount_cents:500,return_url:returnUrl,expires_at:now+7200,checkout_id:null,customer_id:null,subscription_id:null,closed:false,version:0};
const attached:Order={...order,checkout_id:checkoutId,customer_id:cust,subscription_id:subId,version:1};
const meta={feature:FEATURE,order_id:id};
const list=(x:unknown)=>({data:[x],has_more:false});
function make(){
 const calls:string[]=[],args:Record<string,unknown>[]=[];
 const session:any={id:checkoutId,livemode:false,mode:'subscription',status:'open',payment_status:'unpaid',client_reference_id:id,metadata:meta,currency:'eur',amount_total:500,line_items:list({price:{id:price},quantity:1,amount_total:500}),customer:null,subscription:null,url:'https://checkout.stripe.com/c/pay/cs_test_fixture'};
 const sub:any={id:subId,livemode:false,customer:cust,status:'active',metadata:meta,pause_collection:null,latest_invoice:invoiceId,items:list({id:itemId,price:{id:price},quantity:1,current_period_start:now,current_period_end:now+2678400})};
 const invoice:any={id:invoiceId,livemode:false,customer:cust,status:'paid',currency:'eur',amount_paid:500,amount_due:500,total:500,billing_reason:'subscription_create',period_start:now,period_end:now,parent:{type:'subscription_details',subscription_details:{subscription:subId}},lines:list({currency:'eur',amount:500,quantity:1,period:{start:now,end:now+2678400},parent:{type:'subscription_item_details',subscription_item_details:{subscription:subId,subscription_item:itemId,proration:false}},pricing:{price_details:{price}}}),payments:list({status:'paid',currency:'eur',invoice:invoiceId,amount_paid:500,payment:{type:'payment_intent',payment_intent:piId}})};
 const intent:any={id:piId,livemode:false,status:'succeeded',amount_received:500,currency:'eur',customer:cust,latest_charge:chargeId};
 const charge:any={id:chargeId,livemode:false,paid:true,captured:true,status:'succeeded',amount:500,currency:'eur',customer:cust,payment_intent:piId,refunded:false,amount_refunded:0,disputed:false};
 let stored:Order|null={...order},apply=true;
 const api:StripeApi={
   async createCheckout(params,key){calls.push('create');args.push({params,key});return session;},
   async checkout(){calls.push('checkout');return session;},async subscription(){calls.push('subscription');return sub;},
   async invoice(){calls.push('invoice');return invoice;},async paymentIntent(){calls.push('intent');return intent;},async charge(){calls.push('charge');return charge;},
   async portal(params){calls.push('portal');args.push(params);return {url:'https://billing.stripe.com/p/session/test'};}
 };
 const db:Db=async(name,p)=>{name=name.replace('ai_billing_sandbox_','');calls.push(name);args.push(p);
  if(name==='begin'||name==='order'||name==='current')return stored;
  if(name==='attach'){
    if(!stored)return false;
    stored={...stored,checkout_id:p.p_checkout as string,customer_id:p.p_customer as string|null,subscription_id:p.p_subscription as string|null,version:stored.version+1,closed:p.p_state==='expired'};
    return true;
  }
  if(name==='apply')return apply;
  if(name==='risk')return true;
  throw Error('unexpected RPC '+name);
 };
 return {api,db,calls,args,session,sub,invoice,intent,charge,setOrder:(o:Order|null)=>stored=o,setApply:(v:boolean)=>apply=v};
}
const event=(type:string,payload:unknown)=>({id:'evt_fixture',livemode:false,type,data:{object:payload}});
test('checkout uses recorded server price, no trial, no overages, fixed idempotency, hosted page',async()=>{
 const t=make();const result=await beginCheckout(t.db,t.api,user,'starter',returnUrl,now);assert.equal(result.state,'checkout');
 assert.deepEqual(t.calls,['begin','create','checkout','attach']);
 const a=t.args.find(x=>x.key) as any;assert.equal(a.key,'uni-ai-sandbox-checkout-'+id);
 assert.deepEqual(a.params.line_items,[{price,quantity:1}]);assert.equal(a.params.mode,'subscription');assert.equal(a.params.ui_mode,'hosted_page');assert.equal(a.params.subscription_data.trial_period_days,undefined);assert.equal(a.params.payment_method_types,undefined);assert.equal(a.params.expires_at,order.expires_at);
 // Second click returns the same saved checkout rather than creating a second session.
 await beginCheckout(t.db,t.api,user,'starter',returnUrl,now);assert.equal(t.calls.filter(v=>v==='create').length,1);
});
test('unknown outcome can retry same operation only within fixed time; wrong user or plan rejected',async()=>{
 const t=make();
 await assert.rejects(beginCheckout(t.db,t.api,user,'plus',returnUrl,now),/existing_checkout/);
 await assert.rejects(beginCheckout(t.db,t.api,'someone-else','starter',returnUrl,now),/not_entitled/);
 await assert.rejects(beginCheckout(t.db,t.api,user,'starter',returnUrl,now+7000),/checkout_needs_review/);
 t.setOrder(null);await assert.rejects(beginCheckout(t.db,t.api,user,'starter',returnUrl,now),/not_entitled/);assert.ok(!t.calls.includes('create'));
});
test('checkout completion cannot grant credits or attach a mismatched order, price or live object',async()=>{
 const t=make();t.session.status='complete';t.session.customer=cust;t.session.subscription=subId;
 for(const session of [{...t.session,livemode:true},{...t.session,amount_total:1000},{...t.session,client_reference_id:'other'},{...t.session,line_items:list({price:{id:'price_other'},quantity:1,amount_total:500})}]){
  await assert.rejects(attachSession(t.db,order,session));
 }
 assert.ok(!t.calls.includes('attach'));
 await attachSession(t.db,order,t.session);assert.deepEqual(t.calls,['attach']); // No entitlement write here.
});
test('paid invoice evidence uses the real Stripe invoice line period and verified charged amount',async()=>{
 const t=make();assert.deepEqual(await getEvidence(t.api,attached),{state:'paid',invoice:invoiceId,charge:chargeId,start:now,end:now+2678400});
 assert.deepEqual(t.calls,['subscription','invoice','intent','charge']);
});
test('failed renewal, unpaid/trial, wrong price, stale invoice, refund and dispute cannot grant credits',async()=>{
 const changes=[(t:ReturnType<typeof make>)=>t.sub.status='past_due',(t:ReturnType<typeof make>)=>t.sub.status='trialing',(t:ReturnType<typeof make>)=>t.invoice.status='open',(t:ReturnType<typeof make>)=>t.invoice.amount_paid=0,(t:ReturnType<typeof make>)=>t.invoice.payments.data[0].status='open',(t:ReturnType<typeof make>)=>t.invoice.lines.data[0].pricing.price_details.price='price_wrong',(t:ReturnType<typeof make>)=>t.sub.items.data[0].current_period_start++,(t:ReturnType<typeof make>)=>t.intent.amount_received=0,(t:ReturnType<typeof make>)=>t.charge.amount_refunded=100,(t:ReturnType<typeof make>)=>t.charge.disputed=true];
 for(const change of changes){const t=make();change(t);assert.equal((await getEvidence(t.api,attached)).state,'unpaid');}
 const t=make();t.sub.status='canceled';assert.equal((await getEvidence(t.api,attached)).state,'terminal');
});
test('successful renewal verifies new paid period; scheduled cancellation retains paid period',async()=>{
 const t=make();t.sub.cancel_at_period_end=true;assert.equal((await getEvidence(t.api,attached)).state,'paid');
 t.invoice.billing_reason='subscription_cycle';t.invoice.lines.data[0].period={start:now+2678400,end:now+5270400};
 t.sub.items.data[0].current_period_start=now+2678400;t.sub.items.data[0].current_period_end=now+5270400;
 assert.equal((await getEvidence(t.api,attached)).start,now+2678400);
});
test('out-of-order invoice waits for session attachment, then reconciles latest subscription',async()=>{
 const t=make();await assert.rejects(handleEvent(t.db,t.api,event('invoice.paid',{id:invoiceId})),/await_checkout/);
 assert.ok(!t.calls.includes('apply'));t.session.status='complete';t.session.customer=cust;t.session.subscription=subId;
 await handleEvent(t.db,t.api,event('checkout.session.completed',{id:checkoutId}));assert.ok(t.calls.includes('apply'));
 const a=t.args.find(x=>x.p_state==='paid');assert.equal(a?.p_invoice,invoiceId);assert.equal(a?.p_charge,chargeId);
});
test('signed webhook handler reads current state rather than paid event payload; CAS failure retries',async()=>{
 const t=make();t.setOrder(attached);t.sub.status='canceled';await handleEvent(t.db,t.api,event('invoice.paid',{id:invoiceId,status:'paid'}));assert.equal(t.args.find(x=>x.p_state==='terminal')?.p_invoice,null);
 const p=make();p.setOrder(attached);p.setApply(false);await assert.rejects(handleEvent(p.db,p.api,event('invoice.paid',{id:invoiceId})),/retry_reconciliation/);
});
test('unrelated tutor subscription and live event do not touch AI billing; risk event blocks charge',async()=>{
 const t=make();t.sub.metadata={feature:'tutor'};await handleEvent(t.db,t.api,event('customer.subscription.updated',{id:subId}));assert.ok(!t.calls.includes('apply')&&!t.calls.includes('order'));
 await assert.rejects(handleEvent(t.db,t.api,{...event('charge.refunded',{id:chargeId}),livemode:true}),/not_sandbox/);
 for(const [type,payload,reason] of [['charge.refunded',{id:chargeId},'refund'],['charge.dispute.created',{charge:chargeId},'dispute'],['radar.early_fraud_warning.created',{charge:chargeId},'early_fraud']] as const){
  await handleEvent(t.db,t.api,event(type,payload));assert.equal(t.args.at(-1)?.p_reason,reason);
 }
});
test('portal obtains customer from authenticated order; refresh never trusts checkout redirect',async()=>{
 const t=make();t.setOrder(attached);await openPortal(t.db,t.api,user,returnUrl,'bpc_test');assert.equal(t.args.at(-1)?.customer,cust);
 await assert.rejects(openPortal(t.db,t.api,'wrong-user',returnUrl,'bpc_test'),/no_customer/);
 await refreshOrder(t.db,t.api,user);assert.ok(t.calls.includes('apply'));
});

import {createWebhookHandler} from '../../supabase/functions/_shared/ai-billing/webhook.ts';
test('webhook rejects missing/invalid signature, malformed body, and live mode before processing any payment',async()=>{
 const seen:unknown[]=[];let checks=0;
 const h=createWebhookHandler({verify:async(raw,sig)=>{checks++;if(sig!=='fixture-valid')throw Error('signature');return JSON.parse(raw);},process:async(e)=>{seen.push(e);}});
 const req=(raw:string,sig?:string)=>new Request('https://example.test',{method:'POST',headers:sig?{'stripe-signature':sig}:{},body:raw});
 assert.equal((await h(req('{}'))).status,400);assert.equal(checks,0);
 assert.equal((await h(req('{}','forged'))).status,400);
 assert.equal((await h(req('invalid','fixture-valid'))).status,400);
 assert.equal((await h(req('{"livemode":true}','fixture-valid'))).status,403);
 assert.equal((await h(req('x'.repeat(512001),'fixture-valid'))).status,400);
 assert.equal(seen.length,0);
 const payload='{"livemode":false}';assert.equal((await h(req(payload,'fixture-valid'))).status,200);assert.deepEqual(seen,[JSON.parse(payload)]);
});
test('webhook processing error responds retry, never acknowledges an unrecorded payment',async()=>{
 const h=createWebhookHandler({verify:async()=>({livemode:false}),process:async()=>{throw Error('db unavailable');}});
 const r=await h(new Request('https://example.test',{method:'POST',headers:{'stripe-signature':'fixture'},body:'{}'}));assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'retry'});
});
