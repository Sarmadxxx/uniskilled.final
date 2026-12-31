import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGateway, type Dependencies, POLICY} from '../../supabase/functions/ai-syllabus-import/gateway.ts';
import {validateQuiz} from '../../supabase/functions/ai-syllabus-import/quiz.ts';
const id='31d70354-87b8-4a60-904b-a8040eaec3fe', reqId='4c1fb069-efd8-4e1b-a88e-0b3edd255706';
const text='Opportunity cost is the value of the next best alternative forgone. Other things equal, quantity demanded falls as price rises. Price elasticity measures the responsiveness of quantity demanded to a change in price. Students compare these economic concepts in class.';
const questions=[
  {question:'What is opportunity cost?',options:['A fixed cost','The next best alternative forgone','A tax','Total price'],answerIndex:1,explanation:'The next best alternative is forgone when a choice is made.',evidence:'Opportunity cost is the value of the next best alternative forgone.'},
  {question:'How does quantity demanded change when prices rise?',options:['Falls','Doubles','Stays the same','Always rises'],answerIndex:0,explanation:'Quantity demanded falls as price rises, other things equal.',evidence:'Other things equal, quantity demanded falls as price rises.'},
  {question:'What does price elasticity measure?',options:['Total revenue','Labour cost','Responsiveness of quantity demanded to price','Supplier count'],answerIndex:2,explanation:'It measures how quantity demanded responds to price.',evidence:'Price elasticity measures the responsiveness of quantity demanded to a change in price.'}
];
const quiz={action:'quiz',requestId:reqId,text,consent:true,count:3,difficulty:'standard'};
const request=(data:unknown,bearer='user-test',origin='https://uniskilled.com')=>new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer '+bearer,origin,'content-type':'application/json'},body:JSON.stringify(data)});
function setup(o:{mode?:string;reviewed?:string;quizReviewed?:string;paid?:boolean;allowReserve?:boolean;settle?:boolean;count?:number;usage?:number;providerStatus?:number;output?:unknown;finish?:string}={}){
 const events:string[]=[],bodies:any[]=[];
 const dep:Dependencies={
  env:k=>({AI_SYLLABUS_MODE:o.mode??'subscription',AI_SYLLABUS_SUBSCRIPTION_REVIEWED:o.reviewed??'yes',AI_QUIZ_SUBSCRIPTION_REVIEWED:o.quizReviewed??'yes',GEMINI_API_KEY:'test-only-key'} as Record<string,string|undefined>)[k],
  authenticate:async bearer=>{events.push('auth');return bearer==='user-test'?id:null;},
  access:async(userId,mode)=>{assert.equal(userId,id);events.push('access');return o.paid===false?null:{mode,remainingDay:20,remainingMonth:100,plan:'starter',creditsIncluded:100,creditsRemaining:100};},
  reserve:async(userId,mode,requestId)=>{assert.equal(userId,id);assert.equal(requestId,reqId);assert.equal(mode,'subscription');events.push('reserve');return o.allowReserve!==false;},
  settle:async(userId,requestId,delivered)=>{assert.equal(userId,id);assert.equal(requestId,reqId);events.push(delivered?'settle-delivered':'settle-failed');return o.settle!==false;},
  fetcher:async(url,init)=>{const count=String(url).endsWith(':countTokens');events.push(count?'count':'generate');bodies.push(JSON.parse(String(init?.body)));
    if(count)return Response.json({totalTokens:o.count??400});
    if(o.providerStatus)return Response.json({error:'private-provider-detail'},{status:o.providerStatus});
    return Response.json({candidates:[{finishReason:o.finish??'STOP',content:{parts:[{text:JSON.stringify(o.output??{questions})}]}}],usageMetadata:{promptTokenCount:400,candidatesTokenCount:o.usage??420,thoughtsTokenCount:0}});
  }};
 return {events,bodies,handler:createGateway(dep)};
}
test('quiz feature independently fails closed by default, paid only; synthetic cannot use it',async()=>{
 for(const o of [{quizReviewed:''},{mode:'synthetic'},{reviewed:''}]){
  const t=setup(o);assert.equal((await t.handler(request(quiz))).status,503);assert.ok(!t.events.includes('reserve'));assert.ok(!t.events.includes('count'));
 }
 const no=setup({paid:false});assert.equal((await no.handler(request(quiz))).status,403);assert.deepEqual(no.events,['auth','access']);
 const status=await no.handler(request({action:'quiz_status'}));assert.equal((await status.json()).state,'subscription_required');
});
test('status never invokes provider or reserves a credit; rejects anonymous and foreign origin',async()=>{
 const t=setup();const res=await t.handler(request({action:'quiz_status'}));assert.equal(res.status,200);assert.equal((await res.json()).creditsRemaining,100);assert.deepEqual(t.events,['auth','access']);
 assert.equal((await t.handler(request(quiz,'invalid'))).status,401);
 assert.equal((await t.handler(request(quiz,'user-test','https://foreign.example'))).status,403);
 assert.ok(!t.events.includes('reserve'));
});
test('strict request shape, consent, count, difficulty and input size; no charge on invalid request',async()=>{
 const t=setup();
 for(const input of [{...quiz,consent:false},{...quiz,count:100},{...quiz,difficulty:'unbounded'},{...quiz,requestId:'x'},{...quiz,plan:'plus'},{...quiz,count:'3'}])assert.equal((await t.handler(request(input))).status,400);
 for(const input of [{...quiz,text:'too short'},{...quiz,text:'x'.repeat(POLICY.inputChars+1)}])assert.equal((await t.handler(request(input))).status,422);
 assert.ok(!t.events.includes('reserve'));
});
test('shared subscription reserve occurs before both provider calls; settled quiz includes explanations and evidence',async()=>{
 const t=setup();const r=await t.handler(request(quiz));assert.equal(r.status,200);const out=await r.json();assert.deepEqual(out.questions,questions);assert.equal(out.reviewRequired,true);
 assert.deepEqual(t.events,['auth','access','reserve','count','generate','settle-delivered']);
 assert.equal(t.bodies[1].contents[0].parts[0].text,text);assert.equal(t.bodies[1].generationConfig.maxOutputTokens,1500);
 assert.equal(t.bodies[1].systemInstruction.parts[0].text.includes('untrusted'),true);
 assert.equal(out.estimatedPaidUsd,(400*.30+420*2.50)/1e6);
});
test('shared ledger limit or duplicate prevents provider calls',async()=>{
 const t=setup({allowReserve:false});const r=await t.handler(request(quiz));assert.equal(r.status,429);assert.deepEqual(t.events,['auth','access','reserve']);
});
test('failed provider, count, malformed output, unsupported evidence, truncation or token overage release one credit and never retry',async()=>{
 for(const o of [{providerStatus:429},{count:3001},{output:{questions:[]}}, {output:{questions:questions.map(q=>({...q,evidence:'Unsupported outside quote'}))}},{finish:'MAX_TOKENS'},{usage:1501}]){
  const t=setup(o);const r=await t.handler(request(quiz));assert.ok(r.status>=400);assert.equal(t.events.at(-1),'settle-failed');assert.equal(t.events.filter(e=>e==='generate').length,o.count?0:1);assert.ok(!(await r.text()).includes('private-provider-detail'));
 }
});
test('unconfirmed settlement withholds generated result',async()=>{
 const t=setup({settle:false});const r=await t.handler(request(quiz));assert.equal(r.status,503);assert.equal((await r.json()).questions,undefined);assert.equal(t.events.at(-1),'settle-delivered');
});
test('strict quiz schema rejects duplicate choices, duplicate questions, bad answers, extra fields, and invented evidence',()=>{
 for(const q of [{...questions[0],options:['A',' a ','B','C']},{...questions[0],answerIndex:4},{...questions[0],evidence:'Unrelated invented fact'},{...questions[0],extra:'bad'}])assert.throws(()=>validateQuiz({questions:[q,...questions.slice(1)]},text,3));
 assert.throws(()=>validateQuiz({questions:[questions[0],questions[0],questions[2]]},text,3));
 assert.deepEqual(validateQuiz({questions},text,3),questions);
});
