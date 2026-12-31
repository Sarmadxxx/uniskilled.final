import Stripe from 'npm:stripe@23.4.0';
import type { Db, StripeApi } from './core.ts';

export const env=(name:string)=>Deno.env.get(name);
const PRODUCTION_PROJECT='orghkbbohnabcietidiv';
export function configuration(){
  // The actual production Supabase project cannot run this sandbox integration,
  // even if a test key is mistakenly installed there.
  const base=(env('SUPABASE_URL')||'').replace(/\/$/,'');
  const expected=(env('AI_BILLING_SANDBOX_PROJECT_URL')||'').replace(/\/$/,'');
  const key=env('AI_BILLING_TEST_STRIPE_KEY')||'';
  const origin=env('AI_BILLING_SANDBOX_ORIGIN')||'';
  const webhook=env('AI_BILLING_TEST_WEBHOOK_SECRET')||'';
  const config='bpc_1Uso1kAHKBfu6wG2ra4RlBhK';
  try {
    const b=new URL(base),u=new URL(origin);
    if(env('AI_BILLING_SANDBOX_ENABLED')!=='yes'||base!==expected||b.protocol!=='https:'||!b.hostname.endsWith('.supabase.co')||b.hostname.includes(PRODUCTION_PROJECT)||b.origin!==base||u.protocol!=='https:'||u.origin!==origin||/(^|\.)uniskilled\.com$/i.test(u.hostname)||!/^(rk_test_)/.test(key)||!webhook.startsWith('whsec_')||!env('SUPABASE_SERVICE_ROLE_KEY')||!env('SUPABASE_ANON_KEY'))return null;
    return {base,key,origin,webhook,config,returnUrl:origin+'/studyhq.html?aiPreview=1&aiBillingSandbox=1'};
  }catch{return null;}
}
export type Config=NonNullable<ReturnType<typeof configuration>>;
export function stripeClient(config:Config){
  return new Stripe(config.key,{apiVersion:'2026-12-16.endive' as Stripe.LatestApiVersion,httpClient:Stripe.createFetchHttpClient(),timeout:10000,maxNetworkRetries:0});
}
export function stripeApi(stripe:Stripe):StripeApi{
  return{
    createCheckout:(params,key)=>stripe.checkout.sessions.create(params as unknown as Stripe.Checkout.SessionCreateParams,{idempotencyKey:key}),
    checkout:id=>stripe.checkout.sessions.retrieve(id,{expand:['line_items']}),
    subscription:id=>stripe.subscriptions.retrieve(id),
    invoice:id=>stripe.invoices.retrieve(id,{expand:['payments']}),
    paymentIntent:id=>stripe.paymentIntents.retrieve(id),
    charge:id=>stripe.charges.retrieve(id),
    portal:params=>stripe.billingPortal.sessions.create(params as unknown as Stripe.BillingPortal.SessionCreateParams)
  };
}
export function database(config:Config):Db{
  return async(name,args)=>{
    const key=env('SUPABASE_SERVICE_ROLE_KEY')!;
    const r=await fetch(config.base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(6000),redirect:'error'});
    if(!r.ok)throw Error('db_unavailable');return await r.json();
  };
}
export async function authenticate(config:Config,req:Request){
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token||token.length>8192)return null;
  const r=await fetch(config.base+'/auth/v1/user',{headers:{apikey:env('SUPABASE_ANON_KEY')!,Authorization:'Bearer '+token},signal:AbortSignal.timeout(6000),redirect:'error'});
  if(!r.ok)return null;const u=await r.json();return typeof u.id==='string'&&u.is_anonymous!==true?u.id:null;
}
export { boundedText } from './webhook.ts';
