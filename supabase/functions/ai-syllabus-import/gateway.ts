import { extractSyllabus, LIMITS, MODEL, SAMPLE } from './extractor.ts';
import { generateQuiz, validSettings, type Difficulty } from './quiz.ts';
import { generatePlan, validAvailability } from './planner.ts';

export const POLICY = Object.freeze({ perUserDay:3, perUserMonth:20, globalDay:10, globalMonth:100, inputChars:12000, inputTokens:LIMITS.input, outputTokens:LIMITS.output, estimatedMaxUsd:0.00465 });
type Mode = 'synthetic' | 'subscription';
export const SUBSCRIPTION_PLANS = Object.freeze({starter:{priceCents:500,credits:100},plus:{priceCents:1000,credits:250}});
export const SUBSCRIPTION_POLICY = Object.freeze({...POLICY,perUserDay:20,perUserMonth:250,globalDay:500,globalMonth:10000});
type Access = { mode: Mode; remainingDay: number; remainingMonth: number; plan?: keyof typeof SUBSCRIPTION_PLANS; creditsIncluded?: number; creditsRemaining?: number; periodEndsAt?: string };
export type Dependencies = {
  env:(k:string)=>string|undefined;
  authenticate:(bearer:string)=>Promise<string|null>;
  access:(userId:string,mode:Mode)=>Promise<Access|null>;
  reserve:(userId:string,mode:Mode,requestId:string)=>Promise<boolean>;
  settle?:(userId:string,requestId:string,delivered:boolean)=>Promise<boolean>;
  fetcher?:typeof fetch;
};
const ORIGINS = new Set(['https://uniskilled.com','https://www.uniskilled.com']);
const uuid = (v:unknown): v is string => typeof v==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const keys=(v:Record<string,unknown>,expected:string[])=>Object.keys(v).sort().join(',')===expected.sort().join(',');
// Binary files are never accepted. This is supplementary input hygiene, not a
// prompt-injection detector; model privileges remain isolated even for hostile text.
export function validSourceText(text:string,min:number,max:number){
  return text.length>=min&&text.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)&&
    !/^\s*(?:%PDF-|JVBERi0|data:application\/pdf|data:application\/octet-stream)/i.test(text);
}
async function body(req:Request) {
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))throw Error('bad_request');
  const length=req.headers.get('content-length');
  if(length&&(!/^\d+$/.test(length)||Number(length)>52000))throw Error('bad_request');
  const reader=req.body?.getReader();
  if(!reader) throw Error('bad_request');
  const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,raw='',expired=false;
  let timer:ReturnType<typeof setTimeout>;
  const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{expired=true;void reader.cancel().catch(()=>{});reject(Error('bad_request'));},5000);});
  try {
    return await Promise.race([timeout,(async()=>{
      while(true){const {value,done}=await reader.read();if(expired)throw Error('bad_request');if(done)break;size+=value.byteLength;if(size>52000)throw Error('too_large');raw+=decoder.decode(value,{stream:true});}
      return JSON.parse(raw+decoder.decode());
    })()]);
  } catch { void reader.cancel().catch(()=>{});throw Error('bad_request'); }
  finally {clearTimeout(timer!);}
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
    // Disabled by default; real text requires an explicit reviewed subscription mode.
    const configured=dep.env('AI_SYLLABUS_MODE');
    const mode:Mode|null=configured==='synthetic'? 'synthetic':configured==='subscription'&&dep.env('AI_SYLLABUS_SUBSCRIPTION_REVIEWED')==='yes'&&dep.settle? 'subscription':null;
    if(!mode || !dep.env('GEMINI_API_KEY')?.trim())return send({available:false,error:'disabled'},503);
    const bearer=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if(!bearer||bearer.length>8192)return send({error:'unauthorized'},401);
    try {
      const userId=await dep.authenticate(bearer);
      if(!userId)return send({error:'unauthorized'},401);
      const data=await body(req);
      if(!object(data))return send({error:'bad_request'},400);
      // Quiz is separately disabled by default, even when syllabus access is enabled.
      const quizAction = data.action === 'quiz' || data.action === 'quiz_status';
      if (quizAction && (mode !== 'subscription' || dep.env('AI_QUIZ_SUBSCRIPTION_REVIEWED') !== 'yes')) return send({available:false,error:'disabled'},503);
      const plannerAction = data.action === 'plan' || data.action === 'plan_status';
      if (plannerAction && (mode !== 'subscription' || dep.env('AI_PLANNER_SUBSCRIPTION_REVIEWED') !== 'yes')) return send({available:false,error:'disabled'},503);
      const isStatus = (data.action === 'status' || data.action === 'quiz_status' || data.action === 'plan_status') && keys(data,['action']);
      // Independent, server-controlled entitlement. No client claims, demo flags, or payment hints grant access.
      const access=await dep.access(userId,mode);
      if(!access||access.mode!==mode){
        if(mode==='subscription'&&isStatus)return send({available:false,mode,state:'subscription_required',plans:SUBSCRIPTION_PLANS});
        return send({available:false,error:'not_entitled'},403);
      }
      if(isStatus)return send({available:true,...access,policy:mode==='subscription'?SUBSCRIPTION_POLICY:POLICY});
      let text:string;
      if(mode==='synthetic'&&data.action==='sample'&&keys(data,['action','requestId'])&&uuid(data.requestId))text=SAMPLE;
      else if(mode==='subscription'&&data.action==='extract'&&keys(data,['action','requestId','consent','text'])&&uuid(data.requestId)&&data.consent===true&&typeof data.text==='string'){
        text=data.text.trim();
        if(!validSourceText(text,40,POLICY.inputChars))return send({error:'input_limit'},422);
      }else if(mode==='subscription'&&data.action==='quiz'&&keys(data,['action','requestId','consent','text','count','difficulty'])&&uuid(data.requestId)&&data.consent===true&&typeof data.text==='string'&&validSettings(data.count,data.difficulty)){
        text=data.text.trim();
        if(!validSourceText(text,200,POLICY.inputChars))return send({error:'input_limit'},422);
      }else if(mode==='subscription'&&data.action==='plan'&&keys(data,['action','requestId','consent','text','available'])&&uuid(data.requestId)&&data.consent===true&&typeof data.text==='string'&&validAvailability(data.available)){
        text=data.text.trim();
        if(!validSourceText(text,20,6000))return send({error:'input_limit'},422);
      }else return send({error:'bad_request'},400);
      // Durably reserve an attempt and, in subscription mode, one credit BEFORE either provider call. No automatic retries.
      if(!await dep.reserve(userId,mode,data.requestId as string))return send({error:'limit_or_duplicate'},429);
      let result:Awaited<ReturnType<typeof extractSyllabus>>|Awaited<ReturnType<typeof generateQuiz>>|Awaited<ReturnType<typeof generatePlan>>;
      try {
        result=data.action==='quiz'&&validSettings(data.count,data.difficulty)
          ? await generateQuiz(text,data.count,data.difficulty as Difficulty,dep.env('GEMINI_API_KEY')!,dep.fetcher)
          : data.action==='plan'&&validAvailability(data.available)
          ? await generatePlan(text,data.available,dep.env('GEMINI_API_KEY')!,dep.fetcher)
          : await extractSyllabus(text,dep.env('GEMINI_API_KEY')!,dep.fetcher);
      }catch(err){
        if(mode==='subscription'&&!await dep.settle!(userId,data.requestId as string,false))return send({error:'settlement_unavailable',attemptCounted:true},503);
        const reason=err instanceof Error&&['input_limit','usage_limit','invalid_output','incomplete','missing_usage'].includes(err.message)?err.message:'provider_unavailable';
        return send({error:reason,attemptCounted:true},reason==='input_limit'||reason==='invalid_output'?422:502);
      }
      // Do not deliver a result without confirmed settlement. An uncertain reservation
      // stays reserved for manual reconciliation; it must never unlock extra usage.
      if(mode==='subscription'&&!await dep.settle!(userId,data.requestId as string,true))return send({error:'settlement_unavailable'},503);
      return send({available:true,mode,model:MODEL,...result,reviewRequired:true});
    }catch(err){return send({error:err instanceof Error&&err.message==='bad_request'?'bad_request':'unavailable'},err instanceof Error&&err.message==='bad_request'?400:503);}
  };
}
