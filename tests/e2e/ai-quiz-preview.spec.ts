import { test, expect, type Page } from '@playwright/test';
const lecture='Opportunity cost is the value of the next best alternative forgone. Other things equal, quantity demanded falls as price rises. Price elasticity measures the responsiveness of quantity demanded to a change in price. Students compare these economic concepts in class.';
const qs=[
  {question:'What is opportunity cost?',options:['A fixed cost','The next best alternative forgone','A tax','Total price'],answerIndex:1,explanation:'The next best alternative is forgone when a choice is made.',evidence:'Opportunity cost is the value of the next best alternative forgone.'},
  {question:'How does demand change when prices rise?',options:['Falls','Doubles','Stays the same','Always rises'],answerIndex:0,explanation:'Quantity demanded falls as price rises, other things equal.',evidence:'Other things equal, quantity demanded falls as price rises.'},
  {question:'What does price elasticity measure?',options:['Revenue','Labour cost','Responsiveness of quantity demanded to price','Suppliers'],answerIndex:2,explanation:'It measures how quantity demanded responds to price.',evidence:'Price elasticity measures the responsiveness of quantity demanded to a change in price.'}
];
const scenario=(mode:string)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/studyhq-ai-quiz.css"></head><body><main id="root"></main><section id="free">Regular Quiz me stays available.</section><script src="/studyhq-reader.js"></script><script src="/studyhq-ai-safe-file.js"></script><script src="/studyhq-ai-quiz.js"></script><script>
const mode=${JSON.stringify(mode)}, questions=${JSON.stringify(qs)};window.__calls=[];let balance=mode==='limit'?0:100;
window._sb={functions:{invoke:async(name,{body})=>{window.__calls.push({name,body});if(body.action==='quiz_status'){
 if(mode==='denied')return {error:new Error('disabled')};if(mode==='unpaid')return {data:{available:false,mode:'subscription',state:'subscription_required'}};
 return {data:{available:true,mode:'subscription',remainingDay:20,remainingMonth:balance,plan:'starter',creditsIncluded:100,creditsRemaining:balance}};}
 if(mode==='failed')return {error:new Error('provider failed')};balance--;return {data:{available:true,mode:'subscription',reviewRequired:true,questions}};
}}};document.querySelector('#root').innerHTML=StudyAIQuiz.entry({demo:mode==='demo'});
</script></body></html>`;
const calls=(p:Page)=>p.evaluate(()=>(window as any).__calls);
async function open(page:Page,mode:string,preview=true){
 await page.route('**/__ai-quiz-fixture.html*',route=>route.fulfill({contentType:'text/html',body:scenario(mode)}));
 await page.goto('/__ai-quiz-fixture.html'+(preview?'?aiPreview=1':''));
 if(preview)await page.getByRole('button',{name:'Open AI Quiz Me'}).click();
}
test('normal Quiz me does not show entry or contact AI',async({page})=>{
 await open(page,'paid',false);await expect(page.getByRole('button',{name:'Open AI Quiz Me'})).toHaveCount(0);await expect(page.locator('#free')).toBeVisible();expect(await calls(page)).toEqual([]);
});
test('private recorded sample has no model or payment request',async({page})=>{
 await open(page,'demo');await page.getByRole('button',{name:'View sample quiz'}).click();
 await expect(page.getByRole('heading',{name:'What is opportunity cost?'})).toBeVisible();expect(await calls(page)).toEqual([]);
});
test('unpaid, disabled and exhausted accounts cannot generate',async({page})=>{
 for(const mode of ['unpaid','denied','limit']){
  await open(page,mode);await expect.poll(async()=> (await calls(page)).length).toBe(1);
  await expect(page.getByRole('button',{name:/Generate quiz/})).toHaveCount(0);
  await expect(page.getByRole('dialog')).toBeVisible();
  expect((await calls(page))[0].body.action).toBe('quiz_status');
  await page.getByRole('button',{name:'Close AI Quiz Me'}).click();
 }
});
test('local upload, explicit consent, one paid generation, explanations, score and free local replay',async({page})=>{
 await open(page,'paid');const generate=page.getByRole('button',{name:/Generate quiz/});
 await expect(generate).toBeDisabled();
 await page.locator('#aiqFile').setInputFiles({name:'lecture.txt',mimeType:'text/plain',buffer:Buffer.from(lecture)});
 await expect(page.locator('#aiqSource')).toHaveValue(lecture);expect((await calls(page)).length).toBe(1);
 await page.locator('#aiqCount').selectOption('3');await page.locator('#aiqDifficulty').selectOption('challenging');
 await page.locator('#aiqConsent').check();await expect(generate).toBeEnabled();
 // Editing source invalidates previously granted consent.
 await page.locator('#aiqSource').fill(lecture+' New note.');await expect(generate).toBeDisabled();
 await page.locator('#aiqConsent').check();await generate.click();
 await expect(page.getByText('99 of 100 credits remaining',{exact:false})).toBeVisible();
 await page.getByRole('button',{name:'A fixed cost',exact:true}).click();
 await expect(page.getByText('Not quite',{exact:true})).toBeVisible();await expect(page.getByText(qs[0].explanation)).toBeVisible();
 await expect(page.getByText(qs[0].evidence)).toBeVisible();await page.getByRole('button',{name:'Next question'}).click();
 await page.getByRole('button',{name:'Falls',exact:true}).click();await page.getByRole('button',{name:'Next question'}).click();
 await page.getByRole('button',{name:'Responsiveness of quantity demanded to price',exact:true}).click();await page.getByRole('button',{name:'View result'}).click();
 await expect(page.getByRole('heading',{name:'2 / 3 correct'})).toBeVisible();
 const sent=await calls(page);expect(sent.map((c:any)=>c.body.action)).toEqual(['quiz_status','quiz','quiz_status']);
 expect(sent[1].body).toMatchObject({text:lecture+' New note.',count:3,difficulty:'challenging',consent:true});
 await page.getByRole('button',{name:'Review this quiz again (no extra credit)'}).click();await expect(page.getByRole('heading',{name:'What is opportunity cost?'})).toBeVisible();expect((await calls(page)).length).toBe(3);
 await page.getByRole('button',{name:'Close AI Quiz Me'}).click();await expect(page.locator('.aiq-dialog')).toHaveCount(0);
});
test('failure disables immediate retry and retains editable source',async({page})=>{
 await open(page,'failed');await page.locator('#aiqSource').fill(lecture);await page.locator('#aiqConsent').check();
 const b=page.getByRole('button',{name:/Generate quiz/});await b.click();
 await expect(page.getByText('The quiz could not finish.',{exact:false})).toBeVisible();
 await expect(b).toBeDisabled();await expect(page.locator('#aiqSource')).toHaveValue(lecture);
 expect((await calls(page)).map((c:any)=>c.body.action)).toEqual(['quiz_status','quiz']);
});
test('dialog fits both themes and viewport',async({page})=>{
 await open(page,'paid');
 await expect(page.locator('#aiqSource')).toBeVisible();
 for(const theme of ['light','dark']){
  await page.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);
  const box=await page.getByRole('dialog').boundingBox();expect(box).not.toBeNull();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(page.viewportSize()!.width+1);
 }
});
test('actual Study Campus demo shows private AI alongside existing Quiz me only with preview flag',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('us_analytics_consent','no'));
 await page.goto('/studyhq.html?demo=1&design=campus&aiPreview=1#/learn');
 await expect(page.getByRole('button',{name:'Open AI Quiz Me'})).toBeVisible({timeout:20000});
 await expect(page.locator('#sqRoot')).toBeVisible();
 await page.goto('/studyhq.html?demo=1&design=campus#/learn');
 await expect(page.locator('#sqRoot')).toBeVisible({timeout:20000});
 await expect(page.getByRole('button',{name:'Open AI Quiz Me'})).toHaveCount(0);
});

test('malicious or disguised PDF is refused before AI consent and generation',async({page})=>{
 await open(page,'paid');
 await page.locator('#aiqFile').setInputFiles({name:'lecture.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /OpenAction null >>\nendobj\n%%EOF\n')});
 await expect(page.getByText('File blocked or unreadable.',{exact:false})).toBeVisible();
 await expect(page.locator('#aiqSource')).toHaveValue('');await expect(page.getByRole('button',{name:/Generate quiz/})).toBeDisabled();expect((await calls(page)).map((c:any)=>c.body.action)).toEqual(['quiz_status']);
});
test('a simple valid text PDF is read in the real dedicated PDF.js worker without provider calls',async({page})=>{
 await open(page,'paid');
 const stream='BT /F1 12 Tf 35 750 Td ('+lecture.slice(0,95)+') Tj 0 -18 Td ('+lecture.slice(95,185)+') Tj 0 -18 Td ('+lecture.slice(185)+') Tj ET';
 const parts=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream'];
 let pdf='%PDF-1.4\n';const offsets=[0];
 for(const p of parts){offsets.push(Buffer.byteLength(pdf));pdf+=((offsets.length-1)+' 0 obj\n'+p+'\nendobj\n');}
 const xref=Buffer.byteLength(pdf);pdf+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 await page.locator('#aiqFile').setInputFiles({name:'lecture.pdf',mimeType:'application/pdf',buffer:Buffer.from(pdf)});
 await expect(page.getByText('File read locally.',{exact:false})).toBeVisible({timeout:20000});
 await expect(page.locator('#aiqSource')).toHaveValue(/Opportunity cost is the value/);
 await expect(page.getByRole('button',{name:/Generate quiz/})).toBeDisabled();expect((await calls(page)).map((c:any)=>c.body.action)).toEqual(['quiz_status']);
});
