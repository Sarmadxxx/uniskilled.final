import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGateway, POLICY, type Dependencies} from '../../supabase/functions/ai-syllabus-import/gateway.ts';
import {SAMPLE} from '../../supabase/functions/ai-syllabus-import/extractor.ts';
const id='31d70354-87b8-4a60-904b-a8040eaec3fe';
const reqId='4c1fb069-efd8-4e1b-a88e-0b3edd255706';
const expected={semester:'Spring 2027',starts:null,weeks:[{n:1,title:'Algorithms',date:'2027-02-01'},{n:2,title:'Data structures',date:'2027-02-08'},{n:3,title:'Recursion',date:'2027-02-15'}],dates:[{title:'Midterm exam',date:'2027-03-01',kind:'exam',weight:30},{title:'Project',date:'2027-03-15',kind:'assignment',weight:40}]};
function setup(options:{mode?:string;reviewed?:string;allow?:boolean;quota?:boolean;count?:number;usage?:number;status?:number;key?:string;auth?:boolean;dbFailure?:boolean}={}){
  const events:string[]=[],providerBodies:any[]=[];
  const dep:Dependencies={
    env:k=>({AI_SYLLABUS_MODE:options.mode,AI_SYLLABUS_SUBSCRIPTION_REVIEWED:options.reviewed,GEMINI_API_KEY:options.key??'test-only-key'} as Record<string,string|undefined>)[k],
    authenticate:async bearer=>{events.push('auth');return options.auth===false||bearer!=='user-test'?null:id;},
    access:async(userId,mode)=>{assert.equal(userId,id);events.push('access');if(options.dbFailure)throw Error('db');return options.allow===false?null:{mode,remainingDay:3,remainingMonth:20};},
    reserve:async(userId,mode,requestId)=>{assert.equal(userId,id);assert.equal(requestId,reqId);assert.ok(mode);events.push('reserve');return options.quota!==false;},
    settle:async(userId,requestId,delivered)=>{assert.equal(userId,id);assert.equal(requestId,reqId);events.push(delivered?'settle-delivered':'settle-failed');return true;},
    fetcher:async(url,init)=>{events.push(String(url).endsWith(':countTokens')?'count':'generate');providerBodies.push(JSON.parse(String(init?.body)));
      if(String(url).endsWith(':countTokens'))return Response.json({totalTokens:options.count??310});
      if(options.status)return Response.json({error:'raw provider details'}, {status:options.status});
      return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(expected)}]}}],usageMetadata:{promptTokenCount:options.usage??310,candidatesTokenCount:256,thoughtsTokenCount:0}});
    }
  };
  return {events,bodies:providerBodies,handler:createGateway(dep)};
}
const request=(data:unknown,bearer='user-test',origin='https://uniskilled.com')=>new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer '+bearer,origin,'content-type':'application/json'},body:JSON.stringify(data)});
const sample={action:'sample',requestId:reqId};
test('off by default and paid private requires explicit compliance review',async()=>{
  for(const options of [{},{mode:'paid_private',reviewed:'yes'},{mode:'subscription'},{mode:'synthetic',key:''}]){
    const t=setup(options);assert.equal((await t.handler(request(sample))).status,503);assert.deepEqual(t.events,[]);
  }
});
test('anonymous, invalid JWT and uninvited users cannot call the provider',async()=>{
  const t=setup({mode:'synthetic'});assert.equal((await t.handler(request(sample,'fake'))).status,401);assert.deepEqual(t.events,['auth']);
  const no=setup({mode:'synthetic',allow:false});assert.equal((await no.handler(request(sample))).status,403);assert.deepEqual(no.events,['auth','access']);
});
test('origin allowlist and status do not reserve or invoke Gemini',async()=>{
  const t=setup({mode:'synthetic'});assert.equal((await t.handler(request(sample,'user-test','https://bad.example'))).status,403);assert.deepEqual(t.events,[]);
  const res=await t.handler(request({action:'status'}));const r=await res.json();assert.equal(r.available,true);assert.equal(r.mode,'synthetic');assert.deepEqual(t.events,['auth','access']);assert.equal(r.policy.globalMonth,100);
});
test('synthetic mode refuses arbitrary student text, and uses only fictional fixture',async()=>{
  const t=setup({mode:'synthetic'});
  assert.equal((await t.handler(request({...sample,text:'private transcript'}))).status,400);
  assert.equal((await t.handler(request({action:'extract',requestId:reqId,text:'a'.repeat(50),consent:true}))).status,400);
  const r=await t.handler(request(sample)); const out=await r.json();assert.equal(r.status,200);assert.equal(out.reviewRequired,true);assert.equal(out.estimatedPaidUsd,.000733);
  assert.deepEqual(t.events.slice(-5),['auth','access','reserve','count','generate']);assert.equal(t.bodies[1].contents[0].parts[0].text,SAMPLE);
});
test('quota denial and unavailable quota database fail closed before provider calls',async()=>{
  const t=setup({mode:'synthetic',quota:false});assert.equal((await t.handler(request(sample))).status,429);assert.deepEqual(t.events,['auth','access','reserve']);
  const d=setup({mode:'synthetic',dbFailure:true});assert.equal((await d.handler(request(sample))).status,503);assert.deepEqual(d.events,['auth','access']);
});
test('paid subscription input requires consent, uuid and bounded text; no synthetic shortcut',async()=>{
  const t=setup({mode:'subscription',reviewed:'yes'});
  const input={action:'extract',requestId:reqId,text:'Week 1: Introduction to computing on 2027-02-01',consent:true};
  assert.equal((await t.handler(request({...input,consent:false}))).status,400);
  assert.equal((await t.handler(request({...input,requestId:'bad'}))).status,400);
  assert.equal((await t.handler(request({...input,text:'x'.repeat(POLICY.inputChars+1)}))).status,422);
  assert.equal((await t.handler(request(sample))).status,400);
  assert.equal((await t.handler(request(input))).status,200);
  assert.equal(t.bodies[1].contents[0].parts[0].text,input.text);
});
test('provider preflight and output limits; no retry or leaked provider error',async()=>{
  const t=setup({mode:'synthetic',count:POLICY.inputTokens+1});assert.equal((await t.handler(request(sample))).status,422);assert.deepEqual(t.events,['auth','access','reserve','count']);
  const p=setup({mode:'synthetic',status:429});const res=await p.handler(request(sample));assert.equal(res.status,502);assert.ok(!(await res.text()).includes('raw provider details'));assert.deepEqual(p.events,['auth','access','reserve','count','generate']);
  const over=setup({mode:'synthetic',usage:3001});assert.equal((await over.handler(request(sample))).status,502);
});
test('budget math matches pinned standard pricing',()=>{
  assert.equal((POLICY.inputTokens*.30+POLICY.outputTokens*2.50)/1e6,POLICY.estimatedMaxUsd);
  assert.equal(Math.round(POLICY.globalMonth*POLICY.estimatedMaxUsd*100),47);
});

