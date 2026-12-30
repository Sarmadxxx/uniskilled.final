import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pilot, validate, samples, LIMITS, compare, MODEL, baseline } from '../../scripts/ai-syllabus-pilot.mjs';

const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
function mock(overrides={}) {
  const calls=[];
  const fetcher=async (url,req)=>{
    calls.push({url,req,body:JSON.parse(req.body)});
    if (url.endsWith(':countTokens')) return response({totalTokens:overrides.count??680});
    if (overrides.status) return response({},overrides.status);
    return response({candidates:[{finishReason:overrides.finish??'STOP',content:{parts:[{text:JSON.stringify(overrides.result??samples.english.expected)}]}}],usageMetadata:{promptTokenCount:680,candidatesTokenCount:240,thoughtsTokenCount:10}});
  };
  return {calls,fetcher};
}
test('offline parser and fixture comparison do not make a Gemini request',()=>{
  assert.equal(Array.isArray(baseline(samples.arabic).weeks),true);
  assert.deepEqual(compare(samples.english.expected,samples.english.expected),{semester:true,starts:true,weeks:true,dates:true});
});
test('fictional syllabus request is counted, bounded, authenticated in header, and evaluated',async()=>{
  const {calls,fetcher}=mock();
  const r=await pilot('english','fake-test-key',fetcher);
  assert.equal(calls.length,2);
  assert.equal(r.model,MODEL);
  assert.equal(calls[0].body.generateContentRequest.model,'models/'+MODEL);
  assert.equal(calls[1].body.generationConfig.maxOutputTokens,LIMITS.outputTokens);
  assert.equal(calls[1].req.headers['x-goog-api-key'],'fake-test-key');
  assert.ok(!calls[1].url.includes('fake-test-key'));
  assert.equal(calls[1].body.contents[0].parts[0].text,samples.english.text);
  assert.ok(Object.values(r.checks).every(Boolean));
  assert.equal(r.estimatedPaidUsd,.000829);
});
test('over-limit input never generates',async()=>{
  const {calls,fetcher}=mock({count:LIMITS.inputTokens+1});
  await assert.rejects(pilot('english','fake',fetcher),/token limit/);
  assert.equal(calls.length,1);
});
test('quota exhaustion stops without retry',async()=>{
  const {calls,fetcher}=mock({status:429});
  await assert.rejects(pilot('english','fake',fetcher),/429/);
  assert.equal(calls.length,2);
});
test('truncated, malformed, impossible dates and unknown fields are rejected',async()=>{
  const invalid=structuredClone(samples.english.expected);
  invalid.dates[0].date='2027-02-30';
  assert.throws(()=>validate(invalid),/Invalid/);
  assert.throws(()=>validate({...samples.english.expected,extra:true}),/Invalid/);
  const {fetcher}=mock({finish:'MAX_TOKENS'});
  await assert.rejects(pilot('english','fake',fetcher),/incomplete/);
});
test('fabricated but valid date is caught by fixture comparison',async()=>{
  const result=structuredClone(samples.english.expected);
  result.dates[0].date='2027-03-02';
  const {fetcher}=mock({result});
  const r=await pilot('english','fake',fetcher);
  assert.equal(r.checks.dates,false);
});
test('no arbitrary documents or missing keys are accepted',async()=>{
  const {calls,fetcher}=mock();
  await assert.rejects(pilot('my transcript','fake',fetcher),/fictional sample/);
  await assert.rejects(pilot('english','',fetcher),/missing/);
  assert.equal(calls.length,0);
});
