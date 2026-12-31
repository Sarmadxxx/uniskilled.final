import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandler, EXPECTED, SAMPLE, LIMITS, validate} from '../../supabase/functions/ai-syllabus-pilot/pilot.ts';

const env = (k: string) => ({SUPABASE_SERVICE_ROLE_KEY:'fake-service-role',SUPABASE_SECRET_KEYS:JSON.stringify({default:'fake-modern-secret'}),GEMINI_API_KEY:'fake-gemini-key'} as Record<string,string>)[k];
const req = (body:unknown, auth='fake-service-role', apiKey?:string) => new Request('https://example.test/functions/v1/ai-syllabus-pilot',{method:'POST',headers:{authorization:'Bearer '+auth,...(apiKey?{apikey:apiKey}:{})},body:JSON.stringify(body)});
function fake(options:{count?:number,status?:number,result?:unknown,finish?:string}={}) {
  const calls:{url:string,body:any,headers:Headers}[]=[];
  const fetcher = (async (input:RequestInfo|URL,init?:RequestInit)=>{
    const url=String(input); calls.push({url,body:JSON.parse(String(init?.body)),headers:new Headers(init?.headers)});
    if(url.endsWith(':countTokens')) return Response.json({totalTokens:options.count??500});
    if(options.status) return Response.json({error:'do not expose this provider response'}, {status:options.status});
    return Response.json({candidates:[{finishReason:options.finish??'STOP',content:{parts:[{text:JSON.stringify(options.result??EXPECTED)}]}}],usageMetadata:{promptTokenCount:500,candidatesTokenCount:200,thoughtsTokenCount:10}});
  }) as typeof fetch;
  return {calls,handler:createHandler(env,fetcher)};
}
test('no student JWT, public key, or forged role can use the pilot',async()=>{
  const {handler,calls}=fake();
  for(const key of ['student-jwt','anon-key','sb_publishable_fake','fake-gemini-key','']) {
    assert.equal((await handler(req({action:'test'},key))).status,403);
  }
  assert.equal(calls.length,0);
});
test('service key status reports only configuration, modern secret works on apikey',async()=>{
  const {handler,calls}=fake();
  const res=await handler(req({action:'status'},'not-a-jwt','fake-modern-secret'));
  assert.equal(res.status,200); const json=await res.json();
  assert.equal(json.configured,true);assert.ok(!JSON.stringify(json).includes('fake-gemini-key'));
  assert.equal(calls.length,0);
});
test('arbitrary data is rejected and missing secret fails closed',async()=>{
  const {handler,calls}=fake();
  assert.equal((await handler(req({action:'test',text:'student document'}))).status,400);
  const missing=createHandler(k=>k==='GEMINI_API_KEY'?undefined:env(k),async()=>{throw new Error('not called')});
  assert.equal((await missing(req({action:'test'}))).status,503);
  assert.equal(calls.length,0);
});
test('successful fixed sample generation uses token checks, no retries and reported usage',async()=>{
  const {handler,calls}=fake();
  const res=await handler(req({action:'test'}));
  const result=await res.json();
  assert.equal(res.status,200);assert.equal(result.passed,true);assert.equal(result.connected,true);
  assert.equal(calls.length,2);
  assert.equal(calls[1].body.contents[0].parts[0].text,SAMPLE);
  assert.equal(calls[1].body.generationConfig.maxOutputTokens,LIMITS.output);
  assert.equal(calls[1].headers.get('x-goog-api-key'),'fake-gemini-key');
  assert.ok(!JSON.stringify(result).includes('fake-gemini-key'));
});
test('preflight cap stops generation; quota failure returns sanitized status with no retry',async()=>{
  const limited=fake({count:LIMITS.input+1});
  assert.equal((await limited.handler(req({action:'test'}))).status,422);assert.equal(limited.calls.length,1);
  const quota=fake({status:429});const res=await quota.handler(req({action:'test'}));const r=await res.json();
  assert.equal(res.status,502);assert.equal(r.providerStatus,429);assert.equal(quota.calls.length,2);
  assert.ok(!JSON.stringify(r).includes('do not expose'));
});
test('schema and factual comparison detect invalid or invented dates',async()=>{
  const wrong=structuredClone(EXPECTED);wrong.dates[0].date='2027-02-30';
  assert.throws(()=>validate(wrong));
  wrong.dates[0].date='2027-03-02';
  const {handler}=fake({result:wrong});const r=await (await handler(req({action:'test'}))).json();
  assert.equal(r.passed,false);assert.equal(r.checks.dates,false);
});

test('provider schema avoids complex array bounds while local validation retains them',async()=>{
  const {handler,calls}=fake();
  assert.equal((await handler(req({action:'test'}))).status,200);
  const config=calls[1].body.generationConfig;
  assert.equal(config.candidateCount,1);
  assert.equal(config.maxOutputTokens,LIMITS.output);
  assert.equal(JSON.stringify(config.responseJsonSchema).includes('"maxItems"'),false);
  assert.match(JSON.stringify(config.responseJsonSchema),/percentage points/);
  assert.match(calls[1].body.systemInstruction.parts[0].text,/starts MUST be null/);
  const excessiveWeeks={...EXPECTED,weeks:Array.from({length:41},(_,i)=>({n:i+1,title:'Topic',date:null}))};
  const excessiveDates={...EXPECTED,dates:Array.from({length:61},()=>EXPECTED.dates[0])};
  assert.throws(()=>validate(excessiveWeeks));
  assert.throws(()=>validate(excessiveDates));
});
