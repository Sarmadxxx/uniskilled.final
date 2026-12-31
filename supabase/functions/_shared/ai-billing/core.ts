// Sandbox Stripe subscriptions. This module cannot call Gemini or grant production credits.
export const CATALOG = Object.freeze({
  starter:{price:'price_1UsnreAHKBfu6wG2vAZg3GVm',amount:500,credits:100},
  plus:{price:'price_1UsnrnAHKBfu6wG2MEIeni1f',amount:1000,credits:250}
});
export type Plan=keyof typeof CATALOG;
export const FEATURE='study_campus_ai_sandbox_v1';
export type Order={id:string;user_id:string;plan:Plan;price_id:string;amount_cents:number;return_url:string;expires_at:number;checkout_id:string|null;customer_id:string|null;subscription_id:string|null;closed:boolean;version:number};
type Obj=Record<string,unknown>;
export type StripeApi={createCheckout:(params:Obj,idempotencyKey:string)=>Promise<unknown>;checkout:(id:string)=>Promise<unknown>;subscription:(id:string)=>Promise<unknown>;invoice:(id:string)=>Promise<unknown>;paymentIntent:(id:string)=>Promise<unknown>;charge:(id:string)=>Promise<unknown>;portal:(params:Obj)=>Promise<unknown>};
export type Db=(name:string,args:Obj)=>Promise<unknown>;
export const obj=(v:unknown):Obj=>v&&typeof v==='object'&&!Array.isArray(v)?v as Obj:{};
const str=(v:unknown):string=>typeof v==='string'?v:'';
const id=(v:unknown,prefix:string):string=>{const s=typeof v==='string'?v:str(obj(v).id);return s.startsWith(prefix)&&/^[A-Za-z0-9_]+$/.test(s)?s:'';};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const one=(v:unknown):Obj|null=>{const x=obj(v);return x.has_more===false&&Array.isArray(x.data)&&x.data.length===1?obj(x.data[0]):null;};
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v);
export const isPlan=(v:unknown):v is Plan=>v==='starter'||v==='plus';
export const allowedUrl=(v:unknown,host:string):string=>{try{const u=new URL(str(v));return u.protocol==='https:'&&u.hostname===host&&!u.port&&!u.username&&!u.password?u.href:'';}catch{return '';}};
const assert=(ok:unknown,error='stripe_mismatch')=>{if(!ok)throw Error(error);};
const testObject=(v:Obj)=>assert(v.livemode===false,'not_sandbox');
const metadata=(v:Obj)=>obj(v.metadata);
const asOrder=(v:unknown):Order|null=>{
  if(!v)return null;const o=obj(v);
  assert(uuid(o.id)&&uuid(o.user_id)&&isPlan(o.plan)&&integer(o.version)&&integer(o.expires_at)&&typeof o.return_url==='string'&&typeof o.closed==='boolean','invalid_order');
  const plan=o.plan as Plan;
  assert(o.price_id===CATALOG[plan].price&&o.amount_cents===CATALOG[plan].amount,'wrong_catalog');
  return o as Order;
};
const rpc=(db:Db,name:string,args:Obj)=>db('ai_billing_sandbox_'+name,args);
export async function beginCheckout(db:Db,api:StripeApi,user:string,plan:Plan,returnUrl:string,now=Math.floor(Date.now()/1000)){
  const order=asOrder(await rpc(db,'begin',{p_user:user,p_plan:plan,p_return_url:returnUrl}));
  assert(order&&order.user_id===user,'not_entitled');const o=order!;
  assert(!o.closed,'closed_order');assert(o.plan===plan,'existing_checkout');assert(o.return_url===returnUrl,'return_changed');
  if(o.subscription_id)return {state:'payment_pending'};
  let session:Obj;
  if(o.checkout_id)session=obj(await api.checkout(o.checkout_id));
  else{
    // Do not retry an uncertain create after the stored expiry window. Manual reconciliation
    // is required rather than creating duplicate subscriptions.
    assert(o.expires_at>now+31*60,'checkout_needs_review');
    session=obj(await api.createCheckout({
      mode:'subscription',ui_mode:'hosted_page',origin_context:'web',
      integration_identifier:'hosted_web_0001',
      line_items:[{price:o.price_id,quantity:1}],
      client_reference_id:o.id,metadata:{feature:FEATURE,order_id:o.id},
      subscription_data:{metadata:{feature:FEATURE,order_id:o.id},billing_mode:{type:'flexible'}},
      expires_at:o.expires_at,
      success_url:o.return_url+'&billingResult=success',
      cancel_url:o.return_url+'&billingResult=cancelled'
    },'uni-ai-sandbox-checkout-'+o.id));
    // Retrieve the authoritative object with its one line item (also for retries).
    const s=id(session.id,'cs_test_');assert(s,'missing_session');
    session=obj(await api.checkout(s));
  }
  await attachSession(db,o,session);
  if(session.status==='open'){
    const url=allowedUrl(session.url,'checkout.stripe.com');assert(url,'bad_checkout_url');
    return {state:'checkout',url};
  }
  if(session.status==='complete')return {state:'payment_pending'};
  return {state:'expired'};
}
export async function attachSession(db:Db,o:Order,session:Obj){
  testObject(session);
  const checkout=id(session.id,'cs_test_');const line=one(session.line_items);
  assert(checkout&&(!o.checkout_id||o.checkout_id===checkout)&&session.mode==='subscription'&&session.client_reference_id===o.id&&metadata(session).feature===FEATURE&&metadata(session).order_id===o.id&&session.currency==='eur'&&session.amount_total===o.amount_cents&&line&&id(line.price,'price_')===o.price_id&&line.quantity===1&&line.amount_total===o.amount_cents,'checkout_mismatch');
  assert(['open','complete','expired'].includes(str(session.status)),'bad_session_status');
  const cust=id(session.customer,'cus_')||null,sub=id(session.subscription,'sub_')||null;
  if(session.status==='complete')assert(cust&&sub,'missing_subscription');
  const attached=await rpc(db,'attach',{p_order:o.id,p_checkout:checkout,p_state:session.status,p_customer:cust,p_subscription:sub});
  assert(attached===true,'attach_conflict');
}
type Evidence={state:'paid'|'unpaid'|'terminal';invoice:string|null;charge:string|null;start:number|null;end:number|null};
function empty(state:Evidence['state']):Evidence{return {state,invoice:null,charge:null,start:null,end:null};}
// Verify the current subscription and the *actual paid invoice line period*, not
// invoice.period_start/end (which can be equal on the first invoice).
export async function getEvidence(api:StripeApi,o:Order):Promise<Evidence>{
  assert(o.subscription_id&&o.customer_id,'await_checkout');
  const sub=obj(await api.subscription(o.subscription_id!));testObject(sub);
  assert(id(sub.id,'sub_')===o.subscription_id&&id(sub.customer,'cus_')===o.customer_id&&metadata(sub).feature===FEATURE&&metadata(sub).order_id===o.id,'subscription_mismatch');
  if(sub.status==='canceled'||sub.status==='incomplete_expired')return empty('terminal');
  if(sub.status!=='active'||sub.pause_collection!=null)return empty('unpaid');
  const item=one(sub.items);
  if(!item||id(item.price,'price_')!==o.price_id||item.quantity!==1)return empty('unpaid');
  const invoiceId=id(sub.latest_invoice,'in_');if(!invoiceId)return empty('unpaid');
  const inv=obj(await api.invoice(invoiceId));testObject(inv);
  const parent=obj(inv.parent),details=obj(parent.subscription_details),line=one(inv.lines);
  if(id(inv.id,'in_')!==invoiceId||parent.type!=='subscription_details'||id(details.subscription,'sub_')!==o.subscription_id||id(inv.customer,'cus_')!==o.customer_id||inv.status!=='paid'||inv.currency!=='eur'||inv.amount_paid!==o.amount_cents||inv.amount_due!==o.amount_cents||inv.total!==o.amount_cents||!['subscription_create','subscription_cycle'].includes(str(inv.billing_reason))||!line)return empty('unpaid');
  const price=obj(obj(line.pricing).price_details),lp=obj(line.parent),ls=obj(lp.subscription_item_details),period=obj(line.period);
  const start=period.start,end=period.end;
  if(lp.type!=='subscription_item_details'||ls.proration!==false||id(ls.subscription,'sub_')!==o.subscription_id||id(ls.subscription_item,'si_')!==id(item.id,'si_')||price.price!==o.price_id||line.quantity!==1||line.amount!==o.amount_cents||line.currency!=='eur'||!integer(start)||!integer(end)||end<=start||start!==item.current_period_start||end!==item.current_period_end)return empty('unpaid');
  const payment=one(inv.payments),pay=payment?obj(payment.payment):{};
  const piId=id(pay.payment_intent,'pi_');
  if(!payment||payment.status!=='paid'||payment.currency!=='eur'||payment.amount_paid!==o.amount_cents||payment.invoice!==invoiceId||pay.type!=='payment_intent'||!piId)return empty('unpaid');
  const pi=obj(await api.paymentIntent(piId));testObject(pi);
  const chId=id(pi.latest_charge,'ch_');
  if(pi.id!==piId||pi.status!=='succeeded'||pi.amount_received!==o.amount_cents||pi.currency!=='eur'||id(pi.customer,'cus_')!==o.customer_id||!chId)return empty('unpaid');
  const ch=obj(await api.charge(chId));testObject(ch);
  if(ch.id!==chId||ch.paid!==true||ch.captured!==true||ch.status!=='succeeded'||ch.currency!=='eur'||ch.amount!==o.amount_cents||id(ch.payment_intent,'pi_')!==piId||id(ch.customer,'cus_')!==o.customer_id||ch.refunded!==false||ch.amount_refunded!==0||ch.disputed!==false)return empty('unpaid');
  return {state:'paid',invoice:invoiceId,charge:chId,start,end};
}
async function reconcile(db:Db,api:StripeApi,order:Order,event:string|null){
  if(order.closed)return; // Closed is terminal; no stale webhook may reopen it.
  const ev=await getEvidence(api,order);
  const ok=await rpc(db,'apply',{p_order:order.id,p_version:order.version,p_subscription:order.subscription_id,p_customer:order.customer_id,p_state:ev.state,p_invoice:ev.invoice,p_charge:ev.charge,p_start:ev.start,p_end:ev.end,p_event:event});
  assert(ok===true,'retry_reconciliation');
}
export async function refreshOrder(db:Db,api:StripeApi,user:string){
  let o=asOrder(await rpc(db,'current',{p_user:user}));if(!o||o.closed)return;
  if(o.checkout_id&&!o.subscription_id){
    const session=obj(await api.checkout(o.checkout_id));await attachSession(db,o,session);
    o=asOrder(await rpc(db,'current',{p_user:user}));
  }
  if(o?.subscription_id)await reconcile(db,api,o,null);
}
export async function openPortal(db:Db,api:StripeApi,user:string,returnUrl:string,configuration:string){
  const o=asOrder(await rpc(db,'current',{p_user:user}));assert(o&&o.user_id===user&&o.customer_id&&!o.closed,'no_customer');
  assert(o!.return_url===returnUrl,'return_changed');
  const result=obj(await api.portal({customer:o!.customer_id,return_url:returnUrl,configuration}));
  const url=allowedUrl(result.url,'billing.stripe.com');assert(url,'bad_portal_url');return {url};
}
// Input MUST be a signature-verified test-mode Stripe event. Only event IDs and
// trusted object associations are used; the mutable state is re-read from Stripe.
export async function handleEvent(db:Db,api:StripeApi,event:unknown){
  const e=obj(event);testObject(e);const eventId=id(e.id,'evt_');assert(eventId,'bad_event');
  const type=str(e.type),payload=obj(obj(e.data).object);
  if(['charge.refunded','charge.dispute.created','radar.early_fraud_warning.created'].includes(type)){
    const charge=type==='charge.refunded'?id(payload.id,'ch_'):id(payload.charge,'ch_');assert(charge,'bad_charge');
    const reason=type==='charge.refunded'?'refund':type==='charge.dispute.created'?'dispute':'early_fraud';
    // Store charge risk even when invoice.paid arrives later. It is sandbox-only,
    // never modifies tutor payment data, and revokes only matching AI periods.
    assert(await rpc(db,'risk',{p_charge:charge,p_reason:reason,p_event:eventId})===true,'risk_retry');return;
  }
  if(['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired'].includes(type)){
    const checkout=id(payload.id,'cs_test_');assert(checkout,'bad_checkout');
    const session=obj(await api.checkout(checkout));testObject(session);
    if(metadata(session).feature!==FEATURE)return;
    const orderId=metadata(session).order_id;assert(uuid(orderId),'bad_order');
    let o=asOrder(await rpc(db,'order',{p_order:orderId}));assert(o,'order_not_ready');
    await attachSession(db,o!,session);
    o=asOrder(await rpc(db,'order',{p_order:orderId}));
    if(o?.subscription_id)await reconcile(db,api,o,eventId);
    return;
  }
  let subId='';
  if(['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed'].includes(type))subId=id(payload.id,'sub_');
  else if(['invoice.paid','invoice.payment_failed','invoice.voided','invoice.marked_uncollectible','invoice.payment_action_required'].includes(type)){
    const invId=id(payload.id,'in_');assert(invId,'bad_invoice');
    const inv=obj(await api.invoice(invId));testObject(inv);
    subId=id(obj(obj(inv.parent).subscription_details).subscription,'sub_');
    if(!subId)return; // Unrelated invoices.
  }else return;
  assert(subId,'bad_subscription');
  const sub=obj(await api.subscription(subId));testObject(sub);
  if(metadata(sub).feature!==FEATURE)return;
  const orderId=metadata(sub).order_id;assert(uuid(orderId),'bad_order');
  const order=asOrder(await rpc(db,'order',{p_order:orderId}));assert(order,'order_not_ready');
  assert(order!.subscription_id===subId,'await_checkout'); // Stripe retries if invoice arrives before checkout completion.
  await reconcile(db,api,order!,eventId);
}
