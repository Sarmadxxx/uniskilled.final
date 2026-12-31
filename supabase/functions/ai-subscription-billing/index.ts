import { beginCheckout,isPlan,obj,openPortal,refreshOrder } from '../_shared/ai-billing/core.ts';
import { configuration,stripeClient,stripeApi,database,authenticate,boundedText } from '../_shared/ai-billing/runtime.ts';

Deno.serve(async(req)=>{
  const config=configuration(),origin=req.headers.get('origin')||'';
  const headers:Record<string,string>={'Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
  if(config&&origin===config.origin)Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info'});
  const send=(data:Record<string,unknown>,status=200)=>Response.json(data,{status,headers});
  if(!config)return send({enabled:false,error:'disabled'},503);
  if(origin!==config.origin)return send({error:'origin_not_allowed'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return send({error:'method'},405);
  try{
    const user=await authenticate(config,req);if(!user)return send({error:'unauthorized'},401);
    let data:Record<string,unknown>;
    try{data=obj(JSON.parse(await boundedText(req,2048)));}catch{return send({error:'bad_request'},400);}
    const db=database(config),api=stripeApi(stripeClient(config));
    const status=obj(await db('ai_billing_sandbox_status',{p_user:user}));
    if(status.enabled!==true)return send({enabled:false,error:'not_entitled'},403);
    if(data.action==='status'&&Object.keys(data).length===1)return send({...status,sandbox:true});
    if(data.action==='refresh'&&Object.keys(data).length===1){
      await refreshOrder(db,api,user);return send({...obj(await db('ai_billing_sandbox_status',{p_user:user})),sandbox:true});
    }
    if(data.action==='checkout'&&Object.keys(data).length===2&&isPlan(data.plan)){
      if(status.state==='paid'||status.state==='payment_pending')return send({error:'already_subscribed'},409);
      const result=await beginCheckout(db,api,user,data.plan,config.returnUrl);
      return send({...result,sandbox:true});
    }
    if(data.action==='portal'&&Object.keys(data).length===1)return send({...await openPortal(db,api,user,config.returnUrl,config.config),sandbox:true});
    return send({error:'bad_request'},400);
  }catch(err){
    const reason=err instanceof Error&&['existing_checkout','checkout_needs_review','closed_order','return_changed','no_customer'].includes(err.message)?err.message:'unavailable';
    return send({error:reason},reason==='unavailable'?503:409);
  }
});