test('unpaid subscription status shows plans but extract cannot reserve or generate',async()=>{
 const t=setup({mode:'subscription',reviewed:'yes',allow:false}); const r=await t.handler(request({action:'status'}));
 assert.equal(r.status,200);const status=await r.json();assert.equal(status.state,'subscription_required');assert.equal(status.plans.starter.credits,100);assert.equal(status.plans.plus.priceCents,1000);
 const extract={action:'extract',requestId:reqId,text:'Week 1: Introduction to computing on 2027-02-01',consent:true};
 assert.equal((await t.handler(request(extract))).status,403);assert.deepEqual(t.events,['auth','access','auth','access']);
});
test('successful subscription generation settles exactly once; failed generation releases only student credit',async()=>{
 const input={action:'extract',requestId:reqId,text:'Week 1: Introduction to computing on 2027-02-01',consent:true};
 const t=setup({mode:'subscription',reviewed:'yes'});assert.equal((await t.handler(request(input))).status,200);assert.deepEqual(t.events,['auth','access','reserve','count','generate','settle-delivered']);
 const fail=setup({mode:'subscription',reviewed:'yes',status:429});assert.equal((await fail.handler(request(input))).status,502);assert.deepEqual(fail.events,['auth','access','reserve','count','generate','settle-failed']);
});
