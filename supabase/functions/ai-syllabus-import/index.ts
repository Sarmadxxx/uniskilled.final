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
    const v=await rpc('ai_syllabus_preview_status',{p_user:userId,p_mode:mode});
    return v&&v.mode===mode&&Number.isInteger(v.remainingDay)&&Number.isInteger(v.remainingMonth)?v:null;
  },
  async reserve(userId,mode,requestId){
    return (await rpc('ai_syllabus_preview_reserve',{p_user:userId,p_mode:mode,p_request:requestId}))===true;
  }
}));
