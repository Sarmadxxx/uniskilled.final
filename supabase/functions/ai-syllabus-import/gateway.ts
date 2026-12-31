import { extractSyllabus, LIMITS, MODEL, SAMPLE } from './extractor.ts';

export const POLICY = Object.freeze({ perUserDay:3, perUserMonth:20, globalDay:10, globalMonth:100, inputChars:12000, inputTokens:LIMITS.input, outputTokens:LIMITS.output, estimatedMaxUsd:0.00465 });
type Mode = 'synthetic' | 'paid_private';
type Access = { mode: Mode; remainingDay: number; remainingMonth: number };
export type Dependencies = {
  env:(k:string)=>string|undefined;
  authenticate:(bearer:string)=>Promise<string|null>;
  access:(userId:string,mode:Mode)=>Promise<Access|null>;
  reserve:(userId:string,mode:Mode,requestId:string)=>Promise<boolean>;
  fetcher?:typeof fetch;
};
const ORIGINS = new Set(['https://uniskilled.com','https://www.uniskilled.com']);
const uuid = (v:unknown): v is string => typeof v==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const keys=(v:Record<string,unknown>,expected:string[])=>Object.keys(v).sort().join(',')===expected.sort().join(',');
async function body(req:Request) {
  const reader=req.body?.getReader();
  if(!reader) throw Error('bad_request');
  const decoder=new TextDecoder();let size=0,raw='';
  try {
    while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>52000){await reader.cancel();throw Error('too_large');}raw+=decoder.decode(value,{stream:true});}
    return JSON.parse(raw+decoder.decode());
  } catch { throw Error('bad_request'); }
}
export function createGateway(dep:Dependencies){
  return async(req:Request):Promise<Response>=>{
    const origin=req.headers.get('origin')||'';
    const headers:Record<string,string>={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
    if(ORIGINS.has(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'});
    const send=(data:Record<string,unknown>,status=200)=>Response.json(data,{status,headers});
    if(origin&&!ORIGINS.has(origin))return send({error:'origin_not_allowed'},403);
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(req.method!=='POST')return send({error:'method'},405);
    // Disabled by default; real text requires an explicit reviewed paid-private mode.
    const configured=dep.env('AI_SYLLABUS_MODE');
    const mode:Mode|null=configured==='synthetic'? 'synthetic':configured==='paid_private'&&dep.env('AI_SYLLABUS_PAID_PRIVATE_REVIEWED')==='yes'? 'paid_private':null;
    if(!mode || !dep.env('GEMINI_API_KEY')?.trim())return send({available:false,error:'disabled'},503);
    const bearer=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if(!bearer||bearer.length>8192)return send({error:'unauthorized'},401);
    try {
      const userId=await dep.authenticate(bearer);
      if(!userId)return send({error:'unauthorized'},401);
      const data=await body(req);
      if(!object(data))return send({error:'bad_request'},400);
      // Independent, server-controlled allowlist. No client claims, demo flags, or payment hints grant access.
      const access=await dep.access(userId,mode);
      if(!access||access.mode!==mode)return send({available:false,error:'not_entitled'},403);
      if(data.action==='status'&&keys(data,['action']))return send({available:true,mode,policy:POLICY,remainingDay:access.remainingDay,remainingMonth:access.remainingMonth});
      let text:string;
      if(mode==='synthetic'&&data.action==='sample'&&keys(data,['action','requestId'])&&uuid(data.requestId))text=SAMPLE;
      else if(mode==='paid_private'&&data.action==='extract'&&keys(data,['action','requestId','consent','text'])&&uuid(data.requestId)&&data.consent===true&&typeof data.text==='string'){
        text=data.text.trim();
        if(text.length<40||text.length>POLICY.inputChars)return send({error:'input_limit'},422);
      }else return send({error:'bad_request'},400);
      // Durably reserve a whole attempt BEFORE either provider call. No automatic retries or refunds.
      if(!await dep.reserve(userId,mode,data.requestId as string))return send({error:'limit_or_duplicate'},429);
      try {
        const result=await extractSyllabus(text,dep.env('GEMINI_API_KEY')!,dep.fetcher);
        return send({available:true,mode,model:MODEL,...result,reviewRequired:true});
      }catch(err){
        const reason=err instanceof Error&&['input_limit','usage_limit','invalid_output','incomplete','missing_usage'].includes(err.message)?err.message:'provider_unavailable';
        return send({error:reason,attemptCounted:true},reason==='input_limit'||reason==='invalid_output'?422:502);
      }
    }catch(err){return send({error:err instanceof Error&&err.message==='bad_request'?'bad_request':'unavailable'},err instanceof Error&&err.message==='bad_request'?400:503);}
  };
}
