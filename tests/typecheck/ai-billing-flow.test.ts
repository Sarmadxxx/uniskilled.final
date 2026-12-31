// Combined acceptance fixture: real Stripe SDK + signed webhook + the actual proposed
// SQL ledger, on the disposable CI database. Stripe HTTP responses are synthetic and
// no Stripe/Gemini key, production project, or external payment request is used.
import Stripe from 'npm:stripe@23.4.0';
import { beginCheckout, CATALOG, FEATURE, handleEvent, obj, openPortal, refreshOrder, type Db, type Plan } from '../../supabase/functions/_shared/ai-billing/core.ts';
import { stripeApi } from '../../supabase/functions/_shared/ai-billing/runtime.ts';
import { createWebhookHandler } from '../../supabase/functions/_shared/ai-billing/webhook.ts';

function equal(a:unknown,b:unknown,label:string){
  if(a!==b) throw Error(label+': expected '+JSON.stringify(b)+', got '+JSON.stringify(a));
}
async function sql(query:string){
  // No configurable remote host, port, DB, or credentials.
  const result=await new Deno.Command('psql',{
    args:['-X','-qAt','--no-password','--host=127.0.0.1','--port=5432','--username=postgres','--dbname=ai_quota_ci','-v','ON_ERROR_STOP=1','-c',query],
    clearEnv:true,env:{PGCONNECT_TIMEOUT:'3',PGHOSTADDR:'127.0.0.1',PATH:'/usr/bin:/bin'},stdout:'piped',stderr:'piped'
  }).output();
  if(!result.success) throw Error('isolated DB query failed: '+new TextDecoder().decode(result.stderr));
  return new TextDecoder().decode(result.stdout).trim();
}
function literal(v:unknown){
  if(v===null)return 'null';
  if(typeof v==='number'&&Number.isSafeInteger(v))return String(v);
  // Only test-local fixture values are permitted, not arbitrary SQL or network input.
  if(typeof v==='string'&&/^[A-Za-z0-9_:/.?=&-]+$/.test(v))return "'"+v+"'";
  throw Error('unexpected fixture argument');
}
const db:Db=async(name,args)=>{
  if(!/^ai_billing_sandbox_(status|begin|current|order|attach|apply|risk)$/.test(name))throw Error('unexpected RPC');
  const params=Object.entries(args).map(([k,v])=>{
    if(!/^p_[a-z_]+$/.test(k))throw Error('unexpected argument');
    return k+' => '+literal(v);
  }).join(',');
  const result=await sql('set role service_role; select to_json(public.'+name+'('+params+'))::text');
  return result?JSON.parse(result):null;
};
const list=(v:unknown)=>({data:[v],has_more:false});
const secret='fixture-flow-signing-secret-not-a-real-credential';
async function signature(raw:string){
  const t=Math.floor(Date.now()/1000),enc=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const digest=new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(t+'.'+raw)));
  return 't='+t+',v1='+Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
}
Deno.test('signed payment -> SQL ledger -> exact sandbox allowance; never live AI',async()=>{
  equal(Deno.env.get('AI_QUOTA_CI_ISOLATED'),'yes','CI marker');
  equal(Deno.env.get('PGHOST'),'127.0.0.1','loopback host');
  equal(Deno.env.get('PGDATABASE'),'ai_quota_ci','isolated DB');
  equal(await sql("select current_database()='ai_quota_ci' and to_regnamespace('ai_billing_sandbox') is not null and to_regnamespace('ai_subscription_private') is not null and (select count(*)=2 from ai_billing_sandbox.orders)"),'t','previous isolated fixture exists');
  const users=(await sql("select id from auth.users where id in (md5('ai-ci-user-7')::uuid,md5('ai-ci-user-8')::uuid,md5('ai-ci-user-9')::uuid) order by id")).split('\n');
  equal(users.length,3,'fictional users');
  for(const uid of users.slice(0,2))await sql("insert into ai_billing_sandbox.testers values('"+uid+"',now()+interval '1 hour')");
  const now=Math.floor(Date.now()/1000);
  const returnUrl='https://preview.example.com/studyhq.html?aiPreview=1&aiBillingSandbox=1';
  const status=async(uid:string)=>obj(await db('ai_billing_sandbox_status',{p_user:uid}));
  equal((await status(users[2])).enabled,false,'non-tester denied');
  for(const [index,plan] of (['starter','plus'] as Plan[]).entries()){
    const user=users[index],offer=CATALOG[plan],suffix='flow_'+plan;
    const cs='cs_test_'+suffix,sub='sub_'+suffix,cus='cus_'+suffix,item='si_'+suffix,inv='in_'+suffix,pi='pi_'+suffix,ch='ch_'+suffix;
    let orderId='',creates=0,phase:'open'|'paid'|'failed'|'canceled'='open';
    let refund=false;
    const meta=()=>({feature:FEATURE,order_id:orderId});
    const session=()=>({id:cs,livemode:false,mode:'subscription',status:phase==='open'?'open':'complete',payment_status:phase==='open'?'unpaid':'paid',client_reference_id:orderId,metadata:meta(),currency:'eur',amount_total:offer.amount,line_items:list({price:{id:offer.price},quantity:1,amount_total:offer.amount}),customer:phase==='open'?null:cus,subscription:phase==='open'?null:sub,url:'https://checkout.stripe.com/c/pay/'+cs});
    // Real Stripe SDK requests go only to a short-lived loopback fixture server.
    const server=Deno.serve({hostname:'127.0.0.1',port:0,onListen:()=>{}},async req=>{
      const path=new URL(req.url).pathname;
      if(req.method==='POST'&&path==='/v1/checkout/sessions'){
        const data=new URLSearchParams(await req.text());
        orderId=data.get('client_reference_id')||'';
        equal(data.get('line_items[0][price]'),offer.price,'server-selected price');
        equal(data.get('line_items[0][quantity]'),'1','one subscription');
        equal(data.get('mode'),'subscription','subscription mode');
        equal(data.has('subscription_data[trial_period_days]'),false,'no free trial');
        equal(req.headers.get('idempotency-key'),'uni-ai-sandbox-checkout-'+orderId,'durable idempotency key');
        creates++;
        return Response.json(session());
      }
      if(path==='/v1/checkout/sessions/'+cs)return Response.json(session());
      if(path==='/v1/subscriptions/'+sub)return Response.json({id:sub,livemode:false,customer:cus,status:phase==='failed'?'past_due':phase==='canceled'?'canceled':'active',metadata:meta(),pause_collection:null,latest_invoice:inv,items:list({id:item,price:{id:offer.price},quantity:1,current_period_start:now-10,current_period_end:now+2592000})});
      if(path==='/v1/invoices/'+inv)return Response.json({id:inv,livemode:false,customer:cus,status:'paid',currency:'eur',amount_paid:offer.amount,amount_due:offer.amount,total:offer.amount,billing_reason:'subscription_create',parent:{type:'subscription_details',subscription_details:{subscription:sub}},lines:list({currency:'eur',amount:offer.amount,quantity:1,period:{start:now-10,end:now+2592000},parent:{type:'subscription_item_details',subscription_item_details:{subscription:sub,subscription_item:item,proration:false}},pricing:{price_details:{price:offer.price}}}),payments:list({status:'paid',currency:'eur',invoice:inv,amount_paid:offer.amount,payment:{type:'payment_intent',payment_intent:pi}})});
      if(path==='/v1/payment_intents/'+pi)return Response.json({id:pi,livemode:false,status:'succeeded',amount_received:offer.amount,currency:'eur',customer:cus,latest_charge:ch});
      if(path==='/v1/charges/'+ch)return Response.json({id:ch,livemode:false,paid:true,captured:true,status:'succeeded',amount:offer.amount,currency:'eur',customer:cus,payment_intent:pi,refunded:refund,amount_refunded:refund?offer.amount:0,disputed:false});
      if(req.method==='POST'&&path==='/v1/billing_portal/sessions'){
        const data=new URLSearchParams(await req.text());
        equal(data.get('customer'),cus,'portal owner');
        return Response.json({url:'https://billing.stripe.com/p/session/fixture'});
      }
      return Response.json({error:{message:'unrecognized fixture path'}},{status:404});
    });
    try {
      const stripe=new Stripe('sandbox-fixture-not-a-key',{host:'127.0.0.1',port:server.addr.port,protocol:'http',httpClient:Stripe.createFetchHttpClient(),maxNetworkRetries:0,timeout:5000});
      const api=stripeApi(stripe);
      const handler=createWebhookHandler({verify:(raw,sig)=>stripe.webhooks.constructEventAsync(raw,sig,secret,300,Stripe.createSubtleCryptoProvider()),process:e=>handleEvent(db,api,e)});
      const send=async(type:string,id:string,event:string,valid=true,live=false)=>{
        const raw=JSON.stringify({id:'evt_'+suffix+'_'+event,livemode:live,type,data:{object:{id}}});
        const sig=await signature(raw);
        return (await handler(new Request('https://example.test',{method:'POST',headers:{'stripe-signature':sig},body:valid?raw:raw+' '}))).status;
      };
      equal((await status(user)).state,'subscription_required','no free access');
      equal((await status(user)).creditsIncluded,undefined,'no free credits');
      equal((await beginCheckout(db,api,user,plan,returnUrl)).state,'checkout','checkout started');
      equal((await beginCheckout(db,api,user,plan,returnUrl)).state,'checkout','duplicate click');
      equal(creates,1,'one Stripe operation');
      equal((await status(user)).state,'checkout_pending','checkout does not grant credits');
      phase='paid';
      equal(await send('invoice.paid',inv,'before_checkout'),503,'out-of-order event retries');
      equal(await send('checkout.session.completed',cs,'forged',false),400,'forged signature denied');
      equal(await send('checkout.session.completed',cs,'live',true,true),403,'live event denied');
      equal((await status(user)).creditsIncluded,undefined,'unverified events do not grant credits');
      equal(await send('checkout.session.completed',cs,'completed'),200,'signed payment accepted and reconciled');
      equal((await status(user)).state,'paid','paid sandbox status');
      equal((await status(user)).creditsIncluded,offer.credits,'correct sandbox allowance');
      equal(await send('checkout.session.completed',cs,'completed'),200,'duplicate webhook accepted idempotently');
      equal(await send('invoice.paid',inv,'before_checkout'),200,'out-of-order retry succeeds');
      equal(await sql("select count(*) from ai_billing_sandbox.periods where order_id='"+orderId+"'"),'1','only one invoice allowance');
      equal(await sql("select count(*) from ai_subscription_private.periods where user_id='"+user+"'"),'0','never unlocks real AI');
      equal((await openPortal(db,api,user,returnUrl,'bpc_fixture')).url,'https://billing.stripe.com/p/session/fixture','correct portal');
      phase='failed';
      equal(await send('invoice.payment_failed',inv,'failed'),200,'failed payment handled');
      equal((await status(user)).creditsIncluded,undefined,'failure removes entitlement');
      phase='paid';
      await refreshOrder(db,api,user);
      equal((await status(user)).creditsIncluded,offer.credits,'verified recovery via refresh');
      refund=true;
      equal(await send('charge.refunded',ch,'refund'),200,'refund processed');
      equal((await status(user)).creditsIncluded,undefined,'refund removes entitlement');
      refund=false;
      equal(await send('invoice.paid',inv,'late'),200,'late paid event processed');
      equal((await status(user)).creditsIncluded,undefined,'blocked charge remains revoked');
      phase='canceled';
      equal(await send('customer.subscription.deleted',sub,'cancel'),200,'cancellation handled');
      equal((await status(user)).state,'subscription_required','canceled user locked');
      console.log('PASS '+plan+': signed payment, allowance, duplicate, failure, refund, cancel, isolation');
    } finally { await server.shutdown(); }
  }
});
