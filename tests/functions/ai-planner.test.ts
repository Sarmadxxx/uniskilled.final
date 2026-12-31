import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGateway,type Dependencies,validSourceText} from '../../supabase/functions/ai-syllabus-import/gateway.ts';
import {validatePlan,validAvailability} from '../../supabase/functions/ai-syllabus-import/planner.ts';
const id='31d70354-87b8-4a60-904b-a8040eaec3fe',requestId='4c1fb069-efd8-4e1b-a88e-0b3edd255706';
const available=[60,0,30,30,60,15,0],text='Course: ECON 101. Review elasticity for the upcoming exam, and practice questions.';
const tasks=[{day:0,title:'Review elasticity concepts',minutes:30,reason:'Refresh key course concepts.'},{day:2,title:'Practice exam questions',minutes:30,reason:'Apply the lecture examples.'}];
const input={action:'plan',requestId,consent:true,text,available};
const req=(data:unknown,contentType='application/json',bearer='student')=>new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer '+bearer,origin:'https://uniskilled.com','content-type':contentType},body:JSON.stringify(data)});
function setup(o:{review?:string;paid?:boolean;quota?:boolean;mode?:string;output?:unknown;count?:number;usage?:number;settle?:boolean}={}){
 const events:string[]=[],bodies:any[]=[];
 const dep:Dependencies={
  env:k=>({AI_SYLLABUS_MODE:o.mode??'subscription',AI_SYLLABUS_SUBSCRIPTION_REVIEWED:'yes',AI_PLANNER_SUBSCRIPTION_REVIEWED:o.review??'yes',GEMINI_API_KEY:'test-key'} as Record<string,string|undefined>)[k],
  authenticate:async bearer=>{events.push('auth');return bearer==='student'?id:null;},
  access:async(userId,mode)=>{assert.equal(userId,id);events.push('access');return o.paid===false?null:{mode,plan:'starter',remainingDay:20,remainingMonth:100,creditsIncluded:100,creditsRemaining:100};},
  reserve:async(userId,mode,rid)=>{assert.equal(userId,id);assert.equal(mode,'subscription');assert.equal(rid,requestId);events.push('reserve');return o.quota!==false;},
  settle:async(userId,rid,ok)=>{assert.equal(userId,id);assert.equal(rid,requestId);events.push(ok?'settled':'released');return o.settle!==false;},
  fetcher:async(url,init)=>{const count=String(url).endsWith('countTokens');events.push(count?'count':'generate');bodies.push(JSON.parse(String(init?.body)));
    return count?Response.json({totalTokens:o.count??400}):Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(o.output??{tasks})}]}}],usageMetadata:{promptTokenCount:400,candidatesTokenCount:o.usage??300,thoughtsTokenCount:0}});
  }};
 return {events,bodies,handler:createGateway(dep)};
}
test('planner is separately disabled, requires paid subscription and cannot use synthetic mode',async()=>{
 for(const o of [{review:''},{mode:'synthetic'}]){
  const t=setup(o);assert.equal((await t.handler(req(input))).status,503);assert.ok(!t.events.includes('reserve'));
 }
 const p=setup({paid:false});assert.equal((await p.handler(req(input))).status,403);assert.equal((await (await p.handler(req({action:'plan_status'}))).json()).state,'subscription_required');
 assert.ok(!p.events.includes('reserve'));
});
test('status only reads entitlement; invalid consent, shape, available minutes, and raw binary rejected before reservation',async()=>{
 const t=setup();const r=await t.handler(req({action:'plan_status'}));assert.equal(r.status,200);assert.deepEqual(t.events,['auth','access']);
 for(const v of [{...input,consent:false},{...input,available:[60]},{...input,available:[0,0,0,0,0,0,0]},{...input,available:[999,0,0,0,0,0,0]},{...input,available:[61,0,0,0,0,0,0]},{...input,userId:id}])assert.equal((await t.handler(req(v))).status,400);
 assert.equal((await t.handler(req(input,'application/pdf'))).status,400);
 for(const v of ['%PDF-'+ 'x'.repeat(200),'JVBERi0'+'x'.repeat(200),'data:application/pdf;base64,'+'x'.repeat(200),'Lecture notes with \u0000binary data'])assert.equal((await t.handler(req({...input,text:v}))).status,422);
 assert.equal((await t.handler(req({...input,text:'x'.repeat(6001)}))).status,422);
 const raw=new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer student','content-type':'application/json'},body:new Uint8Array([255,255])});
 assert.equal((await t.handler(raw)).status,400);
 assert.equal((await t.handler(req({...input,text:'a'.repeat(53000)}))).status,400);
 assert.ok(!t.events.includes('reserve'));
});
test('successful paid draft reserves a shared credit, uses bounded text and structured output, does not create events',async()=>{
 const t=setup();const r=await t.handler(req(input));assert.equal(r.status,200);const d=await r.json();assert.deepEqual(d.tasks,tasks);assert.equal(d.reviewRequired,true);assert.deepEqual(t.events,['auth','access','reserve','count','generate','settled']);
 assert.equal(t.bodies[1].contents[0].parts[0].text,text);assert.equal(t.bodies[1].generationConfig.maxOutputTokens,1500);assert.ok(t.bodies[1].systemInstruction.parts[0].text.includes('untrusted'));
 assert.equal(t.bodies[1].tools,undefined);
});
test('quota denial prevents model calls; invalid budgets/extra fields/usage release credit; unconfirmed settlement withholds result',async()=>{
 const no=setup({quota:false});assert.equal((await no.handler(req(input))).status,429);assert.deepEqual(no.events,['auth','access','reserve']);
 for(const o of [{output:{tasks:[{...tasks[0],day:1}]}},{output:{tasks:[{...tasks[0],minutes:90}]}},{output:{tasks:[{...tasks[0],tool:'delete_everything'}]}},{count:3001},{usage:1501}]){
  const t=setup(o);assert.ok((await t.handler(req(input))).status>=400);assert.equal(t.events.at(-1),'released');assert.ok(t.events.filter(e=>e==='generate').length<=1);
 }
 const t=setup({settle:false});const r=await t.handler(req(input));assert.equal(r.status,503);assert.equal((await r.json()).tasks,undefined);
});
test('deterministic plan validation rejects overlaps in daily budget, duplicate tasks and prohibited fields',()=>{
 assert.deepEqual(validatePlan({tasks},available),tasks);assert.equal(validAvailability(available),true);
 for(const invalid of [{tasks:[tasks[0],tasks[0]]},{tasks:[tasks[0],{...tasks[0],title:'More reading',minutes:45}]},{tasks:[{...tasks[0],day:7}]},{tasks:[{...tasks[0],url:'https://example.com'}]},{tasks:[{...tasks[0],reason:'bad\nline'}]},{tasks:[]}])assert.throws(()=>validatePlan(invalid,available));
 assert.equal(validSourceText('Normal university notes',20,6000),true);
 assert.equal(validSourceText('%PDF-'+ 'x'.repeat(100),20,6000),false);
});
