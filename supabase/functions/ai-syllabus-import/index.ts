import { createGateway } from './gateway.ts';
const env=(k:string)=>Deno.env.get(k);
const base=()=>env('SUPABASE_URL')!;
async function rpc(name:string,args:Record<string,unknown>){
  const key=env('SUPABASE_SERVICE_ROLE_KEY');
  if(!key||!base())throw new Error('not_configured');
  const r=await fetch(base()+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(6000),redirect:'error'});
  if(!r.ok)throw new Error('quota_unavailable');
  return await r.json();
}
Deno.serve(createGateway({
  env,
  async authenticate(bearer){
    const pub=env('SUPABASE_ANON_KEY');
    if(!pub||!base())throw new Error('not_configured');
    const r=await fetch(base()+'/auth/v1/user',{headers:{apikey:pub,Authorization:'Bearer '+bearer},signal:AbortSignal.timeout(6000),redirect:'error'});
    if(!r.ok)return null;
    const user=await r.json();return typeof user.id==='string'&&user.is_anonymous!==true?user.id:null;
  },
  async access(userId,mode){
    const v=mode==='subscription'?await rpc('ai_subscription_status',{p_user:userId}):await rpc('ai_syllabus_preview_status',{p_user:userId,p_mode:mode});
    if(mode==='subscription'&&v?.state==='disabled')throw Error('disabled');
    if(mode==='subscription'&&v?.state!=='paid')return null;
    return v&&v.mode===mode&&Number.isInteger(v.remainingDay)&&Number.isInteger(v.remainingMonth)?v:null;
  },
  async reserve(userId,mode,requestId){
    return (await (mode==='subscription'?rpc('ai_subscription_reserve',{p_user:userId,p_request:requestId}):rpc('ai_syllabus_preview_reserve',{p_user:userId,p_mode:mode,p_request:requestId})))===true;
  },
  async settle(userId,requestId,delivered){
    return (await rpc('ai_subscription_settle',{p_user:userId,p_request:requestId,p_delivered:delivered}))===true;
  }
}));
